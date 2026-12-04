<!-- Notas técnicas de esta carpeta: antes eran su CLAUDE.md; movidas sin cambios el 03/12/2026. -->

# CLAUDE.md - Altagracia Trading Suite

Guía para Claude Code en esta carpeta. Comunicarse siempre en español con el usuario.

## Qué es

El conjunto nuevo que pidió el usuario el 10/11/2026: **dos apps**. Una es el Backtester (App 1), tal como está. La otra es esta: una sola app en tiempo real que va a unir watchlist, order flow, bot y journal, con el formato visual y el gráfico de App 1. Arrancó el 12/11/2026 con los pasos 1 y 3 del plan local.

**Estado (12/11/2026):**
- **Paso 1:** cáscara con los estilos de App 1, el bot como primer módulo y el gráfico de App 1 como pieza compartida.
- **Paso 2:** almacén de order flow en vivo con la finura de App 1: oficial + nube + PC.
- **Paso 3:** el gráfico en vivo con ese almacén.
- **Segunda ronda (12/11, pedidos del usuario):** Electron sin freno, todos los indicadores de App 1 (también Elementos OF), grabación propia de trades, el formato de la pestaña principal de App 1 (barra de dibujo, marcos y panel de trading), monedas nuevas, dos pestañas, panel de trading al bot real y la configuración del bot de App 10.
- **Paso 4, empezado el 12/11:**
  - el bot endurecido: cuenta en tiempo real por su WebSocket privado; cerrar, mover SL/TP y cancelar; aviso de posiciones sin stop; guardado seguro;
  - a pedido del usuario, las posiciones sobre el gráfico con su P&L, como en TradingView;
  - el journal: los hechos de cada trade real y lo del Observador (imágenes, niveles elegidos, medidas, informe e ir al gráfico). Ver "Journal".
- **Paso 5, 12 y 13/11:** el servidor detecta el Swing con las reglas de App 1 y lo anota, sin enviar alertas (parte A); el indicador del gráfico dibuja lo que calcula el servidor (parte B), y la vista Watchlist muestra todas las monedas (parte C). Ver "Swing del servidor" y "Watchlist".
- **Tras probar la Watchlist (13/11):** sus gráficos se mueven y se acercan, las monedas se agregan desde ella, las pestañas 2 a 5 abren cualquier módulo y los indicadores son los mismos en los cinco marcos. Ver "Pedidos tras probar la Watchlist".
- **Dashboard del journal (13/11):** los widgets del dashboard de App 1 con los trades reales del bot y el estilo elegido. Ver "Journal".
- **Para cerrar esta etapa (13/11):**
  - prueba en Demo de cerrar, mover el SL y el TP y cancelar (ver "Posiciones en el gráfico");
  - el apalancamiento se cambia desde la suite (ver "Configuración del bot");
  - un día completo de la nube comparado con el archivo oficial (ver "Nube contra el archivo oficial");
  - "Exportar a Excel" en el dashboard (ver "Journal").
- **Sabios de Williams y estructura SMC (20/11):** los indicadores de App 1 en el gráfico, la detección en el servidor (sin enviar nada), los order blocks en la defensa de zona y sus medidas en el journal. Ver "Sabios de Williams y estructura SMC".
- **Hyperliquid (21/11):** la suite graba el estado de cada moneda y las posiciones de las ballenas de Hyperliquid, con su precio de liquidación, para el plan on-chain. Ver "Hyperliquid".
- **Lector VPA (21/11):** el indicador de App 1 en el gráfico y en la Watchlist (lista de livianos), con su modal. Ver `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "LECTOR VPA". El servidor no lo detecta.
- **Puerta móvil (21/11):** fase 1 de la app Android: celulares emparejados, vigilante de eventos y avisos push, apagada de fábrica. Ver "Puerta móvil".
- **DX en vivo (22/11):** el servidor registra la hipótesis de los apilados desplazados con la regla y el código del probador de App 1, y mide la ejecución con la cinta, sin enviar nada. Ver "DX en vivo".
- **Scanner (22/11):** mira todos los perpetuos USDT de Bybit y arma listas para la Watchlist (En juego, Tendencia con fuerza, Rápidos y Mis monedas), con el costo de operar en R y el estado del mercado. Solo mira: no envía nada ni graba esas monedas. Ver "Scanner".
- **Reglas en vivo (24/11):** Impulso, FVG nuevo y B1 del probador de App 1, registradas en 4 horas en las 50 monedas del probador, sin enviar nada. Ver "Reglas en vivo".
- **Seguimiento del scanner (24/11):** cada hallazgo del scanner se mide a las 24 h con la historia de Bybit: cuándo y hacia dónde fue el movimiento importante, y qué variables y elementos del probador de App 1 se estaban encendiendo, contra un control. Módulo "Seguimiento". Ver "Seguimiento del scanner".
- **Central de estrategias en vivo (28/11):** las estrategias de la cocina de App 1, armadas aquí, se evalúan en el servidor al cierre de cada vela. Pestaña «Cocina» en el gráfico, módulo «Semáforos» y semiautomática con ticket, apagada de fábrica. Ver "Central de estrategias en vivo".
- **Bot, Journal y Semáforos rediseñados (29/11):** una barra común con la cuenta, el P&L y la salud; el Bot en Cabina, Actividad y Configuración; el Journal como módulo propio (Resumen, Trades, Días e Informes), y los Semáforos con un tablero en vivo, las estrategias como tarjetas y las señales. Ver "Bot, Journal y Semáforos (29/11)".
- **Watchlist y Semáforos como mapa (29/11):** la Watchlist con la barra común, un mapa de calor con la línea de 24 h de cada moneda y un panel con Mercado, Scanner y Detectores; los Semáforos con un mapa en verde, amarillo y blanco de qué tan lista está cada estrategia, con el detalle de la elegida y «Si se da». Ver "Watchlist y Semáforos como mapa (29/11)".
- **Acciones de EE. UU., fase 1 (30/11):** el SIP de Alpaca minuto a minuto, 16 minutos tarde (plan gratis), con Lee-Ready en el núcleo; el día en curso que leen los footprints y los Elementos OF, y cada día cerrado oficial. Ver "Acciones en diferido: los datos (30/11)" y `docs/PLAN_ACCIONES_SUITE.md`.
- **Acciones de EE. UU., fase 2 (30/11):** el gráfico en diferido, 17.5 minutos atrás: «Cripto · Acciones» por pestaña, velas, footprints, Elementos OF, VWAP de la sesión y la cinta del núcleo; la Watchlist y su mapa con el cambio contra el cierre anterior. Ver "Acciones en diferido: el gráfico (30/11)".
- **Acciones de EE. UU., fase 3 (01/12):** el simulador de órdenes (las llena con los trades reales que siguen al reloj) y el journal de entrenamiento: el panel de trading de acciones, las posiciones en el gráfico, las imágenes y las medidas. Ver "Acciones en diferido: el simulador y el journal de entrenamiento (01/12)".
- **Acciones de EE. UU., fase 4 (01/12):** el scanner de acciones en diferido: el universo líquido de cada sesión, minuto a minuto hasta el reloj, y las listas En juego, Hueco de apertura, Tendencia con fuerza y Mis acciones, en el panel y en el mapa de la Watchlist. Ver "Acciones en diferido: el scanner (01/12, fase 4)".
- **Acciones de EE. UU., fase 5 (01/12):** la cocina, la central y los semáforos con acciones, en diferido: una estrategia se arma en una acción del registro, el servidor la evalúa con su reloj y sus velas, y la semiautomática manda sus señales al simulador. Ver "Acciones en diferido: la cocina, la central y los semáforos (01/12, fase 5)".
- **Acciones de EE. UU., fase 6 (01/12):** el Swing, los sabios y SMC y las reglas en vivo (Impulso y FVG nuevo) en las acciones del núcleo, en diferido, en la pestaña «Detectores» del panel de acciones de la Watchlist. Ver "Acciones en diferido: los detectores (01/12, fase 6)".
- **Acciones de EE. UU., fase 7 (01/12):** listo para el vivo, en datos: el grabador por WebSocket de Alpaca, el reloj sin atraso y la curación al momento, apagados de fábrica (`stocks_live`). Ver "Acciones: listo para el vivo, los datos (01/12, fase 7)".
- **La cocina en el backtesting global de App 1 (29/11):** `kitchen_page.py` y `swing_rules.py` pasan al backend de App 1; cada versión de una estrategia lleva sus ajustes y armarla los usa; el CVD y el OI acumulado van sin ventana, y `SIGNAL_GAP` del motor pasa a 0. Ver "Central de estrategias en vivo", "Las series del gráfico, en el servidor".
- **La tira de los Semáforos (01/12):** cada cuadro del mapa lleva la tira de su estrategia (sus últimas velas en su marco, capa por capa) en lugar de la línea de 24 h de la moneda; el detalle trae las velas de su marco con su zona y «Si se da», y el semáforo pasa a verde y fucsia. Ver "La tira de los Semáforos y el fucsia (01/12)".
- **La suite lenta al cambiar de pestaña (01/12):** el servidor usaba casi un núcleo entero sin parar, sobre todo en el VWAP. El VWAP se calcula sin repetir trabajo y el servidor guarda lo de cada sesión; los gráficos ocultos no lo piden; el Bot, el Journal y los Semáforos quedan armados; y `/api/suite/cpu` mide en qué gasta el servidor. Ver "Servidor más liviano (01/12)".
- **La automática de la central (02/12, paso 5):** un interruptor por estrategia armada; cada señal, en cualquiera de sus monedas, sale con la salida de su versión, sin un ticket por moneda. Un ticket manda en su moneda. Largo y corto en la misma vela no abren ninguno, también con ticket. Ver "Central de estrategias en vivo", "La automática (paso 5, 02/12)".
- **El seguimiento del journal (03/12):** la radiografía de cada trade (7 señales a favor o en contra, el veredicto de la entrada aparte del resultado y la salida en una línea), y en Informes › Seguimiento lo mejor contra lo peor, los stops barridos, las liquidaciones, el costo de entrar, las señales sin abrir, lo amontonado, el vivo contra el backtest, los bloques, el régimen de 4h y las lecciones que se prueban solas; en la Cabina, la radiografía en vivo; en los Semáforos, el régimen de ahora. Ver "Journal", «El seguimiento».
- **Demo o Real sin tocar el código (02/12):** la central (tickets y automática) solo envía con una cuenta Demo activa en el bot, salvo que se permita Real en el tablero (`OPERAR_EN_REAL`); pasar a Real es activar la cuenta Real en el bot. El tablero y el panel de armar avisan las monedas que el bot no opera, con «Agregarlas al bot…». Ver "Central de estrategias en vivo", "Demo o Real (02/12)".
- **Falta:**
  - la app Android (fases 2 a 4 de "Puerta móvil");
  - las alertas del Swing quedan para la central de alertas de confluencia;
  - al final, la mudanza a un servidor 24/7 con acceso protegido y celular.

## Reglas de diseño (fijadas con el usuario)

1. **Construir como si ya fuera el servidor:** nada que decida u opere vive en la ventana. Los ajustes van en el backend, las rutas y puertos en la configuración (`config/suite.json`, variables `SUITE_*`), y cada proceso arranca sin ventana.
2. **No copiar App 1:** el gráfico (`MiniChart`), los indicadores, los modales y los estilos se importan desde `1.Altagracia_Crypto_Backtester/Backtester/frontend/src` (alias `@app1`). Lo mismo los lectores del backend (`footprint_store.py`, `liq_store.py`). Lo nuevo del gráfico se hace en App 1.
3. **Requisitos del usuario** (memoria `unified-app-vision`): los indicadores de App 1 son los que van (el de Liquidaciones de App 1, no el del Analizador); footprints en todos los marcos como en App 1; herramientas de dibujo, nitidez y estilos de App 1; el journal será el Observador; Northflank sigue en el diseño; lo exclusivo de App 8 se deja atrás; las alertas de proximidad se harán al final, por confluencia de indicadores.
4. **El bot sigue siendo su propio proceso** (`3.TradingBot_Python`, puerto 5000). La suite lo lee y lo maneja por su API, del lado del servidor: el bot no acepta páginas de otros puertos, y así no hace falta abrirlo.

## Estructura

```
12.AltagraciaTradingSuite/
├── INICIAR_DESKTOP.bat    Uso diario: la app en Electron (ver "Escritorio")
├── INICIAR.bat            En el navegador: arma la página, levanta el servidor y abre http://127.0.0.1:13000
├── desktop/               Electron (main.cjs)
├── config/suite.example.json   Copiar a suite.json para cambiar puertos o carpetas (suite.json no va a git)
├── server/
│   ├── main.py            FastAPI, 127.0.0.1:13000
│   ├── candles.py         Velas de Bybit y validación de moneda y marco (compartido)
│   ├── market_routes.py   Indicadores de App 1 en vivo: OI, VWAP, S&R clásico, patrones, Elementos OF y setups
│   ├── bot_routes.py      Configuración, riesgo, cuentas y claves, orígenes, direcciones y órdenes del panel, con palabra de confirmación
│   ├── journal_store.py   Journal: contexto de decisión, imágenes, medidas, lecturas y análisis post-trade (data/journal), unidos a los trades del bot
│   ├── journal_measures.py    Las 58 medidas de App 1 (measures.py) para un trade real, con velas de Bybit; desde el 02/12 en tres momentos y con la trayectoria
│   ├── journal_insights.py    El seguimiento del journal (03/12): la radiografía, las señales simuladas, los stops, lo amontonado, el régimen y las lecciones
│   ├── watch_measures.py      Los indicadores testigo de cada trade (02/12): EMA, VWAP, Lector VPA, Elementos OF, liquidaciones, Hyperliquid, funding, BTC y régimen
│   ├── journal_reading.py     La lectura de la regla del laboratorio (observer.read_at de App 1) y el OI local + Bybit
│   ├── journal_routes.py  Imágenes (contrato de App 1), contexto, medidas, lectura de la regla e informe del journal
│   ├── recorder.py        Graba los trades de las monedas de la suite (usa local_tape.py del 11000)
│   ├── book_recorder.py   Graba el libro completo de Bybit (orderbook.full) de las monedas de la suite (ver "Libro completo")
│   ├── book_store.py      Formato y lectura del libro grabado (OrderFlowData/live/book, y live/book_cloud de la nube)
│   ├── book_cloud.py      Baja de la nube (Northflank) los minutos del libro que el PC no tiene completos
│   ├── hl_recorder.py     Graba Hyperliquid: estado por moneda y posiciones de las ballenas (ver "Hyperliquid"); copia exacta en el collector
│   ├── hl_cloud.py        Baja de la nube (Northflank) lo que grabó de Hyperliquid, a live/hyperliquid_cloud
│   ├── book_heatmap.py    Mapa de liquidez por vela y precio, para la pestaña "Mapa" (/api/book/heatmap)
│   ├── book_measures.py   Medidas del libro de cada trade del journal (grupo "Libro"); App 1 las usa en su Observador (book_reading.py)
│   ├── book_study.py      Medición de semanas: qué hace la liquidez al llegar el precio a tus zonas, contra zonas al azar
│   ├── official.py        Baja los días oficiales que faltan (ingest.py y build_store.py del panel)
│   ├── (swing_rules.py)   La regla del indicador Swing de App 1, en Python: desde el 29/11 vive en el backend de App 1 y se importa
│   ├── swing_watch.py     Swing del servidor: detecta al cierre de cada vela y anota en data/swing; nunca envía
│   ├── wise_smc_watch.py  Sabios de Williams y estructura SMC del servidor (williams.py y smc.py de App 1): anota en data/wsmc; nunca envía
│   ├── wise_smc_measures.py   Medidas de Williams y SMC de cada trade del journal (grupo "Williams y SMC")
│   ├── dx_watch.py        DX en vivo: la regla del probador de App 1 sobre el almacén en vivo; anota en data/dx y nunca envía
│   ├── kitchen_watch.py   Central de estrategias (28/11): evalúa lo armado al cierre de cada vela con kitchen.py de App 1; anota en data/kitchen y nunca envía
│   ├── (kitchen_page.py)  Lo que en la cocina calcula el gráfico, armado en el servidor: desde el 29/11 vive en el backend de App 1 y se importa
│   ├── kitchen_auto.py    La semiautomática de la central: el ticket listo va al bot cuando llega la señal, con sus frenos; apagada de fábrica
│   ├── rule_watch.py      Reglas en vivo (24/11): Impulso, FVG nuevo y B1 del probador de App 1 en 4h; anota en data/rules y nunca envía
│   ├── scanner.py         Scanner de monedas (22/11): todos los perpetuos USDT de Bybit, listas y estado del mercado; anota en data/scanner y nunca envía
│   ├── scan_follow.py     Seguimiento de los hallazgos del scanner (24/11): los mide a las 24 h con la historia de Bybit (data/scanner/follow); nunca envía
│   ├── watch_map.py       El mapa de la Watchlist y de los Semáforos (29/11): precio, cambio y línea de 24 h de cada moneda (/api/watch/map)
│   ├── symbols.py         Lista de monedas (data/symbols.json)
│   ├── coins.py           Registro de monedas (23/11): qué se graba de cada una y lo que se muestra en el módulo "Monedas" (ver "Monedas")
│   ├── coin_history.py    La historia del almacén de cada moneda: ingest.py y build_store.py del panel, una descarga a la vez
│   ├── settings.py        Fábrica < config/suite.json < variables SUITE_*
│   ├── alpaca_data.py     Acciones de EE. UU. desde Alpaca: trades con lado del agresor, footprints, velas y OI de opciones (ver "Alpaca")
│   ├── stocks.py          Acciones (30/11): el registro (núcleo y demás), el calendario de la bolsa de Nueva York y sus carpetas
│   ├── stock_feed.py      El SIP minuto a minuto, 16 minutos tarde: el día en curso de las acciones (ver "Acciones en diferido")
│   ├── stock_history.py   Los días cerrados de las acciones: repaso nocturno e historia, con Lee-Ready en el núcleo
│   ├── stock_routes.py    Rutas /api/stocks (también el reloj, el vivo, la cinta y el mapa de la fase 2)
│   ├── stock_candles.py   Las velas de las acciones en diferido (17.5 minutos atrás): marcos, vivo, cinta y mapa (fase 2)
│   ├── stock_sim.py       El simulador de órdenes de acciones y su journal de entrenamiento (fase 3): llena con la cinta o las velas de 1 minuto
│   ├── stock_scanner.py   El scanner de acciones en diferido (fase 4): el universo líquido, minuto a minuto hasta el reloj, y sus listas
│   ├── stock_detect.py    El Swing y los sabios y SMC en las acciones, en diferido (fase 6): las reglas de cripto con las velas numeradas seguidas
│   ├── stock_stream.py    Listo para el vivo (fase 7): el grabador por WebSocket de Alpaca, con la curación al momento; apagado de fábrica
│   ├── stock_exec.py      El ejecutor de las órdenes de acciones (01/12): el simulador de fábrica, o el bot con Alpaca (fase 8) con los datos en vivo; desde el 02/12 también la decisión de Alpaca, su journal y la cuenta de Alpaca en la Cabina
│   ├── stock_assets.py    Las acciones en el módulo «Activos» (02/12): grupo, días de historia (también por fase del probador), lo que ocupan y pasar al núcleo
│   ├── stock_history_run.py   Baja la historia del núcleo (días oficiales con Lee-Ready) sin levantar la suite; sigue donde iba si se corta
│   ├── mobile_devices.py  Celulares emparejados y pedidos firmados (ver "Puerta móvil")
│   ├── mobile_events.py   Vigilante del bot para el celular y avisos push por Firebase
│   ├── mobile_gate.py     Puerta móvil: otra aplicación en su puerto (13002), apagada de fábrica; tests/mobile_checks.py (90)
│   ├── quiet_log.py       El registro del servidor sin los pedidos que salen bien, sin repetir errores y con los lentos (23/11; ver "Escritorio", "Registros")
│   ├── cpu_sampler.py     En qué gasta el servidor su tiempo (01/12), solo cuando se pide (/api/suite/cpu)
│   └── tests/             alpaca_checks.py (57), stocks_checks.py (89), stock_chart_checks.py (58), stock_sim_checks.py (48), stock_scanner_checks.py (39), central_stock_checks.py (22), stock_detect_checks.py (20), stock_stream_checks.py (16), stock_exec_checks.py (53), run_checks.py (55), bot_checks.py (66), journal_checks.py (106), swing_checks.py (103), book_checks.py (69), book_cloud_checks.py (19), book_heatmap_checks.py (24), ladder_checks.py (24), book_levels_checks.py (16), book_defense_checks.py (21), book_events_checks.py (18), wise_smc_checks.py (40), hl_checks.py (34), hl_cloud_checks.py (16), dx_checks.py (49), rule_checks.py (53), scanner_checks.py (120), log_checks.py (22), coins_checks.py (94), follow_checks.py (98), kitchen_checks.py (65), kitchen_auto_checks.py (89), kitchen_page_checks.py (35), watch_map_checks.py (28), watch_measures_checks.py (18) e insights_checks.py (53), sin conexión
└── web/                   React + Vite (desarrollo en 13001, con proxy de /api al 13000)
    ├── vite.config.js     Plugin app1Shared: el config.js de App 1 pasa a src/app1Config.js y los paquetes se resuelven aquí
    └── src/
        ├── SuiteApp.jsx   Módulos (Gráfico, Watchlist, Bot, Mapa, Monedas y Seguimiento) y modal "Estilo" de App 1; abre el módulo que pide una pestaña nueva
        ├── ChartView.jsx  Formato de la pestaña principal de App 1: barra de dibujo, encabezado, un MiniChart por marco, indicadores y sus ⚙️
        ├── TradingPanel.jsx   Panel de trading en vivo: caja TP/SL, tamaño fijo o por riesgo, orden al bot
        ├── tabs.js        Pestañas 1 a 5: ajustes propios, y dibujos y monedas compartidos (BroadcastChannel)
        ├── tabChoice.js   En qué pestaña se abre una moneda del scanner (sin tocar la página, para probarlo con node)
        ├── TabsMenu.jsx   Menú "Pestañas": abre de la 2 a la 5 con el gráfico, la Watchlist, el journal o el bot; abajo, "Monedas" y "Seguimiento"
        ├── SuiteShell.jsx La barra común del Bot, el Journal y los Semáforos (29/11): módulos, cuenta, P&L, salud, pausa y las pestañas de cada módulo
        ├── BotCabin.jsx   Bot › Cabina (29/11): la cuenta, el riesgo del día, las posiciones con su barra del stop al objetivo y sus acciones, las pendientes y la actividad
        ├── BotActivity.jsx    Bot › Actividad: órdenes, cierres, alertas y avisos en palabras, con filtros
        ├── botCabin.js    Las cuentas de la Cabina y la Actividad (sin React, para probarlo con node)
        ├── botPulse.js    Lo que leen la barra común y la Cabina (resumen, WebSocket, estado de la suite y trades de hoy), una sola vez para la página
        ├── BotConfig.jsx  Bot › Configuración (rehecha el 29/11): Riesgo, Orígenes, Monedas (con su editor), Cuentas, Celulares y Ejecución
        ├── BotAccounts.jsx    Cuentas de Bybit del bot: saldo, posiciones, agregar y cambiar la activa
        ├── botBook.js     Posiciones y órdenes de la cuenta activa (cada 2 s), líneas para el gráfico y acciones con confirmación
        ├── JournalView.jsx    El módulo «Journal» (desde el 29/11, propio): Resumen, Trades, Días e Informes, con el periodo y los filtros
        ├── JournalSummary.jsx Journal › Resumen y Días: cifras, P&L acumulado y por día, calendario, por origen, por moneda y distribución de R
        ├── JournalTrades.jsx  Journal › Trades: la lista por día y la hoja de cada trade (resumen, imágenes, regla, medidas y notas)
        ├── JournalParts.jsx   La lectura de la regla, las medidas y el informe de ganadoras contra perdedoras
        ├── JournalStrategy.jsx    La pestaña «Estrategia» de la ficha (02/12): lo que decía la estrategia en la señal, o las armadas al decidir
        ├── journalStrategy.js     Sus cuentas (sin React, para probarlo con node)
        ├── journalMoments.js      Los tres momentos, la trayectoria y la hoja «Medidas» del Excel (sin React)
        ├── journalMeasuresExcel.js   «Medidas a Excel» del informe
        ├── JournalXray.jsx    La pestaña «Radiografía» de la ficha (03/12): las 7 señales, el veredicto y la salida
        ├── JournalInsights.jsx    Informes › Seguimiento (03/12): una pestaña por cada parte
        ├── LiveXray.jsx       La radiografía en vivo de las posiciones abiertas y el aviso de lo amontonado, en la Cabina
        ├── journalInsights.js     Sus cuentas y dibujos (sin React, para probarlo con node)
        ├── JournalStory.jsx       El informe nuevo de Informes (03/12): la respuesta, las estrategias, el viaje y qué hacer ahora
        ├── journalStory.js        Sus cuentas (sin React, para probarlo con node)
        ├── journalView.js     Las cuentas del Journal (sin React, para probarlo con node)
        ├── JournalDashboard.jsx   Dashboard del journal: los widgets del dashboard de App 1 con los trades reales y el estilo elegido
        ├── journalStats.js    Cálculos del dashboard (sin React): trades del bot para los widgets, cómo cerró cada uno, riesgo y recompensa
        ├── journalExcel.js    Hojas de datos de "Exportar a Excel" (sin React): trades, resumen, por origen y por moneda
        ├── botNotifications.js   Avisos de Windows del bot (solo la pestaña 1)
        ├── openDecision.js    Lo elegido para un trade que se abre (su decisión en el journal), para la imagen de apertura
        ├── swingServer.js El Swing del gráfico con las señales y las reglas del servidor (lo usan el gráfico y la Watchlist)
        ├── WatchlistView.jsx  La Watchlist (rehecha el 29/11): la barra común, el mapa o la cuadrícula de gráficos, y el panel lateral
        ├── WatchMap.jsx   El mapa de la Watchlist (29/11): un cuadro por moneda con el color del cambio de 24 h y su línea
        ├── watchMap.js    Sus cuentas: colores del estilo con texto que se lee, escalones, tamaño de los cuadros y la línea (sin React)
        ├── stockStream.js El vivo de las acciones (30/11): la fuente del WebSocketManager de App 1 que pide /api/stocks/stream (sin React)
        ├── stockClock.js  El reloj de las acciones en palabras: «Diferido 17.5 min · 10:42 NY · abierta · cierra en …» (sin React)
        ├── StockTradingPanel.jsx  El panel de trading de acciones (01/12, fase 3): órdenes SIMULADAS; pestañas Trading, Posición y Cinta
        ├── simBook.js     Las órdenes simuladas para el gráfico, el panel y el Journal (cada 2 s), y sus acciones con confirmación
        ├── StockScannerPanel.jsx  El scanner de acciones en el panel de la Watchlist (01/12, fase 4): listas, detalle, entradas y ajustes
        ├── WatchSide.jsx  El panel lateral de la Watchlist (29/11): la moneda elegida, Mercado, Scanner y Detectores
        ├── ScannerPanel.jsx   El scanner en el panel de la Watchlist (rehecho el 29/11): estado, listas con su porqué, detalle de cada moneda y ajustes
        ├── LiquidityMapView.jsx   La pestaña "Mapa": el mapa de liquidez del libro grabado, en un gráfico aparte
        ├── CoinsView.jsx  El módulo "Monedas" (23/11), «Activos» desde el 02/12: Cripto (qué se guarda de cada moneda, su almacén y las descargas) o Acciones
        ├── StockAssets.jsx    Activos › Acciones (02/12): el registro de acciones, su historia y pasar al núcleo
        ├── AlpacaCabin.jsx    Las acciones de la cuenta de Alpaca del bot en la Cabina (02/12)
        ├── AlpacaConfig.jsx   Bot › Configuración › Acciones (Alpaca) (02/12): la cuenta, los datos en vivo, el ejecutor y los ajustes
        ├── coinsView.js   Los textos del módulo "Monedas" (sin React, para probarlo con node)
        ├── FollowView.jsx El módulo "Seguimiento" (24/11): los hallazgos del scanner, su detalle con sus 48 h y el informe
        ├── followView.js  Los textos y las cuentas del gráfico del módulo "Seguimiento" (sin React, para probarlo con node)
        ├── KitchenLive.jsx    La pestaña «Cocina» de App 1 en vivo, con armar y desarmar (28/11)
        ├── CentralView.jsx    El módulo «Semáforos» (rehecho el 29/11): Tablero en vivo (Mapa o Lista por etapa) y Señales
        ├── SemMap.jsx     El mapa de los Semáforos (29/11): los cuadros en verde, fucsia y blanco con la tira de cada estrategia (01/12), y el detalle del elegido con sus velas
        ├── semMap.js      Sus cuentas: el semáforo (verde y fucsia, mezclados con el estilo), estados, cuadros, la tira, el gráfico del detalle y «Si se da» (sin React)
        ├── CentralStrategies.jsx  Semáforos › Estrategias: las guardadas como tarjetas y el panel para armar, cambiar lo armado o desarmar
        ├── CentralParts.jsx   Las luces, la celda del mapa, el menú de una fila, el cajón y el formulario del ticket
        ├── centralBoard.js    Las cuentas del tablero (etapas, mapa, grupos, señales de hoy, próximos cierres), sin React
        ├── central.js     Los textos y las cuentas de la central (sin React, para probarlo con node)
        ├── centralNotifications.js   Avisos de Windows de las señales (solo la pestaña 1)
        ├── ux.css         Los estilos del Bot, el Journal y los Semáforos (29/11; clases ux-, sin tocar las demás pantallas)
        ├── uxTheme.js     Sus colores, sacados del estilo elegido de App 1 (variables --ux-*)
        ├── ux.js          Textos y números comunes (hora de Colombia, precios, origen, cuenta, salud, P&L de hoy), sin React
        ├── uxDialogs.jsx  Confirmaciones propias (antes → después, la cuenta, lo que va a pasar) y avisos abajo a la derecha
        ├── uxParts.jsx    Pastillas, estado vacío, pestañas, mini-gráficas y cifras
        └── uxIcons.jsx    Íconos de línea
    └── tests/             journalStats.test.mjs (9), journalExcel.test.mjs (12), openDecision.test.mjs (5) y ladder.test.mjs (12), ladderplan.test.mjs (5), tapelines.test.mjs (6), tabchoice.test.mjs (7), coins.test.mjs (9), follow.test.mjs (11), central.test.mjs (17), ux.test.mjs (10), botcabin.test.mjs (9), journalview.test.mjs (8), centralboard.test.mjs (14), watchmap.test.mjs (14), semmap.test.mjs (20), stockstream.test.mjs (7), stockclock.test.mjs (4), journalstrategy.test.mjs (8), journalmoments.test.mjs (7), journalinsights.test.mjs (9) y journalstory.test.mjs (12), con node
```

## Puertos

| Proceso | Puerto | Arranque |
|---|---|---|
| Servidor de la suite | 13000 | `C:\Python314\python.exe -B server\main.py` (o `INICIAR.bat`) |
| Frontend en desarrollo | 13001 | `cd web` y `npx vite` |
| Bot | 5000 | el de siempre |
| Backend de Order Flow (graba trades) | 11000 | el de siempre |

## Servidor

Las rutas del mercado responden igual que las del backend de App 1, para que el gráfico se use tal cual:

| Ruta | Qué hace |
|---|---|
| `GET /api/historical/{symbol}?interval&days` | Velas de Bybit. Días por marco: 1m 3, 5m 10, 15m 30, 1h 120, 4h 365. Caché de 5 s |
| `GET /api/orderflow/historical/{symbol}` | `footprint_store.footprints(..., live=True)`: días oficiales y, donde faltan, nube + PC. `known_until` nunca pasa de ahora |
| `GET /api/orderflow/profile/{symbol}` | Perfil real (VP Periodic y VP fijo), también con `live=True` |
| `GET /api/liquidations/{symbol}` | `liq_store.window` de App 1 (se actualiza con la tarea diaria "App1 Liquidaciones") |
| `GET/POST /api/drawings/{symbol}` | Dibujos por moneda en `data/drawings`, con temporal y reemplazo; un archivo dañado responde 500 |
| `GET /api/bot/overview` | Estado, avisos críticos y últimas 50 órdenes del bot (no consulta Bybit) |
| `GET /api/bot/positions` | Posiciones abiertas de todas las monedas (`all=true`). El bot las tiene al día por su WebSocket privado: la página las lee cada 2 s sin consultar Bybit |
| `GET /api/bot/orders/open?symbol`, `/executions`, `/stream` | Órdenes abiertas, ejecuciones recientes y estado del WebSocket privado del bot |
| `POST /api/bot/position/close` | Cierra a mercado una posición. Exige `"confirm": "CERRAR_POSICION"` y `side` Buy o Sell |
| `POST /api/bot/position/trading-stop` | Mueve el SL (positivo: no se quita) o el TP (0 lo quita). Exige `"confirm": "MOVER_STOP"` |
| `POST /api/bot/orders/cancel` | Cancela una orden de entrada pendiente. Exige `"confirm": "CANCELAR_ORDEN"` |
| `GET /api/bot/journal?days&symbol`, `POST /api/bot/journal/sync` | Trades reales del journal del bot; pedir ya los cierres a Bybit |
| `POST /api/bot/journal/{id}/note` | Nota de 1 a 4000 caracteres en un trade (no mueve dinero: sin palabra de confirmación) |
| `POST /api/screenshots/session/{sesión}`, `GET .../{sesión}/{archivo}` | Imágenes del gráfico (el contrato de App 1: `MiniChart.captureScreenshot` las sube aquí). Solo PNG de hasta 12 MB, en `data/journal/images` |
| `POST /api/journal/context` | Contexto del journal: `decision` (imagen, nota, niveles elegidos, orden, y desde el 12/11 `order_id`, `order_link_id` y `outcome` placed/unknown), `open`, `close` o `after` (imagen; `after` con `until`, entre el cierre y ahora), o `analysis` (13/11: imagen del análisis post-trade con su conclusión y el `trade_id`, que lo une al trade a cualquier hora). Se valida y se acota todo |
| `GET/POST /api/journal/analysis/{id}/drawings` | Los dibujos del análisis post-trade de un trade (`{"shapes": [...]}`, hasta 300 y 2 MB), en `data/journal/analysis` con temporal y reemplazo |
| `DELETE /api/journal/analysis/{id}/image?image=` | Borra una imagen del análisis post-trade de ese trade (404 si no es de un análisis suyo). La página pide confirmación |
| `GET /api/journal/decision?order_id\|order_link_id` | La decisión guardada de una orden de Bybit: al cancelar una Limit del panel, lo elegido para ella vuelve a la lista |
| `GET /api/journal/measures/{id}`, `/api/journal/catalog` | Las 58 medidas de App 1 al decidir y lo máximo a favor y en contra; las de un trade cerrado quedan guardadas (versión 2 desde el 13/11: las anteriores se vuelven a calcular) |
| `GET /api/journal/reading/{id}` | La lectura de la regla del laboratorio al decidir (`observer.read_at` de App 1), con su comparación por bloques y sus condiciones. Solo de un trade cerrado: con el abierto responde `hidden`. Queda guardada cuando el almacén llegó a la hora de la decisión |
| `GET /api/journal/report?days` | Ganadoras contra perdedoras en cada medida (`patterns.compare_groups` de App 1) y, en `rule`, las tablas del informe del Observador con las lecturas completas. Calcula hasta 8 medidas y 8 lecturas que falten por pedido |
| `GET /api/bot/alerts?minutes` | Alertas recibidas por el bot. Desde el 29/11 hasta diez años, y `minutes=0` es todo (antes, hasta 7 días) |
| `GET /api/bot/orders/history?days=` | Las órdenes del bot de los últimos `days` días, las más nuevas primero; `days=0`, todo su historial (29/11). Se le pide todo al bot (`limit=0`) y se corta por fecha |
| `POST /api/bot/pause` | Pausa o reanuda todo el trading. Exige `{"paused": bool, "confirm": "CAMBIAR_PAUSA"}` |
| `GET /api/watch/map?symbols=` | El mapa de la Watchlist y de los Semáforos (29/11): de cada moneda (hasta 80), precio, cambio, volumen, funding e interés abierto del ticker, y su línea de 24 h (un cierre cada 30 min) con su máximo y su mínimo. Lo que todavía no llegó va como `pending` |
| `GET /api/suite/status` | Último día oficial, días en vivo, grabación (de la suite o del 11000), días oficiales, estado del bot y del Swing del servidor |
| `GET /api/suite/cpu?seconds=20` | En qué gasta el servidor su tiempo (01/12): mira sus hilos cada 10 ms durante 1 a 60 s y cuenta (`cpu_sampler.py`). Solo cuando se pide. Ver "Servidor más liviano (01/12)" |
| `GET /api/swing/status`, `/config`, `/signals/{symbol}`, `/log`; `POST /api/swing/config`, `/profile-rects/{symbol}` | Swing del servidor: ver "Swing del servidor" |
| `GET /api/wsmc/status`, `/config`, `/log`; `POST /api/wsmc/config` | Sabios de Williams y estructura SMC del servidor: ver "Sabios de Williams y estructura SMC" |
| `GET/POST /api/suite/symbols`, `DELETE /api/suite/symbols/{symbol}` | Monedas de la suite. Una nueva se comprueba en Bybit (perpetuo USDT que cotiza) y empieza a grabarse |
| `GET /api/ticker/{symbol}` | Último precio de Bybit (caché de 1 s), para el panel de trading |
| `GET /api/bot/config`, `/settings`, `/directions`, `/credentials/check`, `/position/{symbol}`, `/logs` | Lectura del bot |
| `POST /api/bot/config/update`, `/config/add`, `/config/sync-precision/{symbol}`, `/config/update-risk-all`, `/settings/daily-risk-limit`, `/settings/daily-risk-reset`, `/settings/execution-method`, `/settings/allowed-origins`, `/directions/update` | Cambios del bot. Exigen `"confirm": "CAMBIAR_CONFIG"` y validan cada campo (SL hasta 50%, TP hasta 500%, apalancamiento hasta 100, orígenes y direcciones conocidos) |
| `POST /api/bot/config/leverage` | Apalancamiento de una moneda, fijado ya en Bybit para la cuenta activa (13/11). Exige `"confirm": "CAMBIAR_APALANCAMIENTO"` y un entero de 1 a 100. Si Bybit lo rechaza, nada cambia y responde con su mensaje |
| `POST /api/bot/credentials` | Claves de Bybit al bot. Exige `"confirm": "CAMBIAR_CLAVES"` y `demo` booleano. La suite no las guarda |
| `GET /api/bot/accounts`, `/accounts/{id}/summary` | Cuentas de Bybit del bot (sin el secreto; de la clave, los últimos 4 caracteres) y el patrimonio, el disponible y las posiciones de cada una |
| `POST /api/bot/accounts`, `/accounts/{id}/delete` | Agregar o borrar una cuenta. Exigen `"confirm": "CAMBIAR_CLAVES"`; agregar, además, nombre de 1 a 40 caracteres y `demo` booleano |
| `POST /api/bot/accounts/{id}/activate` | El bot pasa a operar con esa cuenta. Exige `"confirm": "CAMBIAR_CUENTA"` |
| `POST /api/bot/accounts/{id}/rename` | Renombrar. Exige `"confirm": "CAMBIAR_CONFIG"` |
| `POST /api/bot/trade` | Orden del panel a `/api/trade/manual`. Exige `"confirm": "ENVIAR_ORDEN_REAL"`, Market o Limit (el bot no tiene stop), cantidad, stop y objetivo a cada lado de la entrada, y una Limit que no cruce el precio |
| `GET /api/open-interest/{symbol}` | Serie local de 5 min (`oi_store`, `OrderFlowData/oi`) y, desde su final hasta ahora, Bybit REST `/v5/market/open-interest`. Con rango (`start_timestamp_ms`, `end_timestamp_ms`) o con `interval&days`. Lo de Bybit queda en memoria y su último tramo se repide pasados 60 s |
| `GET /api/vwap/{symbol}` | `vwap_calculator` de App 1 sobre las velas de Bybit, incluida la vela en curso (el indicador lo repide cada 30 s, solo el gráfico a la vista desde el 01/12). El de sesión guarda lo de cada sesión y calcula solo lo que cambió |
| `GET /api/support-resistance/{symbol}` | Regla de App 1 (`sr_levels.py`), solo velas cerradas. El indicador además recalcula en la página |
| `POST /api/rejection-patterns/detect` | `RejectionDetector` de App 1 con las velas cerradas de Bybit (o las enviadas). Nunca envía alertas |
| `POST /api/double-topbottom/detect` y `/chunk` | `DoubleTopBottomDetector` de App 1 con velas cerradas. Devuelve `patterns` además de los tramos: es lo que lee el indicador en vivo |
| `GET /api/orderflow/elements/{symbol}` | `of_elements.detect(..., live=True)`: días oficiales y, donde faltan, nube + PC con su flujo de `live/flow`. Corta en el último minuto guardado |
| `POST /api/orderflow/setups/{symbol}` | `of_setups.setups(..., live=True)` |
| `POST /api/orderflow/setups/{symbol}/evaluate` | "Evaluar" con días oficiales, como App 1. La comprobación final responde que se hace en App 1 (allí queda registrada) |
| `GET /api/orderflow/setups/{symbol}/validations` | Las comprobaciones de App 1, solo lectura |

- **Protección:** escucha en 127.0.0.1. Rechaza un Host o un Origin que no sean `localhost` o `127.0.0.1` (403), como el bot.
- **Pedidos a Bybit (13/11):** a lo sumo 10 por segundo desde el servidor (`candles.bybit_turn()`), y con "Too many visits" se espera y se vuelve a pedir. Ver "Watchlist".
- **Bot sin respuesta (12/11):** 503 si no hubo conexión (el bot no recibió nada) y 504 si se envió y no llegó respuesta (una orden pudo salir). Antes los dos daban 503.
- **No existen** las rutas de alertas de App 1 (`/api/pattern-alert`, `/api/proximity-alerts/batch`): el gráfico nunca envía nada al bot desde aquí.
- Si existe `web/dist`, el servidor sirve la página en `/`: una sola dirección.

## Servidor más liviano (01/12)

**Pedido del usuario:** cada vez que elegía una pestaña (el Bot, la Watchlist…) la app tardaba en responder; preguntó si era la conexión.

**Lo medido, con su suite abierta:**
- el servidor usaba 0.93 núcleos sin parar y 1.3 GB. Python corre su código de a un hilo por vez: cada pedido de la página esperaba turno;
- un pedido de 0.5 KB que pasa por la suite hacia el bot tardaba de 0.1 a 23 s, y el bot, preguntado directo, de 3 a 50 ms. No era la red ni el bot;
- en el registro del servidor, 1,549 pedidos lentos del VWAP de BTC. Cada gráfico lo repedía cada 30 s en sus 5 marcos, también oculto, y cada vez se calculaba entero: unos 2.4 s de CPU por moneda.

**Cambios:**
1. **El cálculo del VWAP** (`vwap_calculator.py` de App 1): el comienzo de cada sesión se busca con una búsqueda binaria, y el precio típico se calcula una vez. Antes cada punto buscaba su sesión desde la primera vela (4h de 365 días: 2.4 millones de pasos). Mismas sumas en el mismo orden: las bandas dan igual al bit (`tests/test_vwap_fast.py`). Los 5 marcos de una moneda: de 2.4 s a 0.7 s.
2. **La memoria del VWAP de sesión** (`market_routes._session_vwap`): las bandas de cada punto dependen solo de las velas de su sesión hasta él. Se guardan por sesión (`_VWAP_SESSIONS`, hasta 600) y se calcula solo desde la primera vela que cambió. Igual al bit que calcularlo todo (`run_checks.py`, con la vela en curso que cambia, una vela nueva y la ventana que se corre). Con la memoria, cada 30 s: 65 ms para los 5 marcos, contra unos 2,400 antes. El anclado y el móvil siguen como antes.
3. **Los gráficos ocultos no lo piden** (`VWAPIndicator.setLiveActive`, `IndicatorManager.setLiveActive` y el `isActive` de `MiniChart`, en App 1): solo el marco a la vista, y solo con el gráfico a la vista. Al volver a verse, si lo último tiene 30 s o más, pide en el acto.
4. **El Bot, el Journal y los Semáforos quedan armados** (`SuiteApp.jsx`), como el gráfico y la Watchlist. Ocultos no piden nada (`active`, también en la barra común: `SuiteShell` lo pasa al pulso). Al volver se ven al instante con lo que tenían y se ponen al día.
5. **`/api/suite/cpu?seconds=N`** (`cpu_sampler.py`): mira cada 10 ms dónde está cada hilo y cuenta. Da los núcleos que usó el proceso, los hilos ocupados, las líneas donde estaban (`self`), las funciones de su camino (`total`) y los caminos más comunes. Lo que espera (colas, sleep, select) va aparte. Una medición a la vez.

**Probado** el 01/12 en una copia aislada (servidor 13400 y página 13401, datos temporales, sin grabar, sin bot ni nada de fondo), con BTC 15m y el VWAP encendido: en 40 s mirando el gráfico, un solo pedido del VWAP, el de 15m (antes, los 5 marcos cada 30 s); en 40 s en el Bot, ninguno; al volver al gráfico, el de 15m en el acto; el Bot, la Watchlist y los Semáforos se ven bien al ir y volver; el medidor, en la copia: 0.03 núcleos.

**Sin medir:** el resto de lo que hace el servidor en segundo plano en la suite del usuario (la central, el scanner, el libro, las reglas en vivo, las acciones). Se cerró la suite en plena medición; con este código, `/api/suite/cpu` lo dice. No se probó en Electron.

**Las acciones (02/12).** Con el arreglo del VWAP ya en su suite, el usuario la abrió y se midió con `/api/suite/cpu`: de 0.93 a 0.54 núcleos, sin el VWAP entre lo que pesa. Lo que quedaba era casi todo de las acciones, y el 89% en el hilo que atiende la página: los detectores de acciones (unos 41%) y la historia de Alpaca (unos 25%), más el estado del almacén (unos 5%). Pidió corregirlo («Sí, corrígelo»).
- **El horario de Nueva York** (`alpaca_data.ny_offset_ms`): armar las velas de una acción lo pide por cada vela, de a un instante, con numpy y las fechas del cambio de horario calculadas cada vez. Ahora las fechas se guardan por año (`dst_bounds_ms`), y con 8 instantes o menos va sin numpy. `stocks.et_to_utc_ms` y `stock_feed.utc_day` se guardan (`lru_cache`). Por llamada: de 16 a 2.3 µs, de 18 a 0.6 µs y de 2.8 a 0.3 µs.
- **Armar las velas de un año de una acción** (118,170 velas de 1 minuto, medido aparte): 1 hora de 10.3 a 0.4 s, 4 horas de 10.5 a 0.3 s y 1 día de 3.1 a 0.1 s. Iguales al bit.
- **Fuera del hilo de la página:** armar las velas de acciones (`StockCandles._shape`), leer una página grande de Alpaca (más de 200 KB, `alpaca_data._get`) y pasar sus trades y quotes a columnas (`stock_history.fetch_day_cols`).
- **El estado del almacén** de `/api/suite/status` se guarda 2 minutos (`_STORE_INFO`).
- **Pruebas:** `stocks_checks.py` suma 4 (89): el horario de a uno igual que de a muchos junto a cada cambio de 2016 a 2030, la hora de NY a UTC guardada en cada día y el día UTC en sus bordes.
- **Medido en su suite (02/12, tras unirlo):** sin picos, 0.28 núcleos (antes 0.54); las acciones ya no aparecen.
- **La bajada del libro de la nube** (`book_cloud.py`, cada 10 minutos) releía y descomprimía cada minuto de los 7 días de libro de cada moneda solo para saber su cobertura: 63 s por vuelta, casi la mitad del servidor mientras duraba. Ahora `book_store.minute_cov` guarda lo leído de cada archivo y solo lee los bloques nuevos (los archivos solo crecen al final; si uno se reemplaza o se acorta, se lee entero). Con los archivos reales de la semana: 2.1 s la primera vez y 5 ms las siguientes. `book_cloud_checks.py` suma 3 (19). La copia del collector (`5.Order_flow/cloud_collector/book_store.py`) queda igual; la nube no usa esta función y no hace falta desplegarla.

**Medido en su suite después (02/12, 09:05, 11 minutos tras el reinicio):** lo de las acciones ya no aparece; el proceso siguió en 0.9 núcleos y el hilo principal ocupado bajó de cerca del 45 % al 37 %, casi todo leyendo la red (descargas tras el reinicio). Lo que más pesaba eran los Elementos OF de BTC 5m que piden los gráficos (pedidos de 11 a 35 s en el registro), en un hilo aparte.

**Los Elementos OF (02/12).** El usuario pidió revisarlo («Sí, revísalo»). Cada pedido recalculaba los umbrales de cada día con sus 30 días anteriores (`of_elements._thresholds`, el 81 % del pedido). Ahora se guardan entre pedidos con una huella de esas velas (App 1, `of_elements._thr_cache`): el pedido del gráfico (BTC 5m) baja de 1.4 a 0.24 s en un proceso aparte, igual al bit en 6 casos reales. Ver `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "ELEMENTOS DE ORDER FLOW", "Umbrales guardados entre pedidos (02/12)". Sin medir en su suite.

## Gráfico en vivo

- `MiniChart` con `backtestingMode={false}`: velas de `/api/historical` y el WebSocket de Bybit del navegador (`WebSocketManager.js` de App 1).
- **Footprints:** llegan hasta el último minuto armado del almacén, cerca de 1 minuto atrás. La vela en curso no tiene footprint completo.
- **Por qué no se veían (12/11):** el 11000 no estaba corriendo, así que no había nada grabado en vivo, y el almacén oficial de BTC llegaba al 04/11. Ahora la suite graba sola (`recorder.py`) y baja los días oficiales que faltan (`official.py`).
- **Grabación:** un solo proceso graba en `OrderFlowData/live/local` (candado `recorder.lock` en `local_tape.py`): la suite o el 11000, el que arranque primero; el otro reintenta cada minuto. Cada minuto se une con lo ya bajado de la nube (`sync_nube.py --sin-nube`) y se arman `live/store` y `live/flow`. La nube se baja aparte cada 15 minutos (`--solo-nube`), así una nube lenta no frena el armado. `SUITE_RECORD=0` lo apaga.
- **Días oficiales:** cada 6 horas (10 min después de arrancar), para las monedas que ya tienen almacén (BTC, ETH, SOL), corre `ingest.py --desde <día siguiente>` y `build_store.py`, que tienen su propio candado por moneda. `SUITE_OFFICIAL=0` lo apaga. La historia completa de una moneda nueva se baja desde el panel.
- **Step parejo (12/11, pedido del usuario):** todas las velas usan el mismo step, como en su App 1. Sin step escrito en el ⚙️ de Order Flow, el indicador pide `step_mode=uniform` y el servidor (`_uniform_step` en `main.py`) toma la mediana del rango de las últimas 500 velas cerradas del marco y la divide por 10, redondeada a 1, 2, 2.5 o 5 × 10^k. Se recalcula cada 6 horas, y la página lo mantiene mientras el precio no se aleje 30%. Hoy da en BTC 5 en 1m, 10 en 5m, 20 en 15m (lo que usa el usuario en App 1), 25 en 1h y 100 en 4h. ETH da 0.5 en 15m, SOL 0.025 y XRP 0.0005. Un step escrito en el modal manda. Antes el automático de App 1 daba a cada vela hasta 10 niveles, así que una vela ancha tenía celdas más grandes.
- **Indicadores:** los 19 de App 1 con todos sus modales: Volume Delta, Volume Profile, CVD, Interés abierto, Confluencia OI, Order Flow, FVG, VP Periodic, Volumen de Respuesta, Liquidaciones, Elementos OF (y sus setups), VWAP, Range Detection, Rangos horizontales (desde el 20/11: los detectores de la pestaña Régimen de App 1, con perfil de volumen opcional sobre cada rango, que en vivo crece con cada vela cerrada; ver su `CLAUDE.md`, "RANGOS HORIZONTALES"; no está en la Watchlist), Rejection, Double Top/Bottom, S&R, S&R v2 y Swing Detector.
- **Cambios en App 1 para el vivo (12/11), sin efecto en reproducción:** Interés abierto da por pedido solo hasta ahora y vuelve a pedir al abrir una vela nueva; `MiniChart` en vivo avisa `onDrawingsChange` al guardar dibujos. Double Top/Bottom y Rejection los vuelve a pedir la suite cada 5 minutos. Double Top/Bottom con "alertas" encendidas intenta `POST /api/pattern-alert`, que aquí no existe (queda un error en la consola, no se envía nada).
- **Cambio en App 1 (12/11):** la escala de precios del modo en vivo seguía todas las velas cargadas, y con 30 días de BTC las velas quedaban aplastadas. Ahora sigue las velas a la vista, como en reproducción. App 1 no usa el modo en vivo, así que su reproducción no cambia.
- **Ajustes:** cada indicador guarda sus ajustes en el `localStorage` de esta página (puerto distinto al de App 1), con las mismas claves de App 1.
- **Formato:** el de la pestaña principal de App 1 (no el del 2.º gráfico): barra de dibujo a la izquierda (deshacer, rehacer, borrar), encabezado con moneda, "+", estado, marcos (`TimeframeTabs`), Pestañas, Watchlist, Bot, Estilo, Indicadores y el botón del panel. Un `MiniChart` por marco queda montado: cambiar de marco no recarga. Hasta el 13/11 cada marco tenía su lista de indicadores, como en App 1; ahora es una sola para los cinco (ver "Pedidos tras probar la Watchlist").
- **Menú de indicadores en dos columnas (21/11, pedido del usuario):** con los de Williams y SMC no cabía. Va en dos columnas leídas de arriba abajo, con desplazamiento si la ventana es más baja. El ícono de ajustes va junto al nombre, y el selector del modo del interés abierto se lee con Oscuro. A 1366×768 cabe entero. Lo mismo en los menús de App 1 (ver su `CLAUDE.md`, "SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS", "Después (21/11)").
- **Pestañas** (dos hasta el 13/11, ahora de la 1 a la 5): el menú "Pestañas" abre `/?pestana=2` a `/?pestana=5` (en Electron, otra ventana). Cada una guarda su moneda y sus marcos (`suite_chart_<n>`); sus indicadores son los de la 1 hasta que se cambie uno en ella. Desvía los ajustes de los indicadores con un prefijo propio (`installOwnSettings` de `secondaryStorage.js`): la 2 el de App 1 (`app1_g2:`) y de la 3 a la 5 `suite_p<n>:`. Los dibujos son por moneda: al guardarlos en un marco pasan a los otros cuatro, a la Watchlist y a las otras pestañas que miran la misma moneda, por `BroadcastChannel('suite-drawings')`.
- **Monedas:** "+" agrega una moneda de Bybit (se comprueba en el servidor y se graba desde ese momento). Lista en `data/symbols.json`.
- En desarrollo, `window.__suiteCharts` da acceso a los gráficos desde la consola.

## Correcciones tras la primera prueba del usuario (12/11)

- **Footprints que no aparecían:** el primer armado esperaba la descarga de la nube, tardó más de 600 s y se cortó; cada armado siguiente volvía a esperarla, así que el almacén se actualizaba cada ~15 minutos y solo con lo del PC. Ahora el armado de cada minuto nunca baja la nube (ver "Grabación").
- **Descargas de la nube colgadas:** el collector guardaba sus footprints releyendo y reescribiendo el día comprimido dentro de su único bucle: se trababa hasta 30 s (`/health` tardaba de 1 a 30 s) y las descargas de `/api/tape` se quedaban a mitad. Corregido en el collector (ver `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md`) y desplegado el 12/11: las descargas llegan completas (BTC, 2 MB, en 48 a 93 s), aunque lentas, de 15 a 40 KB/s. `sync_nube.py` espera hasta 300 s sin datos por archivo: con 90 s, BTC (hasta 93 s) fallaba. Además baja con httpx: con `urllib`, que pide "Connection: close", el proxy de Northflank cerraba a mitad las descargas lentas (BTC: 0.68 de 2.08 MB, con un error de SSL), y por eso en el PC solo llegaban las monedas pequeñas. Medido en el PC: BTC y ETH completos, a unos 11 KB/s.
- **Velas de otro marco y saltos:** `getBybitInterval` de `MiniChart` no reconocía "1m", "1h" ni "4h" y los cinco gráficos pedían velas de 15m; el WebSocket compartido además tenía un solo marco. Ahora `WebSocketManager.js` suscribe por moneda y marco, y cada gráfico descarta velas de otro marco o anteriores a su última vela.
- **Dibujos que no se borraban:** los cinco gráficos escuchaban la tecla Suprimir; los ocultos guardaban su lista vieja al mismo tiempo y el dibujo volvía. Ahora solo responde el gráfico a la vista, y solo si borró algo.
- **Footprint "más bajo" que la vela:** era una vela que la grabación no cubrió entera (la app arrancó a mitad de la vela y la nube no llegaba). El footprint de una vela con hueco lleva encima "parcial".
- **Velas de Bybit:** `/api/historical` daba error 500 si Bybit tardaba; ahora reintenta tres veces y responde 503.
- **Footprints que nunca llegaban (segunda vuelta):** el servidor respondía `known_until` = ahora, y la página daba por vista una vela cuyos trades aún no estaban en el almacén (va 1-2 min detrás): quedaba vacía o parcial hasta recargar. En 1m pasaba con todas. Además la página nunca pedía la vela en curso. Ahora `/api/orderflow/historical` responde hasta el último minuto armado (`market_routes._live_cut`) y el indicador, solo en vivo, repide cada 10 s mientras el almacén va detrás, pide la vela en curso y cada minuto repide las velas sin datos o con hueco (la nube puede llenarlas después). Probado: los footprints de 1m aparecieron minuto a minuto sin recargar.
- **Días oficiales:** `official.py` bajó solo los días del 05 al 11/11 de BTC el mismo 12/11.

## Correcciones tras la prueba del journal (12/11)

El usuario probó la suite con PAXGUSDT 15m y pidió, además de escribir siempre en español:

- **Última vela dos veces:** el gráfico recarga el histórico cada 5 minutos. Si la recarga caía justo después del cierre de una vela y antes de que el WebSocket mandara la siguiente (en una moneda con pocos trades eso tarda), esa vela quedaba entre las cerradas y también como vela en curso. Se dibujaba dos veces y, al empezar la siguiente, se agregaba otra vez. Ahora `liveCandles.js` de App 1 (`mergeHistory`, `applyKline`, `withForming`, con `tests/liveCandles.test.mjs`) deja la vela en curso solo si es posterior a la última cerrada, conserva lo que el WebSocket cerró mientras se pedía el histórico y nunca agrega dos veces la misma hora.
- **"Solo dato" (punto 1):** el VWAP solo ofrecía soporte, resistencia, entrada u objetivo. Ahora todo nivel de cualquier indicador ofrece "Solo dato" (`DATA_ONLY = 'data'` en `analysisLevels.js`): queda en el análisis como precio de referencia, sin papel en el trade. Las marcas siguen con "Solo marca". En App 1, `patterns.references` lo cuenta como referencia con el papel "Solo dato".
- **Números en vez de etiquetas (punto 2):** las etiquetas moradas grandes tapaban las velas. Con `chosenStyle="numbers"` (la suite y, desde la misma noche, también App 1) cada elegido lleva un círculo morado pequeño con su número:
  - en un nivel, donde nace su línea, que es más tenue; nunca en las últimas velas (48 px del borde derecho);
  - en una marca, arriba a la derecha de su aro.
  
  Al pasar el mouse sobre el número sale la etiqueta: número, papel, nombre, precio, fuente y nota. El panel de trading muestra la lista numerada (`AnalysisLevels` de App 1 con `numbered`), con su papel editable, su nota y "×". La confirmación de la orden dice lo que va para el análisis. La imagen de la decisión lleva los mismos números, y el journal los lista en ese orden.
- **Lo elegido que se borraba (punto 3):** el panel lo sacaba de la lista al enviar la orden. Si el bot la rechazaba, o se cancelaba la Limit para cambiarla, la orden que sí se abría salía sin nada, y el journal tomaba esa decisión vacía (la más reciente). Además una Limit que se llenaba más de 15 minutos después no se unía a su decisión. Ahora:
  - la imagen sale al enviar, pero lo elegido sale de la lista solo si la orden queda en Bybit (`dropLevels`, solo lo enviado);
  - si el bot dice que no (respuesta `failed`, 4xx, o bot sin conexión), lo elegido y la nota "Por qué entro" siguen para la orden corregida y no se guarda decisión;
  - si no se sabe qué pasó (sin respuesta, 5xx o `unknown`), la decisión se guarda con una copia y la lista sigue;
  - la decisión guarda la orden de Bybit (`order_id`, `order_link_id`) y se une al trade que esa orden abrió, a cualquier hora (`open_order_id` del bot). La de otra orden conocida, como una Limit cancelada, ya no pasa al trade;
  - al cancelar desde la suite una Limit sin llenar, lo elegido para ella vuelve a la lista con su papel y su nota (`restoreLevels`), con un aviso. App 1 hace lo mismo al cancelar una orden pendiente.
- **Limitación:** una orden rechazada deja su imagen de decisión en `data/journal/images` sin usar.

Probado el 12/11 en la copia aislada (bot falso con la clase real del journal y velas reales de Bybit):
- el VWAP real elegido con un clic: el menú ofreció "Solo dato" y lo guardó con su nota; la banda inferior 1 como soporte;
- los números 1 y 2 en el gráfico y en el panel, y la etiqueta al pasar el mouse ("1 · Solo dato · VWAP 72329.8" con la nota);
- un rechazo de Bybit y un 409 del bot: lo elegido y la nota siguieron;
- una Limit aceptada: la lista quedó vacía y la decisión guardó la orden, la nota, la imagen con números y lo elegido;
- al cancelarla, lo elegido volvió con su papel y su nota;
- la Limit que la reemplazó lo llevó, y al abrirse el trade el journal mostró su decisión y no la de la cancelada.

Nada se probó contra el bot real ni contra Bybit.

## Panel de trading

- A la derecha, como en App 1, con pestañas Trading y Posición. Envía al bot real por `/api/bot/trade`.
- Toma la caja TP/SL del gráfico tocada más recientemente (creada o movida, como App 9). Sin caja: lado, SL % y TP % (obligatorios) y SL/TP rápido.
- Tamaño por monto fijo o por riesgo (`orderPlan.js` de App 1), redondeado al paso de la moneda en el bot y con su mínimo. Desde el 02/12 (decisión del usuario), el riesgo cuenta las comisiones: la de entrada (0.02 % en una Limit, 0.055 % a mercado) y la de salida en el stop, y lo que pierde y gana también.
- Tipo automático: a 0.1% o menos del precio Market; más lejos Limit si el precio debe volver. Si pediría una orden stop no se envía: el bot no las tiene.
- Se bloquea, con el motivo, sin bot, sin credenciales, en pausa, con la moneda sin configurar en el bot, con SL o TP del lado equivocado o con una Limit que cruza el precio.
- Confirmación con moneda, lado, tipo, cantidad, stop, objetivo, pérdida/ganancia y lo elegido para el análisis (numerado); "Cuenta REAL" en rojo si el bot está en LIVE. El resultado dice si quedó sin stop o es desconocido, para no reintentar.
- Lista numerada de lo elegido en el gráfico, sobre el botón de comprar o vender (desde el 12/11): papel ("Solo dato", soporte, resistencia, entrada u objetivo; una marca, "Solo marca"), nombre, fuente, precio, nota y "×".
- El título del panel y el de la confirmación dicen el modo y la cuenta activa del bot ("Panel de Trading · LIVE · Real BTC").
- Posición (desde el 12/11): cada posición de la moneda con lado, tamaño, entrada, P&L al precio actual, SL ("SIN STOP" en rojo si no tiene), TP y liquidación. Trae "Mover SL…", "Mover TP…" o "Poner TP…", "Quitar TP…" y "Cerrar posición…". Las órdenes de entrada pendientes traen "Cancelar orden…". Es lo mismo que se hace en el gráfico (ver "Posiciones en el gráfico").

## Posiciones en el gráfico

Pedido del usuario (12/11): ver, como en TradingView, el estado y el P&L de cada posición sobre el gráfico de su moneda, moviéndose con el precio, como parte del servicio del bot.

- **Qué se ve** (`positionLines.js` de App 1, vía `getPositionLines` de `MiniChart`):
  - la entrada con "Long 0.01 | +12.34 USD (+0.25%) ×", al último precio del gráfico y sin comisiones;
  - el SL y el TP con lo que se perdería o ganaría ahí;
  - el precio de liquidación;
  - las órdenes de entrada pendientes ("Limit compra 0.01 ×"), con su SL y TP adjuntos;
  - cada línea con su precio en el eje;
  - el % es el ROI sobre el margen, como en Bybit (cambio del precio × apalancamiento). El P&L usa el último precio del gráfico; Bybit usa el precio marca, así que difieren unos centavos.
- **Fuera de la vista** (corregido el 12/11, al probarlo el usuario con un short de BTC a 79,261.4, SL 82,293.4 y TP 65,227.5, con el precio en 71,534):
  - la etiqueta queda en el borde con ▲ o ▼ y su precio real ("▲ Short 0.003 @ 79261.4"), apilada con las otras y sin línea. Antes no decía el precio y parecía estar en el del borde;
  - las de arriba van bajo los botones del gráfico (HTML), que las tapaban; una etiqueta a la altura de los botones se corre a su izquierda;
  - **⇕** en la etiqueta de la posición, o un clic en una etiqueta fuera de la vista, ajusta la escala para ver entrada, SL y TP con sus líneas hasta el eje. Otro clic en ⇕ vuelve a seguir las velas. Es solo de la vista: no llega al bot. Con niveles lejanos las velas quedan apretadas.
- **Qué se hace, solo con el cursor de selección:**
  - × de la posición la cierra a mercado; × de una orden la cancela; × del TP lo quita;
  - la etiqueta del SL o del TP se arrastra para moverlo. La línea sigue al mouse con lo que se perdería o ganaría, y dice "no válido" del lado equivocado del precio;
  - sin SL o sin TP, las etiquetas "SL" y "TP" junto a la entrada se arrastran para ponerlos.
- **Confirmación:** cada acción pide confirmar con la moneda, la cuenta (y si es REAL), el precio ya llevado al tick como lo dejará el bot y el P&L en ese precio. Mientras viaja, la línea queda punteada con "moviendo…". El resultado sale en un aviso sobre el gráfico.
- **Datos:** `botBook.js` lee `/api/bot/positions` y `/api/bot/orders/open` cada 2 s para toda la página, y el gráfico a la vista se redibuja cuando cambian. Las ×, el arrastre y el panel van a las rutas `CERRAR_POSICION`, `MOVER_STOP` y `CANCELAR_ORDEN`. El bot vuelve a validar todo con el precio de Bybit.
- **Avisos de Windows** (`botNotifications.js`, solo la pestaña 1): aviso crítico del bot (por ejemplo una posición sin stop), pausa o reanudación, y posición abierta o cerrada. En Electron la página sigue trabajando oculta en la bandeja.
- **Con un bot de antes:** las posiciones llegan, solo de las monedas configuradas; las órdenes pendientes y las acciones no (hay que reiniciar el bot).

Probado el 12/11 en la copia aislada con un bot falso y el precio real de BTC, con eventos de mouse sobre el lienzo:
- arrastrar el TP 30 px pidió 72745.5 (llevado al tick) con +14.07 USD, y llegó al bot falso una vez;
- un SL arrastrado sobre el precio de un long no pidió confirmación y avisó;
- × del TP, de la orden y de la posición llegaron una vez cada uno;
- en un short sin stop, el SL arrastrado desde la entrada pidió 72368.7 con −13.37 USD;
- el TP escrito en el panel llegó igual.

Nada se probó contra el bot real ni contra Bybit.

**Probado en Demo el 13/11** (pedido del usuario), con la suite y el bot reales y la cuenta Demo del usuario, en XRPUSDT con 20 XRP:
- una compra a mercado entró con su SL y su TP, y el panel (pestaña Posición) mostró "Mover SL…", "Mover TP…", "Quitar TP…" y "Cerrar posición…";
- mover el SL y el TP, quitar el TP y volver a ponerlo llegaron a Bybit. Cada confirmación dijo la cuenta, el precio y lo que se perdería o ganaría ahí;
- el servidor y el bot rechazaron, sin tocar la posición, quitar el SL, un SL de un long sobre el precio y cerrar sin la palabra;
- "Cerrar posición…" cerró a mercado, y el short de BTC del usuario siguió con su SL y su TP;
- una Limit a 0.96 quedó pendiente con su SL y su TP, y "Cancelar orden…" la canceló;
- el journal anotó el trade con su origen, sus 4 cambios de SL/TP y las imágenes de apertura y cierre. Tiene una nota de prueba.

Las acciones se probaron desde los botones del panel, no arrastrando las líneas del gráfico. La página de la prueba se abrió con `?tab=5`, que no existe (es `?pestana=`): quedó como pestaña 1 y tomó una segunda imagen de cierre del trade. Detalle en `10.TradingBotDesktop/CLAUDE.md`, "Apalancamiento desde la suite y prueba en Demo".

## Configuración del bot

En Bot > "Configuración y riesgo" (`BotConfig.jsx`), lo de App 10:
- **Riesgo:** riesgo diario usado y su reinicio, límite diario, riesgo por trade para todas las monedas y método de ejecución (integrado o secuencial).
- **Orígenes de alertas:** Analizador, Watchlist y Order Flow.
- **Monedas:** riesgo, SL %, TP %, dirección (DISABLED, LONG, SHORT, BOTH) y precisión de Bybit por moneda; agregar una con riesgo, SL, TP y apalancamiento.
- **Apalancamiento** (13/11, pedido del usuario; antes solo se fijaba al agregar la moneda): se escribe en su celda y sale "Aplicar".
  - La confirmación dice de cuánto a cuánto, que el bot lo fija ya en Bybit para la cuenta activa, y que una posición abierta cambia su margen y su liquidación.
  - Va al bot con la palabra `CAMBIAR_APALANCAMIENTO` (ruta `/api/config/leverage` del bot). Si Bybit lo rechaza, nada cambia y sale su mensaje.
  - No es parte de "Guardar": se aplica aparte.
  - Probado en la copia aislada con un bot falso: la confirmación dijo "de 10x a 7x" y llegó una sola llamada con BTCUSDT y 7. El servidor rechazó el pedido sin la palabra y con 7.5. Con el bot real no se probó: el que corría no tenía la ruta.
- **Cuentas de Bybit:** ver la sección siguiente.
- Cada cambio pide confirmación en la página y la palabra en el servidor.

## Cuentas de Bybit

Pedido del usuario (12/11): agregar otras claves de Bybit, para trading real o de otras cuentas, y manejarlas todas desde la suite. Eligió **una activa a la vez**.

- **Dónde:** Bot > "Configuración y riesgo" (`BotAccounts.jsx`). Una fila por cuenta con nombre, DEMO o REAL, los últimos 4 caracteres de la clave, patrimonio, disponible y posiciones abiertas ("sin SL" en rojo si alguna no tiene stop). Botones "Usar esta…", "Renombrar" y "Borrar…" (la activa no se borra). Abajo, el formulario para agregar una (nombre, API key, secret y Demo) y "Actualizar saldos".
- **Una activa:** el bot opera solo con ella, en las alertas automáticas y en el panel de trading. La dicen el título del panel, la confirmación de cada orden y la tarjeta "Modo · cuenta activa" del módulo del bot.
- **Cambiar de cuenta:** pide confirmación y avisa que las posiciones de la cuenta anterior siguen en Bybit con su stop y su objetivo, pero el bot deja de vigilarlas. El bot valida la clave antes (rechaza una mala o de solo lectura). Responde 409 si hay una orden ejecutándose, y mientras cambia no empieza ninguna.
- **Agregar:** la cuenta no pasa a ser la activa. El bot la valida en Bybit y la guarda aunque falle, con el motivo (⚠ junto a la clave).
- **Claves:** van directo al bot (`3.TradingBot_Python/config/accounts.json`, fuera de git, como `credentials.json`). La suite no las guarda, no las escribe en su registro y no las muestra.
- **Compartido entre cuentas:** la configuración por moneda, las direcciones, los orígenes, la pausa y el riesgo diario son del bot y valen para la cuenta activa.
- **Detalle del bot:** `10.TradingBotDesktop/CLAUDE.md` sección "Cuentas de Bybit".

Probado el 12/11 en la copia aislada con un bot falso:
- tabla con dos cuentas y sus saldos;
- cambio a la real: el título del panel pasó a "Panel de Trading · LIVE · Real BTC";
- renombrar, agregar y borrar llegaron al bot con su palabra.

El bot se probó con un Bybit simulado (`accounts_checks.py`). Nada se probó contra Bybit real.

## Journal

> Desde el 29/11 el journal es un módulo propio con cuatro pestañas (Resumen, Trades, Días e Informes): ver "Bot, Journal y Semáforos (29/11)". Lo que sigue (los datos, las imágenes, el análisis post-trade, el dashboard y el Excel) no cambió.

Paso 4 (12/11): el journal será el Observador de App 1 con trades reales (requisito 5 del usuario). Primera parte, en Bot > "Journal" (`JournalView.jsx`), con los hechos que anota el bot (`10.TradingBotDesktop/CLAUDE.md`, sección "Journal de trades reales"):
- **Resumen:** trades cerrados, acierto, P&L neto de comisiones (de Bybit), R promedio (cuántos tenían SL) y abiertos. Con más de un origen, una tabla por origen (por ejemplo WATCHLIST · SWING_DETECTOR o MANUAL · MANUAL_TRADE).
- **Trades:** abiertos primero, con el P&L sin realizar de Bybit (precio marca). Cada fila trae apertura, moneda, lado, origen, tamaño, entrada, salida promedio, SL inicial, P&L, R, duración y estado:
  - "sin posición": el journal lo tiene abierto pero Bybit ya no;
  - "antes": ya estaba abierta cuando empezó el journal.
  
  Se puede ver 7, 30, 90 o 365 días, y "Pedir cierres a Bybit" no espera el minuto.
- **Detalle** (clic en una fila): cuenta, apalancamiento, SL y TP iniciales y actuales, riesgo, cada cierre parcial, los cambios de SL/TP y las notas, con un campo para agregar otra.
- **Lo del Observador** (12/11, segunda parte), con lo de App 1 sin copiarlo:
  - **Decisión:** al enviar una orden desde el panel se toma la imagen del gráfico a la vista (con contexto, como la de decisión de App 1, y con los números de lo elegido). Cuando el bot responde se guardan la imagen, lo elegido en el gráfico para el análisis (niveles y marcas con su papel y nota), la orden propuesta, su número en Bybit y la nota opcional "Por qué entro". Lo elegido sale de la lista solo si la orden quedó en Bybit (ver "Correcciones tras la prueba del journal"). No frena la orden.
  - **Apertura y cierre:** la página toma la imagen cuando ve abrirse o cerrarse una posición en cualquier moneda. Si es la moneda a la vista, la toma de ese gráfico 1.5 s después, para que se dibuje la línea.
  - **Lo elegido en la imagen de apertura** (13/11, como App 1): la imagen dibuja, con sus números, los niveles de la decisión de ese trade (`openDecision.js`). Los busca en el journal del bot: el trade abierto de esa moneda y lado, a 10 minutos o menos de la apertura y con la entrada a menos de 0.5%, con su decisión unida. La decisión se guarda cuando el bot responde a la orden, y la posición puede verse antes: pregunta hasta 4 veces, cada 2 s. Un trade sin decisión (de una alerta) no lleva nada elegido. Antes la imagen dibujaba la lista del panel, que tras enviar la orden ya es la del trade siguiente.
  - **Moneda que no está a la vista** (12/11, pedido del usuario), o el gráfico oculto en el módulo del bot: `OffscreenCapture.jsx` arma su gráfico fuera de la pantalla, en `document.body`, y toma la imagen. Usa el marco a la vista, los indicadores de esa moneda y el tamaño del gráfico, con las líneas de la posición. Espera las velas (hasta 25 s) y luego 6 s para indicadores y footprints. Tarda unos 10 s, una imagen a la vez, y después se quita. Quien opera no ve nada, no se abre ninguna ventana y su vista no cambia.
  - **Solo la pestaña 1** toma estas imágenes: las otras las repetirían. Un cambio de cuenta no cuenta como apertura ni como cierre.
  - **Imagen de cierre como en App 1** (12/11, pedido del usuario: "me gusta más como lo hace la app 1"). `closePlan` en `ChartView.jsx` busca el trade en el journal del bot: misma moneda y lado, abierto antes y con la entrada a menos de 0.5%. Con él, la imagen:
    - encuadra desde la apertura hasta la vela más reciente (`showFrom`), con velas antes como contexto;
    - dibuja la caja del trade (`getTradeBoxes`) con la entrada y el SL y el TP vigentes al cerrar, hasta el cierre. Si se movieron, salen los nuevos. Al probarlo, el usuario movió los de ARB y salían los iniciales. Los iniciales siguen en el journal, en "SL inicial" y en el R;
    - muestra lo elegido para el trade, con sus números (los niveles de su decisión);
    - ajusta la escala a la caja completa.
    
    Usa el marco a la vista si el trade cabe en 200 velas (`closeFrame`); si no, el primer marco mayor donde quepa, fuera de la pantalla. Nunca uno menor. En el gráfico a la vista la caja solo existe mientras se dibuja la imagen: tu vista no la muestra. Sin el trade en el journal, la imagen sale como antes. De una posición "anterior" la caja empieza cuando el bot la vio.
  - **"10 velas después"** (12/11, pedido del usuario, como la de cierre de App 1): la misma imagen, en el mismo marco, termina 10 velas después del cierre (`showUntil` de `captureScreenshot`). Así se ve lo que hizo el precio tras salir. En 15m son 2.5 horas.
    - Al cerrar queda en `localStorage` (`suite_after_shots`, de la pestaña 1), así sobrevive a cerrar o reiniciar la suite.
    - Las vencidas se toman fuera de la pantalla al abrir la página y cada 30 s. Una tomada tarde termina igual a las 10 velas.
    - Se descarta si venció hace más de 3 días o si la apertura ya no está en los días que carga el marco. Tres intentos sin imagen, también.
    - Se guarda como contexto `after`, con `at` = hora del cierre y `until` = final de la imagen. Se une al trade como la de cierre, y el journal la muestra como "10 velas después" con la hora en que termina.
  - **Unión:** el contexto se une al trade del bot de la misma moneda y lado. La decisión, por la orden que abrió el trade (`open_order_id` del bot) a cualquier hora; sin ella, la más reciente hasta 15 minutos antes de abrir que no sea de otra orden conocida. La imagen de apertura, hasta 5 minutos después, y la de cierre, hasta 15 minutos después.
  - **Medidas al decidir:** las 58 de App 1 (`measures.compute`, `row_at`, `read_row`) con velas de Bybit, en la última vela de 15m cerrada antes de decidir, vistas desde el lado del trade. Se calculan al abrir el detalle, unos 10 a 20 s; las de un trade cerrado quedan guardadas en `data/journal/measures`.
  - **Delta e interés abierto de los días recientes** (13/11, versión 2 de las medidas; las guardadas antes se vuelven a calcular). Antes salían "—" en los días sin almacén oficial.
    - **OI:** la serie local de App 1 (`OrderFlowData/oi`, hoy solo BTC hasta el 05/11) y, lo que le falta, Bybit REST de 5 minutos, desde 26 horas antes de decidir (`journal_reading.oi_series`). Cada dato se usa 5 minutos después de su marca, como en App 1.
    - **Delta:** donde falta el día oficial, el de la nube y el PC (`live/store`), sin las velas que tocan un hueco de 10 s o más de la grabación ni las posteriores al último guardado. Las reconexiones del WebSocket (la mitad de los huecos, de 5.8 s) no dejan su vela sin delta. En las 8 velas de 15m con una de ellas el volumen quedó entre 0.1% y 0.6% bajo el de Bybit, y en una de XRP 6.4%. Sin esto, el delta de 4 horas casi nunca tendría sus 16 velas.
  - **Lo máximo a favor y en contra,** en R del SL inicial, con velas de 5 minutos.
  - **Lectura de la regla del laboratorio** (13/11, como el Observador de App 1): `journal_reading.py` llama a `observer.read_at` de App 1, sin copiarlo, en el minuto de la decisión (o de la apertura, sin decisión), con la entrada planeada en el panel (o la del trade) y solo lo ocurrido antes.
    - Lee el almacén de trades con `live=True` (días oficiales y, donde faltan, nube + PC) y el OI de arriba.
    - El detalle muestra, bloque por bloque, lo que leía la regla: contexto de 4 horas y de 1 hora (a favor, en contra o sin dirección, con su eficiencia y el volumen en velas alcistas), el movimiento con volumen vigente de cada marco, la zona más cercana a la entrada (cluster de volumen o FVG, a qué % y lo que daría el azar), el OI en 4 horas y el volumen de la última vela de 15m. Abajo, cuántas de las 8 partes de la regla estaban.
    - Como en App 1, solo con el trade cerrado: con el abierto, la ruta responde `hidden` y el detalle lo explica. No hay columna "Tú": la suite no pide marcas.
    - **Parcial:** la regla mira 45 días antes de la decisión. Si la moneda tiene menos días seguidos de trades grabados, la lectura se ve con un aviso y no entra en el informe: un contexto o un movimiento que no alcanzó a ver contaría como ausente. Hoy son completas BTC, ETH, SOL y ARB (almacén oficial); las demás monedas tienen trades desde el 12/11 y serán completas desde fines de diciembre.
    - Se guarda en `data/journal/readings` cuando el almacén ya llegó a la hora de la decisión (la nube baja cada 15 minutos), o pasados 2 días. Mientras tanto se repite a lo sumo cada 5 minutos.
  - **Informe:** "Informe: qué distingue a las ganadoras" compara ganadoras y perdedoras en cada medida con `patterns.compare_groups` de App 1 ("Separa": en qué parte de los pares la ganadora tiene el valor mayor; "más que el azar" si supera el umbral de las permutaciones). Con menos de 30 trades o de 5 por grupo avisa que solo describe.
    - Desde el 13/11 suma "Lo que leía la regla del laboratorio", con las funciones del informe del Observador de App 1 y solo lecturas completas: acierto y R con y sin cada condición, cuánto sigues cada parte de la regla, entradas cerca de una zona contra el azar, y tus mejores trades contra los peores (desde 6 con R). Dice cuántas lecturas son parciales, cuántos trades no tienen lectura y cuántas faltan. El R es el del bot: P&L neto sobre (entrada − SL inicial) × cantidad cerrada.
    - Calcula hasta 8 medidas y 8 lecturas que falten por pedido. Unas medidas de la versión anterior que no alcanzan a recalcularse se usan igual: solo les falta el delta y el OI recientes.
  - **Ver en el gráfico:** cambia a la moneda del trade, lleva la vista a su apertura (`focusOn`) y dibuja su caja (`getTradeBoxes`) hasta "Quitar". La caja de un trade cerrado lleva el SL y el TP vigentes al cerrar, como su imagen de cierre. La de uno abierto lleva los iniciales: los vigentes ya están en las líneas de la posición.
  - **Análisis post-trade** (13/11, pedido del usuario: dibujar sobre el trade, por ejemplo sus conclusiones, y guardar una imagen en el journal). En la barra de "Ver en el gráfico", "Análisis post-trade":
    - **Dibujos aparte:** lo que se dibuja va a una capa del trade (`data/journal/analysis/{trade}.json`), no a los dibujos de la moneda. Mientras dura el análisis, los cinco marcos muestran esa capa en lugar de los de la moneda (`drawingsSource` de `MiniChart`). No pasa al panel de trading (caja TP/SL), al Swing (rectángulos) ni a las otras pestañas. Al volver a abrir el análisis del trade, otro día, sus dibujos siguen ahí y se pueden editar.
    - **Lo elegido:** los niveles de la decisión de ese trade, con sus números (`chosenItems` de `MiniChart`), en lugar de la lista del panel. Mientras tanto un clic no abre el menú de niveles: cambiaría la lista del panel, que no está a la vista.
    - **"Guardar imagen en el journal":** la imagen del marco a la vista tal como se ve (caja, lo elegido y lo dibujado, sin la selección ni el resaltado de un dibujo), con la "Conclusión (opcional)" de la barra. Se guarda como contexto `analysis` con el número del trade, y el journal la muestra entre las imágenes del trade como "Análisis post-trade", con su conclusión. Se pueden guardar varias.
    - **Termina** con "Terminar análisis", "Quitar", otra moneda o "Ver en el gráfico" de otro trade: vuelven los dibujos de la moneda. Si se cambia de capa mientras se guarda un dibujo, ese aviso no pasa a la otra capa. Con una conclusión escrita y sin guardar, "Terminar análisis", "Quitar" y "Volver al journal" preguntan antes de perderla.
    - **"Volver al journal"** (13/11, pedido del usuario), en la barra con o sin análisis: quita el trade del gráfico y abre el journal en ese trade, en "Trades", con los días que lo incluyen y la vista en su detalle. Lo dibujado ya quedó guardado en su capa.
    - **Borrar una imagen del análisis** (13/11, pedido del usuario): "Borrar" bajo cada imagen de análisis del detalle, con confirmación. Solo las de análisis: las de decisión, apertura y cierre no. El archivo de contextos solo se agrega: queda una línea `removed` que la quita del journal, y el PNG se borra si ningún otro contexto lo usa. Los dibujos del análisis no se tocan.
    - La barra del trade y los avisos se centran sobre el área del gráfico (`position: relative` en `.backtesting-main` de la suite): antes, en una ventana angosta, el comienzo de la barra quedaba bajo la barra de dibujo.
  - **"Al TP" y "Al SL"** (12/11, pedido del usuario): columnas de la tabla de trades. Para los abiertos, cuánto debe moverse el precio marca de Bybit, en % del precio, para tocar el TP y el SL vigentes, del libro de posiciones (cada 2 s). Negativo: ya lo pasó. "sin TP" o "sin SL" si no tiene. Los cerrados muestran "—".
- **La estrategia en cada trade** (02/12, fase 1 de «medir todo en cada trade», pedido del usuario: tener en el Observador toda la información posible de cada trade, empezando por los indicadores de la estrategia). Pestaña «Estrategia» de la ficha del trade (`JournalStrategy.jsx`, cuentas en `journalStrategy.js`):
  - **Un trade de la semiautomática** (origen CENTRAL): lo que decía su estrategia al cierre de la vela de la señal, con la versión exacta que estaba armada: el contexto (velas seguidas en que se cumplía), la zona (si se cumplía, la toca, cerca, salió y a cuántos ATR estaba la más cercana), cada paso (cuántos bloques juntos de cuántos, cuándo se cumplió y el plazo que le quedaba, con su texto), la señal, cada bloque con hace cuántas velas se cumplió por última vez, y la tira de sus últimas 60 velas capa por capa. Arriba, lo que hizo la semiautomática (precio, stop y de dónde salió, objetivo y cantidad).
  - **Un trade del panel:** lo que decía cada estrategia armada en esa moneda al decidir (en señal, a punto, contexto, zona, pasos), desplegable con el mismo detalle. Una estrategia de un solo lado ante una orden del otro da el lado que tiene y lo dice («solo opera largos»).
  - **Se anota en su momento, nunca después:** el vigilante (`kitchen_watch._record`) escribe la lectura de cada señal en `data/kitchen/readings/AAAA-MM-DD.jsonl`, aparte de la señal (el registro que se lee no crece). Al guardar una decisión del panel, `journal_routes` pide al vigilante la foto de las estrategias armadas en esa moneda (`KitchenWatch.snapshot`): el estado de la última vela cerrada hasta la hora de la decisión; si la vela de ahora cerró después, la anterior (`prev`). Queda en `data/journal/central.jsonl`, aparte de los contextos.
  - **Unión:** un trade CENTRAL se une a su señal por la orden de Bybit que lo abrió (`open_order_id` del bot, igual al `order_id` de la acción de la semiautomática, `KitchenWatch.order_reading`, buscado en los días de la apertura); un trade del panel, por su decisión (moneda, lado y hora de guardado).
  - **Ruta:** `GET /api/journal/strategy/{id}`: `signal` (la señal, lo que se hizo y la lectura), `watching` (la foto al decidir) y `docs` (el documento de cada versión, de `kitchen_store`).
  - **App 1:** `kitchen.status` trae en cada lado `blocks`, hace cuántas velas se cumplió cada bloque (`_ago`, hasta 200 velas). No cambia lo que se evalúa (`test_el_estado_vela_a_vela_es_igual_al_calculo_de_una_sola_vez` lo compara con todas las velas).
  - **Lo anterior al 02/12 no tiene lectura:** la ficha lo dice. Las acciones al simulador no se unen todavía (su journal es otro).
  - **Pruebas:** `kitchen_checks.py` suma 11 (65), `journal_checks.py` 6 (95) y `journalstrategy.test.mjs` (8).
  - **Visto en pantalla** el 02/12 en una copia aislada (servidor 13400 con datos en una carpeta temporal y un bot falso), con la lectura de una señal real de BTC 15m armada con el motor de App 1 sobre las velas del caché: la pestaña en los dos trades, a 1366×768. Sin ver en Electron ni con los estilos oscuros.
- **Los testigos, los tres momentos y el informe por estrategia** (02/12, fases 2 a 4, hechas seguidas a pedido del usuario: «sigue con las fases 2 a 4 sin pedirme autorización», y que un trade manual tenga todo menos la cocina):
  - **Testigos** (`watch_measures.py`, 30 medidas en 9 grupos «Testigos · …», en todos los trades, manuales o de la central): distancia a las EMA 20, 50 y 200 y pendiente de la EMA 50 en 15m, 1h y 4h (en ATR); la VWAP de la sesión de 15m en desviaciones de sus bandas (vacía en la primera vela de la sesión, que no tiene bandas); el medidor del Lector VPA en 15m, 1h y 4h; los Elementos OF a favor y en contra en las últimas 24 horas (96 velas de 15m; antes de unir a main eran 4 velas, el usuario pidió 24 horas); lo liquidado en 30 días a menos de 3 % por delante y por detrás del trade (una fuente por día, como el indicador); en Hyperliquid, las liquidaciones de las cuentas seguidas a menos de 5 % por delante y por detrás y su funding (de la última vuelta grabada, hasta 45 minutos antes); el último funding de Bybit y su percentil entre los 90 anteriores; BTC (cambio en 4 y 24 horas y distancia a su EMA 50 de 4h) para las demás monedas, y el régimen de 4h (`trade_regime` de App 1). Todo desde el lado del trade (positivo es a favor) y con la última vela cerrada antes de la hora, cada fuente con lo conocido hasta ahí. Lo que no se pudo leer queda «—».
  - **Tres momentos** (`journal_measures.moment`): todas las medidas (menos las del libro) también al abrirse y al cerrarse la posición, en `moments.open` y `moments.close` (`same: "decision"` si cae en la vela de la decisión). Medidas versión 5: las guardadas se vuelven a calcular solas.
  - **Trayectoria** (`journal_measures.trajectory`): en R del SL inicial, con velas de 5 minutos de la apertura al cierre (hasta 600 puntos; más, juntadas): el cierre, lo mejor y lo peor de cada vela, y en resumen cuándo tocó +1R, +2R y −0.5R, cuándo hizo lo mejor y lo peor antes de lo mejor. En la ficha, un dibujo bajo «Recorrido del trade».
  - **En la ficha:** «Medidas» trae «Al decidir · Al abrirse · Al cerrarse · Los tres» (lado a lado).
  - **Informe por estrategia** (`/api/journal/report?group=&moment=`): `groups`, cada estrategia de la central (sus versiones juntas), los manuales y cada origen, con trades, acierto, P&L y R por trade; el informe de ganadoras contra perdedoras solo con los trades de un grupo y con las medidas de un momento. En «Informes», dos selectores y la tabla por estrategia (un clic filtra).
  - **«Medidas a Excel»** (`/api/journal/measures-table`, `journalMeasuresExcel.js`): hoja «Medidas» con una fila por trade cerrado y una columna por medida y momento, más su trayectoria; «Por estrategia» y el catálogo de columnas. Calcula de a 8 medidas que falten y vuelve a pedir hasta tenerlas todas.
  - **Pruebas:** `watch_measures_checks.py` (18), `journal_checks.py` (106) y `journalmoments.test.mjs` (6). Pasan las del simulador y el ejecutor de acciones, la central y `run_checks.py`.
  - **Medido con datos reales** (02/12, solo leyendo): un trade de ETH y uno de BTC con velas y funding de Bybit, el almacén y lo grabado de Hyperliquid; unos 10 a 30 s por trade la primera vez (el journal lo calcula al abrir la ficha y de a 8 en el informe).
  - **Visto en pantalla** en la copia aislada, a 1366×768: la trayectoria, «Los tres», el informe por estrategia con su filtro y el Excel descargado. De paso, la fila de pestañas de la ficha pasa a dos líneas si no cabe (con «Estrategia» ya no cabía «Notas»).
  - **Sin ver:** Electron (la descarga del Excel) y los estilos oscuros.
- **El informe nuevo de Informes** (03/12, pedido del usuario: los informes eran «en su mayoría texto»; quería algo «más gráfico, intuitivo y claro», en el estilo de lo hecho esos días en App 1 y aquí. Vio tres prototipos en un lienzo, https://claude.ai/artifact/Q2JTKMtWUmwNVdxUnYCjZM, y pidió «los 3 unidos [...] más bonito e inspirador»: el prototipo D). Arriba de Informes (`JournalStory.jsx`, cuentas en `journalStory.js`), solo con la fuente Bybit, de arriba abajo:
  - **la respuesta del periodo:** una frase con lo que gana (las estrategias en verde y el régimen de 4h donde más se ganó, sumando todas) y lo que pierde (las de R negativo con 5 o más, por lo que perdieron en total), junto a la curva de R acumulado de los trades cerrados del periodo; debajo, el acierto en un anillo, el P&L neto, la peor caída desde un máximo (en R) y cuántas estrategias van en verde;
  - **tus estrategias:** una tarjeta por estrategia de la central y otra por los manuales, con la luz de los Semáforos (verde va bien: más de +0.2 R por señal en vivo, o por trade real si no es de la central; fucsia revisar; gris con menos de 10). Cada una con su cifra, la curva de sus señales en vivo (simuladas con su salida, como «Vivo vs backtest») y la tira del régimen de 4h. Las de varias versiones toman la de más señales en vivo; el régimen junta las versiones. Los orígenes sueltos (anterior, externa…) no llevan tarjeta: cuentan arriba. Un clic abre su diagnóstico: qué le pasó en palabras, su curva grande, su R por régimen, qué bloque sobra (con el nombre del catálogo) y «Solo esta en el detalle» o «Escribir una lección»;
  - **el viaje de los trades:** cuatro momentos con su cifra y ocho preguntas numeradas: antes de entrar (las condiciones de la regla que más cambiaron el R, con contra sin; las medidas que más separan ganadoras de perdedoras, con la franja del azar: |separa − 50 %| hasta el umbral del servidor, el mismo de «más que el azar»), al entrar (el reparto de las señales de la central y lo que dio cada freno; el costo de entrar de cada orden), mientras está abierto (cada trade de lo peor a lo mejor y dónde salió; las posiciones a la vez en 4 días) y al salir (los stops como cuadros; las liquidaciones por delante y por detrás);
  - **qué hacer ahora:** hasta tres pasos sacados de los datos: un freno que dejó fuera señales que ganaban (3 o más cerradas, 60 % o más ganaban), la peor estrategia en un régimen (8 señales o más, −0.5 R o menos: abre «Lecciones» con la lección escrita, sin crearla) y las versiones sin backtest (o una por debajo del suyo);
  - **«Ver el detalle»** (plegado, recordado por pestaña en `suite_journal_detail_<n>`): el informe de ganadoras de siempre y las diez partes del seguimiento. Los pasos y las tarjetas lo abren en la parte que toca (`want` de `JournalInsights`). El dashboard de App 1 sigue debajo, sin cambios.
  - **Datos:** las mismas rutas del seguimiento (`useInsight`, sin estrategia elegida) y su propio informe de ganadoras de todos los trades al decidir, pedido al entrar a Informes y otra vez cada 5 s mientras le falten medidas (hasta 30 veces): antes había que pulsar «Armar el informe». Las tarjetas no lo esperan: salen con lo en vivo y suman lo real al llegar. Con medidas por calcular (un día con muchos trades nuevos), el primer informe tarda unos minutos.
  - Sin CSS nuevo: colores del estilo (`--ux-*`, `color-mix` para los suaves) y el verde y el fucsia de los Semáforos (`SEM_GREEN`, `SEM_MIDDLE`).
  - **Pruebas:** `journalstory.test.mjs` (12).
  - **Más rápido** (03/12, el usuario esperó varios minutos sin ver nada en las pestañas del seguimiento): las medidas de cada trade (versión 6 desde esa mañana: todas se volvían a calcular) tardaban unos 19 s por trade, una a la vez. Unos 11 s eran velas de Bybit pedidas otra vez para cada trade (la clave llevaba los días de su edad): ahora se piden en tramos de 30 días y un pedido más largo y fresco de la misma moneda y marco sirve recortado (`journal_measures._candles`); con la misma moneda, de 19 a unos 5.5 s por trade, con las mismas medidas en 4 trades reales. Y Hyperliquid convertía enteros dos días de posiciones por momento: ahora se guarda la hora de cada línea y se lee solo la última antes de la hora (`watch_measures.hl_last_row`), de 0.51 s a 9 ms, igual en 60 horas reales y en 400 de prueba (`watch_measures_checks.py` suma 1: 19).
  - **Visto en pantalla** el 03/12 en una copia aislada (servidor 13400 con copias de `data/journal` y `data/kitchen`, y un bot que solo reenvía los GET al real), con los datos reales de 30 días, a 1366×768: la frase, las tarjetas, el diagnóstico de dos estrategias, los cuatro momentos, los pasos, «Escribir la lección» y el detalle con el informe ya armado. Esa copia tardó unos 5 minutos por pedido del informe (17 trades nuevos ese día, con sus medidas en tres momentos). Sin ver con los estilos oscuros ni en Electron.
- **Cómo le va a cada estrategia, en Semáforos › Estrategias** (03/12, pedido del usuario: el gráfico de las tarjetas del informe nuevo «y otra info importante para que sea fácil decidir desactivarlas o dejarlas trabajando»): cada tarjeta lleva una columna de los últimos 30 días (`StrategyHealth` en `CentralStrategies.jsx`). Muestra la luz (verde, fucsia o gris, como en el informe), su R por señal en vivo, la curva de sus señales en vivo (simuladas con su salida) con lo ganado en total, sus trades reales (R por trade y P&L), la tira del régimen de 4h y una línea para decidir: dónde pierde (−0.3 R o menos por señal en 5 o más) o, si no, dónde gana (`decideWord`). Las mismas cuentas que las tarjetas del informe (`strategyCards`), con las rutas del seguimiento (backtest y régimen) y los trades reales del journal del bot agrupados por estrategia (`realGroups`), sin esperar al informe de ganadoras. Visto en una copia aislada con los datos reales; `journalstory.test.mjs` suma 1 (13). Las armadas van primero las que tienen trades reales, después las que solo dieron señales y al final las que no hicieron nada (`workRank`; `journalstory.test.mjs`, 14).
- **Ancho de la ficha** (03/12, pedido del usuario): en «Trades», el borde izquierdo de la ficha del trade se arrastra (`JournalTrades.jsx`). Va de `SHEET_MIN` (320 px) a lo que deja a la lista al menos `LIST_MIN` (680 px; con menos se pierden columnas); doble clic vuelve a `SHEET_DEFAULT` (452). Se guarda en el navegador (`suite_journal_sheet_w`); `clampSheet` de `journalView.js` hace la cuenta. Sin CSS nuevo. Visto en una página de prueba aparte a 1366×768, no dentro de la suite.
- **El seguimiento** (03/12, pedido del usuario: la información nueva era «difícil de entender, necesitamos algo más gráfico y atractivo»; vio los prototipos en un lienzo, https://claude.ai/artifact/U66rHhFBXgMsFrHRprkDXX, y pidió «me gustan todas, hazlas completas»). Lo calcula `server/journal_insights.py`; lo resuelto queda en `data/journal/insights` (outcomes, stops, signal_xray y lessons):
  - **Radiografía** (`JournalXray.jsx`, la primera pestaña de la ficha; `/api/journal/xray/{id}`): las medidas del trade en 7 señales (tendencia, volumen, order flow, lector VPA y SMC, liquidaciones, multitud y BTC), cada una a favor, neutral o en contra con su barra y sus medidas (puntaje: promedio de tanh(valor · peso); a favor sobre 0.15). Al decidir, al abrirse y al cerrarse, con lo que cambió. El veredicto separa la entrada (más a favor que en contra) del resultado: «Buena entrada, mala suerte». Una línea sobre la salida (lo capturado de lo mejor, o que llegó a +1R y perdió) y el recorrido. En una señal en contra, «Probar una lección con esto…». No es una regla probada contra el azar.
    - **Lo que faltaba (03/12, tras verla el usuario: «me da sólo algunas de las métricas»):** las liquidaciones de 30 días solo existían para las 7 monedas de App 1, y salían «sin dato» en las demás; desde ahora la tarea diaria de App 1 (`liq_auto.py`) baja también las de la suite con Coinalyze. Hyperliquid sin cuentas cerca a ningún lado salía «sin dato»: es 0, neutral. Medidas versión 6: las guardadas se vuelven a calcular. Lo que sigue sin dato es real: el delta de 4 horas de una moneda con huecos de grabación, una moneda sin almacén de trades (VANA) o sin Hyperliquid (MUBARAK), y los trades anteriores al 21/11 (Hyperliquid).
    - **Por qué quedó vacía (03/12, pedido del usuario):** en «Medidas», una medida vacía dice por qué cuando se sabe que no había, en lugar de «—»: «ningún FVG», «ningún order block», «ninguno» (equilibrio del Volumen de Respuesta), «no aplica: es BTC», y en el libro «nada en tu entrada» (lo retirado y lo negociado al llenarse: el libro cubría tu entrada y 30 s antes no había nada de tu lado, como en una orden a mercado que sigue al precio) y «nada entre tu entrada y tu stop». Lo calcula el servidor (`empty` de cada momento: `journal_measures.empty_reasons` y el `reasons` de `book_measures.compute`); la página lo lee con `momentEmpty`. Sin libro de esas horas, o un dato que no llegó, sigue «—».
  - **Informes › Seguimiento** (`JournalInsights.jsx`), con el periodo y la estrategia del informe: **Recorrido** (cada trade, lo mejor contra lo peor en R, y en palabras cuántas perdedoras nunca pasaron de +0.5 R, cuántas llegaron a +1 R y lo dejado sobre la mesa); **Stops** (las 12 h tras cada stop de 0.7 R o más: barrido si fue al objetivo, bien cortado si siguió en contra); **Liquidaciones** (más liquidado delante o detrás, y cómo salió); **Costo de entrar** (cada orden de la central contra el cierre de la vela de su señal, en R, rápidas contra las de más de 30 s); **Señales sin abrir** (cada señal de la central simulada con la salida de su ticket o de su versión: velas de 5 minutos, 2 días como mucho, el stop gana si toca los dos, con la comisión; por lo que se hizo con ella: enviada, cada freno o solo avisó); **Amontonado** (las posiciones en el tiempo, los racimos de 3 o más del mismo lado y lo de ahora con su lazo con BTC: correlación de 1 h de 0.6 o más); **Vivo vs backtest** (las señales simuladas de cada versión sobre 2,000 caminos de los trades de su backtesting global, si tiene 20 o más; el 3/12 ninguna versión en vivo tenía corridas); **Bloques** (cada bloque reciente o viejo en la vela de la señal, con su nombre del catálogo de la cocina); **Régimen** (cada estrategia por régimen de 4h, desde su lado; las etiquetas de `trade_regime` son causales y se calculan una vez por moneda); **Lecciones** («no entrar cuando X está en contra»: no operan; cada señal cerrada se juzga con su radiografía y se compara lo real con su sombra; con 30 o más se decide; adoptar, descartar o borrar).
  - **Cabina** (`LiveXray.jsx`): cada posición abierta con sus 7 señales al abrirse y en la última vela de 15m cerrada, aviso si 4 o más están en contra y más que al abrir, y el aviso de lo amontonado (3 o más del mismo lado ligadas a BTC); avisos de Windows en la pestaña 1. Solo mira.
  - **Semáforos:** en el detalle de la elegida, el régimen de 4h de ahora en su moneda y cómo le fue a la estrategia en él (`/api/journal/insights/regime-now`).
  - **Lo lento va en segundo plano:** la radiografía de cada señal (para las lecciones) y la de las posiciones abiertas piden sus medidas (de 10 a 20 s cada una): la ruta responde con lo que hay y una tarea las completa una detrás de otra; la página vuelve a preguntar. Las señales se simulan de a 12 por pedido y los stops de a 8.
  - **De paso:** la hora del WebSocket del bot venía en segundos (salía «hace 20769 d»); los trades de la central llevan su estrategia en el dashboard (antes, todos «CENTRAL · ESTRATEGIA»); precios y cantidad de la semiautomática sin decimales de más en «Estrategia». `candles.klines_range` pide velas entre dos horas.
  - **Visto en pantalla** el 03/12 en una copia aislada (servidor 13400 con copias de `data/journal`, `data/kitchen` y las estrategias, y un bot que solo reenvía los GET al bot real), con los datos reales del usuario, a 1366×768: la radiografía, las diez partes del seguimiento, la Cabina con sus 7 posiciones cortas (6 ligadas a BTC: el aviso salió) y el régimen en los Semáforos. Sin ver en Electron ni con los estilos oscuros.
- **Dashboard** (13/11, pedido del usuario: "lo que tiene la app 1 como dashboard ... con los estilos escogidos por el usuario"). Botón "Dashboard" junto a "Trades"; la vista elegida se guarda por pestaña, y los días y "Pedir cierres a Bybit" valen para las dos. Son los widgets del dashboard de App 1, importados sin copiarlos (`JournalDashboard.jsx`; las opciones nuevas de los widgets, en `Backtester/CLAUDE.md`, "DASHBOARD DE TRADING, COMPARTIDO CON LA SUITE"):
  - **Equity Curve:** el P&L neto acumulado, o el R acumulado. Es dinero real, con depósitos y retiros: no hay saldo inicial ni %. El pie dice P&L neto, R acumulado y cuántos trades no tienen R (sin SL);
  - **Profit/Loss por Trade:** en dólares, en % (lo que se movió el precio a favor) o en R. El tooltip suma moneda, origen y R;
  - **Win Rate** y **Profit Factor** (ganancia total sobre pérdida total desde el 02/12; antes, ganancia promedio sobre pérdida promedio, que queda como «Ratio» del medidor), como en App 1;
  - **Riesgo y Recompensa:** la mayor caída del P&L acumulado desde su pico y la mayor racha de ganadores seguidos, en dólares y en el R de esa misma caída o racha;
  - **Trades Detallados:** la tabla de App 1 con la moneda, el origen y el R. Ordena por número de trade y filtra por lado y resultado. Quitar un trade de la selección lo saca de los gráficos; uno que cierra después entra seleccionado. "Reason": TP o SL si la salida quedó cerca de ellos (a una décima de la distancia del SL inicial), liquidación si Bybit la marca, y si no "Manual": Bybit no dice qué orden cerró la posición;
  - **Monte Carlo** (23/11, pedido del usuario): la tarjeta de App 1 (`MonteCarloCard.jsx`) bajo "Riesgo y Recompensa", con los trades seleccionados, en dólares o en R (un trade sin SL no entra en R). Entre qué valores pudo quedar el resultado y la caída por el orden y la suerte, remuestreando o barajando. Avisa con menos de 30 trades. No dice si la ventaja es real. Detalle en `Backtester/CLAUDE.md`, "MONTE CARLO, FRECUENCIA DE LA SEÑAL Y FIGURAS DEL ENTRENADOR". Visto en una página de prueba, no dentro de la suite;
  - **Filtros:** moneda, origen y cuenta (si hay más de una). Se guardan por pestaña con los modos;
  - **Estilo:** los gráficos, los medidores, las tarjetas y la tabla toman los colores y la letra del estilo elegido, y cambian al instante si se elige otro. Con el Clásico se ve como el de App 1;
  - solo trades cerrados. El journal se lee cada 15 s, y los gráficos cambian solo si cambiaron los trades (`signature`);
  - **"Exportar a Excel"** (13/11, pedido del usuario): el botón de App 1 junto a los filtros, con sus imágenes de los gráficos y las hojas de datos del journal (`journalExcel.js`). Exporta los trades seleccionados, con los filtros puestos. Hojas:
    - "Trades": uno por fila, con moneda, lado, origen, cuenta, modo, cantidad cerrada, apalancamiento, entrada, salida, SL y TP iniciales y al cerrar, riesgo del SL inicial, P&L neto, % a favor, R, apertura y cierre en hora de Colombia, duración, cómo cerró y notas. Son números y fechas de Excel: se suman, se ordenan y se filtran. Lo que no hay queda vacío;
    - "Resumen": lo de los widgets (ganadoras, Win Rate, P&L, R acumulado y promedio, ganancia y pérdida promedio, el Profit Factor del medidor (ganancia total ÷ pérdida total desde el 02/12) y el «Ratio» (ganancia promedio ÷ pérdida promedio), mayor caída y mejor racha en dólares y en R), los filtros, los días y cuántos trades se exportaron de cuántos había;
    - "Por origen" y "Por moneda", de más trades a menos;
    - "Equity Curve", "PnL Histogram", "Gauges" y "Drawdown & Growth": las imágenes, como en App 1, con el estilo elegido.

    El archivo es `journal_<moneda o "todas">_<día de Colombia>.xlsx`. En la app de escritorio la descarga llega a Electron con su nombre y su tamaño (probado en una ventana aparte, cancelada antes de guardar): sin un destino fijado, Electron pregunta dónde guardarlo. Con el estilo Nítido el botón toma el acento del estilo; con el Clásico es el de App 1.

    Probado el 13/11 en la copia aislada con 36 trades de prueba del bot falso:
    - las 8 hojas; el resumen igual a los widgets (P&L +39.80, Win Rate 61.1%, Profit Factor 1.37, mayor caída $5.66 y 2.29 R, mejor racha $12.59 y 5.56 R);
    - con BTCUSDT filtrado y un trade quitado de la selección, el archivo `journal_BTCUSDT_…` llevó 4 de 5, y el resumen lo dijo;
    - las imágenes en Nítido, Oscuro y Clásico. La curva recién cambiada a R y las barras a % salieron así en la imagen (ver "Exportar a Excel" en `Backtester/CLAUDE.md`).
- **Paquetes de la página** (13/11): `chart.js`, `react-chartjs-2` y `react-gauge-chart`, los del dashboard de App 1, y `exceljs` y `html2canvas`, los de su Excel (con las versiones de App 1; ninguna otra versión cambió). `react-gauge-chart` usa `prop-types` y `lodash` sin declararlos: van en `web/package.json` (sin ellos, el armado los deja afuera y la página no arranca). La app de escritorio instala los paquetes cuando `web/package.json` es más nuevo que lo instalado (ver "Escritorio").
Probado el 13/11 (borrar y "Volver al journal") en la copia aislada, con un bot falso y la ventana a 1024 px:
- la barra cupo en el área del gráfico, en dos líneas, con "Volver al journal" al final;
- con una conclusión escrita, "Volver al journal" preguntó; con "no" siguió el análisis con la conclusión, y con "sí" abrió el journal con el BTC elegido y la vista en su detalle;
- "Borrar" pidió confirmación y la imagen salió del trade; quedó la línea `removed`, el PNG se borró y los dibujos del análisis siguieron.

Probado el 13/11 (análisis post-trade) en la copia aislada, con un bot falso y un long de BTC con su decisión (un VAL):
- antes, una línea horizontal normal de BTC en 70428.36;
- en el análisis la línea se fue, apareció el ① del VAL y quedó la caja; una línea de tendencia y una caja de texto ("Entré bien; salí antes del TP") fueron a la capa del trade, y los dibujos de BTC siguieron con su línea sola;
- la imagen guardada con su conclusión llevó la caja, el ①, la línea y el texto, sin la línea de BTC ni marcas de selección, y salió en el journal del trade como "Análisis post-trade" con la conclusión;
- "Terminar análisis" devolvió la línea de BTC; al volver a entrar, los dibujos del trade volvieron, también en 1H; "Quitar" y pasar a ETHUSDT terminaron el análisis;
- al final, el análisis seguía con sus dos dibujos, BTC con su línea y ETH sin nada.

Probado el 13/11 (regla, delta y OI recientes, lo elegido en la apertura) en la copia aislada, con el almacén real (solo lectura, sin grabar ni bajar días oficiales), un bot falso y el OI real de Bybit:
- **Lectura:** un long de BTC con decisión a las 10:05 UTC se leyó en ese minuto y con la entrada planeada (69176). Contextos, movimientos, zona y OI (+1.865% en 4 horas) iguales a una llamada directa a `observer.read_at` con el OI pedido aparte a Bybit.
- **Parcial:** un short de DOGE (trades desde el 12/11) salió con el aviso, sin contexto de 4 horas ni de 1 hora, y fuera del informe.
- **Medidas** del mismo BTC: OI 0.55%, 1.22% y 2.54% en 1, 4 y 24 horas, 3 bloques en alza, delta 0.05 en la última vela de 15m y 0.07 en 4 horas. Iguales al OI pedido aparte y al delta de las velas de `footprint_store` (0.048 y 0.071). Antes salían "—".
- **Informe:** 5 lecturas completas, 1 parcial y 1 trade sin lectura. "4 horas a favor" estaba solo en ETH (+1.86 R); sin ella, 2 de 4 con R +0.36, igual que a mano.
- **Imagen de apertura:** BTC a la vista y ETH, SOL y ADA fuera de la pantalla salieron con los dos niveles de su decisión numerados. DOGE, con la decisión guardada 3 s después de abrirse la posición, llevó el suyo; XRP, sin decisión, ninguno. La página vio la de DOGE cuando la decisión ya estaba: el navegador de pruebas corría en segundo plano y frenaba sus relojes. Los reintentos se probaron en `openDecision.test.mjs`.
- Una pestaña vieja de pruebas anteriores, también pestaña 1, repetía las imágenes con el código anterior. En la app de escritorio hay una sola pestaña 1.

Probado el 12/11 ("10 velas después") en la copia aislada con un bot falso:
- al cerrar un trade de BTC de 2 horas quedó programada en 15m, 150 minutos después del cierre y con su caja;
- una de SOL vencida hace 91 minutos se tomó al abrir la página. Terminó a las 19:07, 10 velas después del cierre, aunque ya eran las 20:35;
- salió de la lista de pendientes y el journal la mostró en el trade.

Probado el 12/11 (imagen de cierre) en la copia aislada con un bot falso:
- un trade de SOL de 3 horas, sin estar a la vista, se retrató en 15m. Salieron su caja con la entrada 81.35, el TP 85.42, el SL 78.91 y R/R, y el nivel elegido con su número;
- un short de BTC de 2 horas, a la vista, tuvo su caja en la imagen, y el gráfico quedó sin ella;
- un long de BTC de 3 días, con la vista en 15m, se retrató en 1h fuera de la pantalla.

Probado el 12/11 (imágenes fuera de la pantalla) en la copia aislada, con BTC a la vista:
- abrir y cerrar una posición falsa de ETH guardó sus imágenes de apertura y cierre en unos 10 s, con la línea, el SL y el TP en la de apertura. La vista siguió en BTC;
- con el módulo del bot a la vista, la apertura de BTC también se tomó fuera de la pantalla;
- dos aperturas a la vez (SOL y XRP) salieron una detrás de otra, cada una con su moneda.

Probado el 12/11 (segunda parte) en la copia aislada, con un bot falso y velas reales de Bybit:
- **Orden del panel con nota:** se guardó la decisión con la imagen (1646x1516 px), el marco 15m, la nota y la orden. Unida al trade abierto 10 s después, el detalle la mostró.
- **Medidas:** las 58, de la vela de 15m cerrada antes de decidir, en 10 s.
- **Informe:** respondió y avisó la muestra pequeña.
- **Ver en el gráfico:** cambió a SOLUSDT y llevó la vista a la apertura.
- **Imágenes automáticas:** al abrirse y cerrarse una posición de SOL a la vista se guardaron las de apertura y cierre.

Probado el 12/11 en la copia aislada con un bot falso que usa la clase real del journal:
- números revisados a mano: SOL 11.6 / 6 = 1.93 R; DOGE −4.9 / 4.5 = −1.09 R; total +12.40;
- la nota llegó al bot y apareció;
- "Pedir cierres" respondió.

## Módulo del bot

Desde el 29/11 va en tres pestañas: Cabina, Actividad y Configuración (ver "Bot, Journal y Semáforos (29/11)"). La pausa pide confirmación en la página y la palabra en el servidor; las órdenes se envían desde el panel de trading.

## Swing del servidor (paso 5)

Del plan del paso 5, el usuario decidió el 12/11:
- **A:** el servidor detecta el Swing. Hecho.
- **B:** el indicador del gráfico muestra lo que detecta el servidor. Hecho el 13/11.
- **C:** la vista Watchlist. Los gráficos que no se ven no se pausan: se redibujan cada 30 s. Solo si la app se vuelve lenta, un máximo de 10 gráficos en vivo elegidos por el usuario. Hecho el 13/11, sin el límite: ver "Watchlist".
- **D:** las alertas no se envían por ahora. Quedan para una central de alertas de confluencia, cuando varios indicadores cumplan sus parámetros.

El Swing de la Watchlist (App 2) sigue siendo el que manda alertas al bot, con origen `WATCHLIST`.

- **Reglas** (`server/swing_rules.py`): las de `detectSwings()` del indicador Swing de App 1, la que se ve en el gráfico, línea por línea:
  - swing alto: el máximo de la vela supera el de las `swingBars` velas de cada lado (un empate no cuenta). Swing bajo, lo mismo con el mínimo. El precio de la señal es ese máximo o mínimo;
  - z-score del volumen contra las `lookbackBars` velas anteriores, con la desviación de la población. El filtro actúa con `minZScore` mayor que 0;
  - zonas de precio (`priceZones`): las que tienen hora mandan. Con zonas activas, una señal fuera de todas no cuenta;
  - filtro VWAP: solo dentro de los rectángulos de los dibujos de la moneda, menos los que definen un VP Fixed, con las bandas `upper_N` y `lower_N`. Afuera la señal no cambia.

  En el servidor el filtro VWAP actúa cuando está encendido, aunque el indicador VWAP esté apagado en el gráfico. Usa `vwap_calculator` de App 1, cargado por su ruta (el backend de Order Flow tiene otro con el mismo nombre), con las velas del gráfico y los ajustes de `vwap`.

  Un cambio de la regla se hace en los dos archivos. `tests/swing_checks.py` corre el indicador de App 1 en node (`tests/swing_parity.mjs`) y compara 15 casos.
- **Detección** (`server/swing_watch.py`): 4 s después del cierre de cada vela del marco, pide a Bybit las últimas velas de cada moneda (REST, solo lectura), deja fuera la vela en curso y anota las señales confirmadas desde la revisión anterior. Una señal se confirma al cerrar la última de las `swingBars` velas de su derecha (`known_at`).
  - Cada consulta trae 120 velas de más. Un corte de Bybit o una pausa del PC se recuperan al volver, con su demora en `delay_ms`. Una pausa más larga queda en `missed` del estado.
  - Si falta una vela entre las del swing, la señal lleva `gap: true`.
  - Un solo proceso detecta por carpeta de datos (`data/swing/detector.lock`). El que toma el relevo lee lo anotado y no lo repite. `SUITE_SWING=0` apaga la detección; las rutas siguen.
  - El VWAP se calcula solo con su filtro encendido y rectángulos en las horas revisadas: sin ellos el resultado es el mismo.
- **Registro:** `data/swing/signals/AAAA-MM-DD.jsonl`, por día UTC de la confirmación. Cada línea tiene:
  - moneda, marco, tipo, dirección y precio;
  - hora de la vela, `known_at`, `detected_at` y `delay_ms`;
  - z-score, zona, rectángulo y hueco;
  - `swing_bars` y `rules_id`.

  Cada conjunto de reglas queda una vez en `data/swing/rules.jsonl` con su id. En 1m con 11 monedas son unas 6,000 señales y 1.3 MB por día. No se borra nada.
- **Configuración** (`data/swing/config.json`, con temporal y reemplazo): `enabled`, `interval`, `symbols`, `rules` (generales), `symbolRules` (por moneda, solo lo distinto), `vwap` (como el indicador VWAP de App 1) y `profileRectIds`.
  - La primera vez se toma del Swing de la Watchlist (`2.WatchlistConIndicadores/backend/config/swing_config.json`, solo lectura): monedas, marco y reglas, sin alertas, cooldown ni días. Sin ese archivo usa sus valores del 12/11: 1m, 11 monedas, `swingBars` 3 y 2 en diez de ellas.
  - Cada campo se valida. `swingBars` va de 1 a 20, `lookbackBars` de 2 a 200, `minZScore` de 0 a 5 y las bandas de 1 a 6. El modal de App 1 es más estrecho.
  - Un archivo dañado no se pisa: no detecta hasta que se guarde otra configuración, y entonces el dañado queda copiado en `config.danado-<fecha>.json`.
  - Los ajustes de una moneda que llegan con `symbolRules` se suman a los que ya tenía: lo que no se manda queda igual. Se guarda solo lo que difiere de las reglas generales, y una moneda sin diferencias queda sin ajustes propios.
  - El filtro VWAP acepta cero bandas, como el modal de App 1: entonces descarta lo que cae dentro de un rectángulo.
- **Rutas:**

| Ruta | Qué hace |
|---|---|
| `GET /api/swing/status` | Si detecta, marco, monedas, última vuelta, señales de hoy y, por moneda, última revisión, señales, error y pausa no recuperada. `sends: false` |
| `GET /api/swing/config` | Configuración, reglas de cada moneda (`effective`), valores de fábrica y límites |
| `POST /api/swing/config` | Cambia `enabled`, `interval`, `symbols`, `rules`, `symbolRules` (null quita los de una moneda) o `vwap`. Un valor inválido o un campo desconocido: 400 y nada cambia. No mueve dinero: sin palabra de confirmación |
| `GET /api/swing/signals/{symbol}?interval` | Señales de las velas cerradas que tiene el gráfico (los mismos días por marco), con las reglas del servidor, `known_at` y `gap`. `detected_live` dice si es el marco y la moneda que se detectan en vivo. Una vela cuenta como cerrada 4 s después de su cierre. Las velas se piden completas la primera vez (con la caché de 5 s de `/api/historical`) y después solo las últimas 200, unidas a las de antes; cada 6 horas, o si faltan velas entre unas y otras, completas otra vez. `days`: los del gráfico que pregunta (la Watchlist pide menos), hasta los de `/api/historical` |
| `GET /api/swing/log?symbol&limit&day` | Señales anotadas en vivo, las más nuevas primero. Sin `day`, las de los últimos dos días en memoria |
| `POST /api/swing/profile-rects/{symbol}` | `{"ids": [...]}`: rectángulos que definen un VP Fixed, que no cuentan para el filtro VWAP. Los manda la página cuando cambian |

- **Con la Watchlist:** con su configuración actual (sin filtro de volumen, VWAP ni zonas) salen los mismos swings, en las mismas velas. Cambia el precio: la Watchlist usa el cierre de la vela y el servidor el máximo o el mínimo, como App 1. Además, la Watchlist avisa solo el swing recién confirmado y aplica su cooldown de 5 minutos; el servidor anota todos.
- **Arreglado en App 1 (12/11):** una vela que es swing alto y bajo a la vez queda como swing alto. Su precio era el mínimo y ahora es el máximo, el de su flecha. Las zonas y el filtro VWAP revisaban ese swing alto con el precio de abajo.
- **El gráfico (parte B, 13/11, `web/src/swingServer.js`):**
  - **Señales:** el indicador Swing de cada marco dibuja las que calcula el servidor, en cualquier marco, con las reglas de la moneda y solo velas cerradas. En el marco y las monedas que el servidor vigila son las mismas que anota en vivo; en los demás, solo para ver. App 1 recibe las señales con `setExternalSignals()`.
  - **Cuándo pide:** al armarse el gráfico, al cerrar cada vela de su marco (4 s después, cuando el servidor ya la da por cerrada) y al cambiar las reglas, los dibujos o los VP Fixed. Si el servidor todavía no trae la vela recién cerrada, vuelve a pedir a los 3 s. Mientras no llega nada, el indicador no dibuja: no calcula por su cuenta, porque lo haría con la vela en curso.
  - **La flecha nueva** aparece de 5 a 10 s después del cierre, según tarde Bybit en ese momento.
  - **Modal:** el ⚙️ del Swing abre el de App 1. Arriba dice que las señales vienen del servidor y si este marco es el que se vigila en vivo. Las reglas se guardan en el servidor para la moneda, medio segundo después del último cambio, y todos los marcos vuelven a pedir sus señales. Cambiar solo las flechas no escribe en el servidor.
  - **Opciones de las flechas** (tamaño, z-score y zonas): son de cada pestaña y se guardan con sus ajustes (`swingVisual` en `suite_chart_<pestaña>`).
  - **VP Fixed:** la página manda al servidor los rectángulos que definen uno (`profile-rects`) cuando cambian.
  - **Imágenes del journal fuera de la pantalla:** llevan las mismas señales; si el servidor no responde, sin flechas.
  - **En desarrollo:** `window.__suiteSwing` tiene lo último que dio el servidor por marco.
- **Arreglado en App 1 (13/11):** un rectángulo cambiado de tamaño (por un borde o una esquina) se veía bien pero se guardaba con el tamaño anterior: al recargar, al pasar a otro marco o a la otra pestaña volvía al de antes. Ahora se guarda el nuevo. Como los rectángulos son las zonas del filtro VWAP, la página y el servidor veían rectángulos distintos.
- **Probado (parte B, 13/11):** en la copia aislada con velas reales de Bybit, BTC en 1m y 15m:
  - el indicador tuvo las mismas señales que el servidor, una por una (1,034 en 1m y 541 en 15m). En 15m el indicador de App 1, calculado en el navegador con las mismas velas cerradas, también dio 541;
  - el modal guardó `swingBars` 3 para BTC: en el servidor quedó solo lo distinto a las generales y las flechas se actualizaron solas (731);
  - con el filtro VWAP encendido y un rectángulo sobre las últimas 3 horas, las señales cambiaron igual en el gráfico y en el servidor (727, 4 descartadas). Al apagarlo, BTC quedó sin ajustes propios;
  - el tamaño de las flechas siguió después de recargar;
  - la flecha nueva llegó 9 s después del cierre. Antes del arreglo de las velas, más de 12 s.

  En una prueba, con la página recargada varias veces seguidas y el servidor reiniciado, Bybit rechazó algunos pedidos de velas por exceso ("Too many visits"). Por eso la primera carga del Swing usa la caché del gráfico. En una carga normal no hubo rechazos. No se probaron las imágenes del journal fuera de la pantalla con el Swing encendido.
- **Probado (parte A):** en la copia aislada, en 1m con las 11 monedas de la Watchlist y velas reales de Bybit (solo lectura). En 7 minutos anotó 19 señales, las mismas que da la regla con esas velas, entre 4.0 y 5.7 s después del cierre que las confirma. Reiniciada, no repitió nada. Con las monedas pedidas a la vez, cada vuelta tarda 1 s y anota a unos 4.7 s del cierre. El filtro VWAP se probó con velas simuladas: en la configuración de la Watchlist está apagado.

## Watchlist (paso 5, parte C)

> Desde el 29/11 la Watchlist abre en un mapa de calor, con la barra común y un panel con Mercado, Scanner y Detectores: ver "Watchlist y Semáforos como mapa (29/11)". Lo que sigue es la cuadrícula de gráficos, que sigue en la pestaña «Gráficos».

Pedido del plan del paso 5, con el cambio del usuario (12/11): los gráficos que no se ven no se pausan, se redibujan cada 30 s. Si la app se pusiera lenta, un máximo de 10 gráficos en vivo elegidos por él. Medido: no hace falta (ver "Medido").

- **Módulo** (`web/src/WatchlistView.jsx`): botón "Watchlist" en el encabezado del gráfico y en la barra del bot, o en otra pestaña con el menú "Pestañas". Se arma la primera vez que se abre y después queda armado aunque se mire otro módulo: sus gráficos siguen recibiendo velas y precios.
- **Cuadrícula:** todas las monedas de la suite (las agregadas aquí, en el gráfico principal o en otra pestaña aparecen al instante), cada una con el `MiniChart` de App 1 en vivo:
  - marco común (1m a 4h) y días comunes, menos que el gráfico principal: 1 en 1m, 3 en 5m, 5 en 15m, 14 en 1h y 60 en 4h por omisión. Así cada moneda es un solo pedido a Bybit (dos en 1m);
  - de 1 a 5 columnas;
  - orden manual: se arrastra el nombre de una moneda; hacia abajo queda después de la otra y hacia arriba, antes. Reordenar no vuelve a cargar ningún gráfico;
  - cada celda dice precio y cambio de 24 h (los precios del WebSocket que ya usa su gráfico, uno por segundo) y "Swing en vivo" si el servidor la vigila;
  - un clic en el nombre abre la moneda en el gráfico principal, en el marco de la cuadrícula y con todos los indicadores de ese gráfico. El gráfico de la celda se arrastra y se acerca, solo para mirar (desde el 13/11; antes no respondía al mouse). Ver "Pedidos tras probar la Watchlist".
- **Indicadores:** los mismos para todas las monedas, solo livianos: Swing (del servidor), Delta de volumen, CVD, FVG, S&R v2, Perfil de volumen y Volumen de Respuesta. Por omisión, el Swing. Los pesados (Order Flow, Elementos OF, VWAP, Interés abierto y patrones) quedan en el gráfico principal: con todas las monedas a la vez pedirían demasiado a Bybit.
- **Ritmo de dibujo** (`liveRedrawMs` de `MiniChart`, App 1): a la vista, a lo sumo un dibujo por precio cada 0.5 s; fuera de la vista (más abajo en la cuadrícula o con el módulo oculto), cada 30 s. Lo que se ve lo decide un `IntersectionObserver`. Al volver a verse se dibuja en el acto.
- **Carga escalonada:** un gráfico nuevo cada 0.4 s, en el orden de la cuadrícula. Cambiar el marco o los días los arma de nuevo.
- **Swing:** cada celda pide sus señales al servidor con los días de la cuadrícula (`/api/swing/signals?...&days=`), que comparte la caché de sus velas. Las pide al cerrar cada vela, de a 4 monedas a la vez; si cambian las reglas o los dibujos de una moneda en el gráfico principal, solo esa moneda vuelve a pedir (`notifySwingChanged`). Lo que no se ve muestra las flechas nuevas en su próximo dibujo.
- **Panel del Swing** (botón "Panel del Swing"; "Ocultar ›" en su encabezado lo cierra):
  - si detecta, y el botón para encenderla o apagarla;
  - el marco que vigila, con "Vigilar en <marco de la cuadrícula>" cuando difieren;
  - las monedas vigiladas, con una casilla por moneda (queda al menos una);
  - las últimas 40 señales anotadas, con la hora de Colombia; un clic abre la moneda en el gráfico.

  Se lee cada 30 s mientras se ve el módulo. No envía alertas.
- **Ajustes:** marco, días, columnas, orden, indicadores y panel se guardan por pestaña (`suite_watchlist_<pestaña>`).
- **Bybit:** el servidor deja pasar a lo sumo 10 pedidos por segundo (`candles.bybit_turn()`: velas, Swing, interés abierto, precio y monedas nuevas), y con "Too many visits" (retCode 10006) espera y vuelve a pedir. Bybit cuenta en una ventana de 1 s; al recargar varias veces seguidas la página había rechazado pedidos.
- **Medido (13/11, copia aislada, 21 monedas en 15m con 4 columnas, 12 a la vista):**
  - un dibujo de un gráfico de la cuadrícula cuesta 0.4 ms (mediana; 0.7 ms el 90%, 1.4 ms el más lento de 105). Uno del gráfico principal con Order Flow y Delta, 2.1 ms;
  - llegaron 101 precios y 14 velas por segundo para todas las monedas, a las 2 a. m. de Colombia. Sin el ritmo, cada celda se dibujaría unas 5 veces por segundo (hasta 10 en horas movidas): unos 44 ms de cada segundo (4%), y más en horas movidas;
  - con el ritmo: 12 a la vista × 2 dibujos × 0.4 ms y 9 fuera de la vista cada 30 s, unos 10 ms de cada segundo (1%), más el manejo de los mensajes;
  - memoria de la página: 28 MB solo con el gráfico principal y 34 MB con las 21 monedas armadas;
  - ningún rechazo de Bybit al armar las 21 ni al recargar.

  No se pudo ver la fluidez en vivo: el panel del navegador de las pruebas corría en segundo plano. El costo por dibujo y la memoria sí se midieron. Con estos números el límite de 10 gráficos no hace falta.
- **Probado** en la copia aislada con velas reales de Bybit:
  - las flechas de las celdas, a la vista y fuera de ella, iguales a las del servidor con los días de la cuadrícula (en 15m y en 1m);
  - el clic abrió ETH en el gráfico principal en 15m;
  - el orden al arrastrar (también al último lugar), 2 y 4 columnas (6 y 12 a la vista) y un indicador encendido y apagado en las 21 a la vez;
  - el panel: agregar y quitar LINK de las vigiladas, "Vigilar en 15m" y volver a 1m;
  - una regla cambiada para BTC hizo volver a pedir solo a BTC.

  En Electron no se probó.
- **En desarrollo:** `window.__suiteWatchlist` tiene los gráficos, lo que se ve y el Swing de cada moneda.

## Pedidos tras probar la Watchlist (13/11)

El usuario pidió seis cosas al probar la Watchlist.

1. **Mover y acercar los gráficos de la Watchlist,** con la compresión de velas de App 1:
   - se arrastran para ver otras velas y la rueda acerca o aleja. Ctrl + rueda cambia la escala de precios y un doble clic en el eje la devuelve. →| vuelve a la última vela; los demás botones del gráfico no se muestran;
   - la cuadrícula se desplaza con su barra o con la rueda sobre los nombres;
   - son solo para mirar (`viewOnly` de `MiniChart`, en App 1): los dibujos se ven pero no se eligen, mueven ni borran, y no hay divisores de altura ni menú de niveles. Sin eso, arrastrar sobre un dibujo lo movía y lo guardaba sin que el gráfico principal se enterara, y un divisor cambiaba la altura de los paneles de la moneda, que es la del gráfico principal;
   - un dibujo que cambia en el gráfico principal o en otra pestaña llega al instante a la celda de su moneda (`onAnyDrawings` de `tabs.js`).
2. **"+ Moneda" en la Watchlist:** como el "+" del gráfico, con la moneda comprobada en Bybit por el servidor. Una moneda agregada en cualquier lado aparece al instante en la Watchlist, en el gráfico y en las otras pestañas (`symbolsChanged` de `tabs.js`, `BroadcastChannel('suite-symbols')`).
3. **Pestañas:** menú "Pestañas" en el gráfico, la Watchlist y el bot (`TabsMenu.jsx`):
   - una fila por pestaña, de la 1 a la 5, con Gráfico, Watchlist, Journal y Bot. En la pestaña actual cambia el módulo. En otra la abre con ese módulo (`/?pestana=n&modulo=...`; en Electron, otra ventana), o la trae al frente si ya está abierta;
   - la pestaña nueva toma el módulo de la dirección, lo guarda y lo quita de ella: al recargar queda en el último módulo que se usó;
   - desde otra pestaña, la 1 no se vuelve a abrir: es la ventana principal, y solo ella toma las imágenes del journal y da los avisos de Windows;
   - cada una tiene su moneda, sus marcos y su Watchlist (`suite_chart_<n>`, `suite_watchlist_<n>`, `suite_module_<n>`). Sus indicadores encendidos son los de la 1 hasta que se cambie uno en ella (ver "Indicadores de las pestañas", abajo). Los ajustes de los indicadores llevan su prefijo: la 2 el de App 1 (`app1_g2:`) y de la 3 a la 5 `suite_p<n>:`. Mientras no se cambien, leen los de la 1;
   - el encabezado dice "Pestaña n", y la Watchlist y el bot "· pestaña n". El título de la ventana empieza con "Pestaña n" (barra de tareas);
   - varias pestañas con el gráfico dan hasta 5 monedas con su gráfico completo a la vez. Cada una pide sus velas a Bybit, como el gráfico principal;
   - **en Electron cada pestaña es una ventana con su propio hilo:** abierta por la página con `window.open`, compartía el hilo de la que la abrió (medido: 1.5 s ocupados en la 2 detuvieron 1505 ms la principal). Ahora `desktop/main.cjs` la crea él (`openTabWindow`), una por número: con lo mismo, la principal se detuvo 21 ms. En el navegador (`INICIAR.bat`) siguen compartiendo el hilo.
4. **Una moneda abierta desde la Watchlist** llega al gráfico principal en el marco de la cuadrícula, con todos los indicadores del gráfico, también los pesados (Order Flow, Elementos OF, VWAP, etc.): ya no dependen del marco (punto 5).
5. **Indicadores:**
   - un solo conjunto para los cinco marcos: encender uno lo enciende en todos. `vpConfig` y el modo del interés abierto siguen por marco;
   - la lista dice para quién valen y elige "Los mismos en todas las monedas" o "Propios de cada moneda". Con los propios, el primer cambio en una moneda le copia los comunes con ese cambio, y una moneda sin los suyos usa los comunes. Volver a "Los mismos" no borra los de cada moneda;
   - se guardan en `suite_chart_<pestaña>` (`indicators`, `indicatorMode` y `coinIndicators`). Lo guardado antes, por marco, pasa al conjunto común con los del marco que estaba a la vista;
   - las imágenes del journal fuera de la pantalla usan los de su moneda.
6. **Panel del Swing:** "Ocultar ›" en su encabezado y el botón "Panel del Swing" en la barra. Oculto, la cuadrícula toma su ancho: en 1366 px pasa de 1024 a 1339. Se guarda por pestaña.

**Probado** el 13/11 en la copia aislada con velas reales de Bybit:
- zoom con la rueda y arrastre en las celdas, sin abrir el gráfico principal; de los botones solo quedó →|;
- un rectángulo dibujado en el gráfico principal de SOL llegó a su celda y a los cinco marcos. Arrastrar sobre él en la celda movió las velas: el rectángulo quedó igual y no se guardó nada. Un clic no abrió el menú de niveles;
- LTCUSDT agregada desde la Watchlist apareció en la cuadrícula con su precio y en la lista del gráfico (después se quitó);
- CVD encendido en 15m quedó en los cinco marcos. Con "Propios de cada moneda", FVG solo para ETH: BTC siguió con los comunes y ETH lo conservó al volver;
- lo guardado por marco (1h a la vista, con CVD y VWAP) pasó a los cinco marcos;
- el menú pidió las pestañas 2 a 5 con su módulo (`window.open` simulado). Abiertas con su dirección: la 3 con el gráfico, "Pestaña 3" y sus propios ajustes (`suite_p3:`); la 2 con la Watchlist; la 4 con el journal;
- SOL abierta desde la Watchlist llegó en 15m con Delta de volumen y Order Flow.

**En Electron** (13/11, con la app del usuario cerrada): la app del worktree con un perfil propio (así su candado de una sola instancia no toca el de la app real), el servidor de prueba y el bot falso, con las ventanas fuera de la pantalla y manejadas por CDP:
- el menú abrió la pestaña 2 como ventana propia, y pedirla otra vez con la Watchlist reutilizó la misma ventana; la 3 abrió en el journal;
- cinco monedas a la vez (BTC, ETH, SOL, XRP y DOGE), cada una en su ventana con 8 indicadores (Order Flow, Delta, perfil, interés abierto, VWAP, S&R v2, FVG y Swing): las cinco se dibujaban en vivo y los temporizadores de la principal se retrasaron a lo sumo 22 ms;
- memoria: 15 a 22 MB de JavaScript por ventana y 1.1 GB de la app entera (cada ventana de gráfico, unos 140-150 MB);
- "Nueva ventana" del menú abrió la 2, la 3, la 2 de nuevo tras cerrarla, la 4 y la 5, y con todas abiertas ninguna más.

**Indicadores de las pestañas** (13/11, al probarlo el usuario): una moneda abierta desde la Watchlist salía con indicadores livianos. El registro del servidor de esa sesión mostró que el gráfico de la ventana principal sí cargaba los suyos (VWAP, Elementos OF, Order Flow y Liquidaciones). ETH, en cambio, se abrió en una pestaña de la 2 a la 5 con solo Order Flow y Liquidaciones: cada pestaña tenía los suyos, y una nueva empezaba con los de fábrica.
- Ahora las pestañas 2 a 5 usan los de la pestaña 1 (`mainIndicators()` lee `suite_chart_1`) y los siguen al instante: el evento `storage` llega cuando la 1 guarda. La lista lo dice: "Los de la pestaña 1, al día".
- El primer cambio en una pestaña (un indicador o el modo por moneda) le da los suyos, a partir de los de la 1. Se guarda `indicatorsCustom: true` en `suite_chart_<n>`. Su lista dice "Propios de esta pestaña" y trae "Usar los de la pestaña 1".
- Lo guardado antes en una pestaña no tiene esa marca y pasa a seguir a la 1.

**VWAP que no se detenía** (hallado en el mismo registro): al cambiar de moneda, el VWAP de la anterior seguía pidiendo sus datos cada 30 s, en los cinco marcos, hasta cerrar la página; XRP se pidió 117 veces. `IndicatorManager.destroy()` de App 1 no detenía su temporizador, y un pedido en camino lo volvía a arrancar al llegar. Arreglado en App 1 con `dispose()` del VWAP. Medido en la copia: tras pasar de BTC a ETH, ningún pedido del VWAP de BTC en 40 s.

**El Bot y los Semáforos abren el gráfico en otra pestaña** (03/12, pedido del usuario): «Gráfico» de cada posición de la Cabina, y en los Semáforos «Abrir en el gráfico» del menú de una fila y del detalle del mapa, las señales de hoy y la tabla de Señales. Antes cambiaban esta pestaña al gráfico. Ahora van como las monedas del scanner (`openCoinTab` de `tabs.js`, `scannerTabNumber` con `role`): cada módulo reusa su pestaña (`origen=bot` u `origen=semaforos`; el título dice «Pestaña N · Bot» o «· Semáforos») o toma la primera libre de la 2 a la 5, sin tocar un gráfico abierto a mano. Con las cuatro ocupadas se abre en esta, como antes, con un aviso. «Ver su gráfico ↗» de una estrategia ya iba en otra pestaña y no cambia. `tabchoice.test.mjs` suma 1 (7). La página se arma; sin ver en pantalla ni en Electron (el panel de pruebas no abre ventanas).

## Nube contra el archivo oficial (13/11)

Pedido del usuario: comparar un día completo de la nube con el archivo oficial de Bybit. El 13/11 (UTC) fue el primer día entero grabado en la nube, con 8 huecos:
- tres reconexiones de 6 s;
- cuatro reinicios por falta de memoria, de unos 5.4 minutos cada uno, antes del arreglo de `append_tape`;
- el despliegue de ese arreglo, de 58 s.

- **Herramienta:** `PanelOrderFlow/comparar_nube.py` (ver `PanelOrderFlow/LEEME.md`).
  - Compara trade por trade (milisegundo, precio, cantidad, lado y marca RPI), minuto a minuto y cada celda del footprint.
  - Lo hace en lo que cada fuente dice haber cubierto: la nube sola (`live/cloud/tape`) y la unión nube + PC (`live/tape`), que es la que leen la suite y App 1.
  - Solo lee OrderFlowData. El oficial lo baja aparte, si el almacén no tiene ese día.
- **Resultado** (13/11):

| Moneda | Trades del oficial | Nube: trades con pareja exacta | Nube: minutos enteros y celdas iguales | Nube: sin cubrir | Nube + PC: sin cubrir | Nube + PC: minutos enteros con menos volumen |
|---|---|---|---|---|---|---|
| BTC | 3,026,971 | 99.993% | 1,410 de 1,410 · 745,385 de 745,385 | 23 min, 0.54% del volumen | 2 min, 0.03% | 3 |
| ETH | 1,780,081 | 99.989% | 1,410 de 1,410 · 425,323 de 425,323 | 22 min, 0.98% | 1.9 min, 0.04% | 3 |
| SOL | 610,083 | 99.990% | 1,410 de 1,410 · 31,380 de 31,380 | 22 min, 1.06% | 1.8 min, 0.05% | 2 |
| XRP | 632,238 | 99.993% | 1,415 de 1,415 · 39,768 de 39,768 | 17 min, 0.41% | 1 min, 0.08% | 2 |

  - La nube nunca tiene un trade de más. En los trades con pareja, la marca RPI es la misma.
  - Fuera de los minutos que tocan un hueco, todo es idéntico al oficial: volumen, compra, venta, máximo, mínimo y cada celda.
  - El PC llenó casi todo lo que la nube perdió en sus reinicios: lo sin cubrir bajó de unos 22 minutos a unos 2.
- **Hallazgo: lo perdido pasa un poco el hueco anotado.** Todos los trades sin pareja están a menos de 10 s del borde de un hueco:
  - en la nube, de 0.5 a 1.2 s en la mediana y 9.1 s como mucho;
  - en el PC, unos 2 s en la mediana y 6.7 s como mucho.

  El grabador anota el hueco desde el último mensaje recibido hasta el primer trade al volver, pero pierde además algo antes y después.
  - Por eso la unión nube + PC tiene 2 o 3 minutos "enteros" por moneda con menos volumen. Caen justo cuando la nube volvía de un reinicio (15:18, 17:51, 18:34 y 19:58 UTC): ahí manda la nube desde su primer trade, y el PC, que sí tenía esos segundos, no se usa.
  - El peor es SOL a las 17:51, con 40% menos. En BTC, el de las 15:18 tiene 2.8% menos.
  - Una vela que toca un hueco ya lleva "parcial". Estas no lo tocan, así que salen como completas.
  - **Arreglo posible, no hecho:** ensanchar cada hueco 10 s a cada lado al unir (`sync_nube.py`). El PC llenaría esos segundos, y donde ninguna fuente los tiene la vela saldría "parcial".
  - **Decisión del usuario (13/11):** dejarlo así y volver a comparar en unos días. El collector ya no se reinicia por memoria desde el despliegue del 13/11, así que desde el 14/11 deberían quedar solo las reconexiones de unos 6 s. Si los minutos "enteros" con menos volumen no vuelven a aparecer, no hace falta el arreglo.
- **Probado** solo leyendo. El oficial se bajó a una carpeta aparte: Bybit lo publica pasada la 01:00 UTC del día siguiente y lo entrega a unos 290 KB/s (BTC, 111 MB, en 6.5 minutos).

## Libro completo (13/11)

Pedido del usuario el 13/11, tras los informes del price ladder (`reports/Price ladder en nuestro trading.md` y `reports/Patrones del price ladder y cancelaciones.md`, en el worktree `price-ladder-orderflow`): grabar el libro completo, medir con semanas de datos qué hace la liquidez cuando el precio llega a sus zonas, y llevar medidas del libro al journal. Bybit publica el libro completo de sus perpetuos desde el 11/08/2026. Su historia no se recupera: los archivos gratis de Bybit traen 200 niveles, que en BTC alcanzan ±0.05%.

- **Grabación** (`server/book_recorder.py`):
  - WebSocket público `orderbook.full.{SIMBOLO}` (solo cambios, cada 200 ms), una conexión cada 7 monedas;
  - la foto REST `/v5/market/full_orderbook` al conectar, unida a los cambios guardados mientras llega. Se pide 3 s después de suscribirse y con algún cambio ya guardado: sale de 1.5 a 3 s atrasada, y pedida antes podía ser anterior a los cambios. El 13/11, al abrir la suite, BTC tardó así 2.5 minutos en quedar lista; con la espera, las 20 monedas quedaron listas al primer intento, en 4 a 21 s. Un rechazo queda en el registro (`[BOOK]`) y en `/api/book/status` (`last_sync_note`, `sync_attempts`, `last_sync_seconds`);
  - los cambios se aplican con `u` de a 1; si `u` salta, otra foto, y ese minuto queda incompleto (`gap`). También hay otra foto si el precio se aleja 10% de la última, y una al día por moneda, escalonadas;
  - en memoria, solo los niveles a ±20% del precio;
  - el tick de cada moneda sale de `instruments-info` (un pedido); sin respuesta se deduce de la foto;
  - las monedas son las de la suite, y una nueva empieza a grabarse al agregarla;
  - un solo proceso por carpeta (`live/book/recorder.lock`). `SUITE_BOOK=0` lo apaga; sin esa variable vale `SUITE_RECORD`, que las pruebas ponen en 0. Solo lee: a Bybit no se le envía nada más que las suscripciones y las fotos;
  - una moneda que Bybit no da como "Trading" en `instruments-info` (TONUSDT, cerrada) no se graba ni se reintenta: su foto llega vacía. `/api/book/status` la muestra con `closed`.
- **Hora de Bybit:** cada segundo y cada minuto se toman con la hora de los mensajes (`ts`), no con la del PC (el 13/11 iba unos 2 s atrasada). Las monedas sin cambios se toman con un reloj de respaldo: la hora del PC más la diferencia medida, con 1.5 s de atraso.
- **Archivos** (`server/book_store.py`), en `OrderFlowData/live/book/{SIMBOLO}/{AAAA}/`, uno por moneda, día UTC y tipo:
  - `{SIMBOLO}_{día}.bks`: cada segundo, lo que había en cubos finos, de ~0.01% del precio (BTC 5 USD, ETH 0.2, SOL y XRP un tick), hasta ±0.8%, con la mejor compra y venta;
  - `{SIMBOLO}_{día}.bkm`: cada minuto, la profundidad ponderada por tiempo y la mínima del minuto, en cubos gruesos de ~0.03% (BTC 20 USD, como el step del footprint de 15m), hasta ±5%;
  - cantidades en la moneda, no en USD;
  - bloques de un minuto con zlib. Las filas de cada segundo van con XOR contra la anterior: sin pérdida, y lo que no cambia casi no ocupa. Un bloque cortado al final se ignora al leer;
  - **el ancla del minuto (corregido el 27/11):** cada lado se guardaba desde el precio al abrir el minuto hacia afuera. Si el precio subía dentro del minuto, las compras que lo seguían no se grababan hasta el minuto siguiente (y las ventas, si bajaba). En BTC faltaba un lado junto al precio en el 85-91% de los segundos, y lo mismo en el libro de minutos. Lo grabado así no se recupera. Desde el 27/11 cada lado guarda también `m` = `n` cubos pasando ese precio, al final del bloque (encabezado `"v": 2` con `"m"`): un lector de antes lee lo mismo que antes, y el de ahora lee los bloques viejos con `m` = 0. Los lectores usan `book_store.side_len` y `side_k`; un lector nuevo del libro no debe calcular `kmid ± i` por su cuenta.
- **Peso medido** (13/11, 12 minutos de las 20 monedas de fábrica, a las 14 h de Colombia): las 20 monedas, unos 200 MB por día y 6 GB por mes. Las que más ocupan: BTC unos 20 MB por día, ETH 19, XRP 18.5, ARB 13, SOL 12 y DOGE 10. Las que menos, de 3 a 7 MB. En horas movidas ocupará más.
- **Rutas:** `GET /api/book/status` (por moneda: lista, `u`, cubos, mensajes, huecos y resincronizaciones; bytes de hoy) y `GET /api/book/depth/{símbolo}?band=0.005` (lo que hay ahora en cubos finos, para un ladder). `/api/suite/status` trae `book`.
- **Nube** (13/11, pedido del usuario: la grabación corre solo con la suite abierta, y no la puede tener abierta todas esas semanas):
  - el collector de Northflank graba el libro completo todo el día, con copias exactas de `book_recorder.py` y `book_store.py`. Ver `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md`, "Libro completo de Bybit";
  - `server/book_cloud.py`, 90 s después de arrancar y luego cada 10 minutos, lista `/api/book/days` de la nube. De cada moneda de la suite y cada día baja solo los minutos que el PC no tiene completos, a `OrderFlowData/live/book_cloud`;
  - cada pedido trae 60 minutos, primero los segundos y después los minutos, hasta 40 MB por vuelta. Lo que no alcanza queda para la siguiente, que sigue a los 5 s. Medido tras desplegar (13/11): unos 620 KB/s, BTC (4.3 MB) en 6.7 s. Con eso, un día completo de las 20 monedas tarda unos 6 minutos; antes del arreglo de memoria del collector, la nube daba de 15 a 40 KB/s;
  - nunca toca lo grabado en el PC. Los lectores (`book_store.sources`) juntan las dos carpetas: de cada minuto, el bloque con más cobertura. Las medidas del journal y `book_study.py` leen las dos;
  - la nube guarda 7 días (`BOOK_KEEP_DAYS`), unos 1.4 GB de su volumen de 6 GB: con el PC apagado más tiempo, lo más viejo se pierde;
  - `SUITE_CLOUD_URL` cambia la dirección (la de `sync_nube.py` por omisión). `SUITE_BOOK_CLOUD=0` lo apaga; sin esa variable sigue a `SUITE_BOOK` y luego a `SUITE_RECORD`;
  - `GET /api/book/cloud`: última vuelta, minutos y bytes bajados, lo pendiente y el último error. `/api/suite/status` trae `book_cloud`.
  - **desplegado el 13/11** (build `composed-eggnog-3952`). Desde el PC, a una carpeta temporal, bajó 5 minutos completos de BTC de la nube real en 1 s, y la segunda vuelta nada;
  - **en la suite del usuario** (13/11): había estado cerrada de las 15:15 a las 18:39 de Colombia. Al abrirla, la primera vuelta bajó 3,540 minutos de las 20 monedas (15:43 a 18:40), 29.5 MB en 82 s. En BTC, ETH, SOL, XRP y PAXG los 177 minutos quedaron completos, sin repetidos ni huecos: hasta las 18:39 salen de la nube y desde las 18:40, del PC.
- **Journal** (`server/book_measures.py`): las medidas del libro de cada trade real van con las 58 de App 1, en el grupo "Libro". Se ven en el detalle y entran al informe de ganadoras contra perdedoras:
  - liquidez a ±0.5% en los 5 minutos antes de decidir, y su percentil contra las 24 horas anteriores;
  - desequilibrio a ±0.5% a favor del trade;
  - liquidez en espera en tu entrada (±0.05%), contra lo típico a esa distancia, y su persistencia en 15 minutos (mínimo ÷ promedio);
  - cambio en 10 minutos de la liquidez entre tu entrada y tu stop;
  - al llenarse: lo retirado de tu entrada en los 30 s anteriores, y lo negociado ahí en ese minuto (footprints de 1 minuto, `live=True`) ÷ lo que había.
  
  Un trade anterior a la grabación queda con "—" en estas medidas.
- **Medición de semanas** (`server/book_study.py`): lo que la medición del 13/11 hizo con 15 minutos, para semanas de libro grabado:
  - tus zonas: POC, VAH y VAL del perfil del día anterior (almacén de trades), FVG de 15m y 1h, y los niveles elegidos en el journal. Un FVG vale hasta el final del minuto en que el precio lo cruza entero, y no cuenta otra visita después de la primera que lo atraviesa (`once`, también en sus zonas al azar). Hasta el 26/11 terminaba al empezar la vela que lo llenaba: quedaban fuera justo las llegadas que lo cruzan, y su aguante salía inflado;
  - zonas al azar: por cada una, tres del mismo ancho corridas entre 0.3% y 1.5%, en las mismas horas;
  - una visita empieza cuando el precio estuvo a 1/4 de ATR de 15m o más y llega a la zona. Aguanta si vuelve a alejarse 1/2 ATR antes de pasarla por 1/4 ATR; si no, la cruza. El ATR sale de los minutos del almacén de trades, así no depende de cuánto libro hay grabado;
  - en cada visita mide lo que había al acercarse y al llegar, lo negociado ahí contra ese lado (trades exactos) y si el precio la pasó (una limit ahí se habría llenado);
  - da el aguante de tus zonas y del azar, la diferencia con su IC 95%, el "llena y aguanta" y las cargadas contra el resto. Con menos de 30 visitas resueltas avisa muestra pequeña;
  - **la diferencia, tipo por tipo (27/11):** cada tipo de zona contra su propio azar, con el peso de sus visitas. Juntas mezclaban tipos en distinta proporción (el azar de un FVG queda lejos del precio y lo visitan menos, así que el azar junto tenía más perfil, que aguanta menos): en 13 días de 23 monedas daban +2.8 puntos juntas y −0.2 tipo por tipo. El margen trata las visitas como independientes; el real es más ancho.
  
  Uso: `C:\Python314\python.exe -B server\book_study.py BTCUSDT,ETHUSDT 2026-11-14 2026-12-14 [salida.json]`.
- **Antigüedad, velocidad y patrones** (13/11, pedido del usuario: saber si en sus zonas hay órdenes que se sostienen hasta que el precio vuelve, o una "carnada"). Cada visita suma:
  - **antigüedad:** minutos seguidos hacia atrás, hasta 4 horas, con al menos la mitad del promedio de la zona en el minuto antes de acercarse el precio (libro de minutos). También lo que hubo toda la hora anterior (el menor promedio) y su parte de esa referencia. Usa el promedio de cada minuto y no la suma de los mínimos de cada precio: cada precio baja en un segundo distinto, y la suma daba el 44% del promedio (mediana) aunque nada se retirara. Un minuto que falta corta la cuenta;
  - **velocidad de llegada:** segundos en recorrer el último 1/4 de ATR hasta la zona;
  - **patrón**, con la misma regla para tus zonas y el azar:
    - barrido: la perfora y vuelve;
    - absorción: aguanta, la liquidez se queda y se negocia al menos todo lo que se veía;
    - defensa: aguanta con al menos la mitad de la liquidez;
    - retiro y rebote: se retira la mitad o más y aun así aguanta;
    - retiro y cruce: se retira y el precio pasa, lo esperable de un muro falso;
    - consumida: la liquidez se queda, se negocia y el precio pasa.

  El informe da la parte de cada patrón (también en el 20% más cargado), el aguante con liquidez de 15 minutos o más contra la de menos de 5, y con llegada rápida (30 s o menos) contra lenta (más de 5 minutos). Cada visita guarda además los bordes de su zona (`lo`, `hi`).
- **Primera lectura** (13 y 14/11 UTC, unas 5 horas de libro, 8 monedas; muestras chicas, nada concluyente):
  - tus zonas aguantaron el 65.5% (55 resueltas) contra 57.4% del azar (289), +8.0 puntos con IC 95% de −5.8 a 21.8;
  - la liquidez es joven: antigüedad mediana de 8.5 minutos en tus zonas y 7 en el azar, y solo un 9-11% estuvo toda la hora anterior;
  - en tus zonas, con liquidez de 15 minutos o más aguantaron 8 de 12 contra 5 de 14 con liquidez reciente; en el azar casi igual (46.7% contra 48.8%);
  - en el 20% más cargado de tus zonas, 9 de cada 10 visitas fueron defensa, contra el 59% en el azar;
  - una llegada rápida aguantó más que una lenta en los dos grupos (76% y 62% contra 25% y 27%).
- **Con 14 días (27/11), la primera lectura no se sostiene:** los +8 puntos venían casi todos del sesgo de los FVG. Sin él, en 23 monedas, el perfil del día anterior aguanta 46.8% contra 47.2% del azar, el FVG de 15m 60.2% contra 59.9% y el de 1h 67.9% contra 65.1% (margen de −0.7 a +6.2). Tampoco aguanta más donde hay más liquidez esperando. El estudio completo está en `OrderFlowData/research/libro/2026-11-27/`.
- **Pruebas:** `tests/book_checks.py` (80 desde el 27/11: suma el ancla del minuto, los bloques de antes, el desempate entre PC y nube y el FVG que termina al llenarse) y `tests/book_cloud_checks.py` (16), sin conexión:
  - cubos y mejor precio exactos tras miles de cambios al azar;
  - una moneda cerrada en Bybit queda fuera;
  - la nube (el `main.py` del collector, corrido en el mismo proceso) lista sus días y entrega solo los minutos pedidos. La suite baja solo lo que le falta, no repite al volver a pasar y respeta el tope por vuelta;
  - PC y nube juntos dan un bloque por minuto, el de más cobertura, y las copias de la nube son iguales a las de la suite;
  - salto de `u` y foto que empalma o no;
  - cada segundo y cada minuto (ponderado y mínimo) iguales a recalcularlos desde cero;
  - escritura y lectura con un bloque cortado;
  - las medidas del journal con libros armados a mano;
  - las visitas del estudio con un camino del precio armado a mano.
- **Probado en vivo** (13/11, 12 minutos), en una carpeta temporal, con las 20 monedas de fábrica y Bybit real (solo lectura):
  - las 20 quedaron listas, sin huecos ni reconexiones, con 11 minutos completos cada una; tres conexiones y ningún error de escritura;
  - al final, el libro de BTC y el de ETH coincidieron con una foto nueva de Bybit más sus cambios siguientes, en el mismo `u`: 16,413 y 7,943 niveles a ±5%, sin una diferencia;
  - CPU: 4% de un núcleo para las 20;
  - `book_study.py` recorrió esos minutos en 0.3 s, con las zonas del almacén y los trades reales. Dio una sola visita: hacen falta semanas.

  No se probó dentro de la suite ni en Electron, ni con una caída de la conexión real (sí con las pruebas sin conexión).
- **Falta:**
  - el ladder junto al panel de trading;
  - las monedas que se quitan de la suite siguen grabándose hasta reiniciar.

## Mapa de liquidez (13/11)

Pedido del usuario: construir el mapa como una opción del gráfico principal que abra una pestaña aparte, para mantener la visualización original y sus datos sin mezclarlos con el mapa.

- **Cómo se abre:**
  - el botón **"Mapa"** del encabezado del gráfico principal lo abre en otra pestaña (en Electron, otra ventana), con la moneda y el marco a la vista. El gráfico principal no cambia;
  - también desde el menú "Pestañas", que suma "Mapa" en cada pestaña;
  - para elegir la pestaña, cada una anota cada 4 s que está abierta y con qué módulo (`suite_tab_alive_<n>` en `localStorage`; 90 s sin anotar cuenta como cerrada). El botón usa la pestaña que ya muestra el mapa, o la primera libre de la 2 a la 5 (`openMapTab` de `tabs.js`). Con las cuatro abiertas, lo avisa junto al botón;
  - la dirección lleva la moneda y el marco (`?pestana=n&modulo=mapa&moneda=…&marco=…`, `URL_SYMBOL` y `URL_TIMEFRAME` de `tabs.js`).
- **La pestaña** (`web/src/LiquidityMapView.jsx`):
  - un solo gráfico de App 1 en vivo (`MiniChart`), con solo el indicador "Mapa de liquidez": ningún otro;
  - los dibujos de la moneda se ven, para mirar la liquidez en tus zonas, pero no se mueven ni se borran (`viewOnly`). Llegan al instante si cambian en otra pestaña. Las posiciones del bot se ven, sin acciones;
  - "Solo la sostenida", con 5 minutos a 4 horas, o "Toda la liquidez";
  - "Seguir al gráfico principal": cambia de moneda y de marco con la pestaña 1 (lee `suite_chart_1`). Elegir aquí otra moneda u otro marco lo apaga;
  - lo elegido se guarda por pestaña (`suite_mapa_<n>`).
- **El indicador** (App 1, `components/indicators/LiquidityMapIndicator.js`, con `components/liquidityMap.js`):
  - se dibuja detrás de las velas: `MiniChart` suma `renderBackground` (13/11), que solo usa este indicador;
  - es una imagen con una columna por vela y una fila por precio, estirada sin suavizar sobre el área del precio;
  - el contraste sale de lo que está a la vista: lo de abajo del percentil 30 queda transparente, y lo más cargado va en naranja. Con Oscuro, la rampa va de violeta a amarillo;
  - pide al servidor lo que está a la vista, con filas para el doble del rango de precios. Lo que falta lo pide al desplazarse, y las dos últimas velas cada 30 s;
  - el gráfico principal no lo enciende: su nombre no está en sus listas de indicadores.
- **Servidor** (`server/book_heatmap.py`): `GET /api/book/heatmap/{símbolo}?interval&from_ms&to_ms&mode=toda|sostenida&minutes&low&high&step`. Sale del libro de minutos, lo grabado en el PC y lo bajado de la nube, en cubos de ~0.03% del precio (BTC 20 USD).
  - **Toda:** el promedio de la vela.
  - **Sostenida:** el menor promedio de los últimos N minutos hasta el cierre de la vela (5, 15, 30, 60, 120 o 240). Los minutos sin grabar o incompletos se saltan, mientras falten a lo sumo 5 seguidos y esté al menos el 80% de la ventana; con más, la vela queda sin dato. Hasta el 16/11 un solo minuto incompleto dejaba sin dato las velas de los N minutos siguientes: el usuario vio un hueco de 30 minutos en BTC por el minuto de las 17:50 UTC, que quedó incompleto por una resincronización del libro (el grabador llevaba 286 resincronizaciones de las 22 monedas desde el 15/11).
  - **Formato:** cada celda es un byte, `round(16 · log10(1 + USD))`, en base64, más la cobertura de cada vela.
  - **Límites:** a lo sumo 1,500 velas (las más recientes), 10 días de minutos y 600 filas.
- **Medido** (13/11, copia aislada con el libro real):
  - BTC 15m, con las horas grabadas a la vista: el servidor arma el mapa en unos 40 ms. Al cargar la página, con el servidor ocupado en velas y footprints, un pedido tardó hasta 2.5 s;
  - ETH 1m de 2 horas, 36 KB en 14 ms; la cola de las últimas velas, 4 ms;
  - 6 horas de 1m en sostenida, 124 KB en 0.75 s.
- **Probado en la copia aislada:**
  - el mapa en BTC y ETH, 15m y 1m, en los dos modos y con Nítido y Oscuro;
  - la pestaña siguió al gráfico principal de BTC a ETH;
  - el botón abrió el mapa con la moneda a la vista. El panel del navegador de pruebas no abre ventanas: la abrió en la misma pestaña. En Chrome y en Electron sale aparte, con la misma función del menú "Pestañas";
  - el gráfico principal siguió igual, sin el mapa.

  No se probó en Electron.
- **Pruebas:** `tests/book_heatmap_checks.py` (24 desde el 16/11) y, en App 1, `tests/liquiditymap.test.mjs` (10).
- **Tras la primera prueba del usuario (13/11):**
  - **velas recientes incompletas:** el mapa las vuelve a pedir cada minuto, hasta 12 horas atrás, y lo que llega después de la nube aparece sin recargar. Antes, una vela pedida sin libro quedaba vacía hasta recargar;
  - **grabación de trades sin red al abrir:** la suite abrió sin red y la grabación de trades falló al pedir a Bybit los decimales de cada moneda. No volvió a intentarlo, y esa misma pieza (`local_tape.py`) baja la nube cada 15 minutos: faltaron footprints y Elementos OF de más de una hora. Ahora reintenta cada 30 s sin frenar el arranque, y `/api/suite/status` lo dice en `start_error`. Prueba: `5.Order_flow/backend/tests/local_tape_checks.py` (3). Vale también para el 11000;
  - **bajada del libro de la nube:** un pedido que pasa 2 minutos sin recibir nada se da por perdido. Antes esperaba 600 s: uno hecho sin red tuvo la vuelta colgada más de 10 minutos.

## Price ladder en la pestaña "Mapa" (14/11)

Pedido del usuario: el ladder en la misma pestaña del mapa.

- **Dónde:** a la derecha del mapa, en la pestaña "Mapa" (`web/src/LadderPanel.jsx`, cuentas en `web/src/ladderLogic.js`). El botón "Ladder" de la barra lo muestra u oculta (encendido de fábrica); lo elegido se guarda con el mapa (`suite_mapa_<n>`: `ladder` y `ladderSettings`). El ladder usa 362 px y el mapa se angosta mientras está abierto.
- **De dónde sale:** no abre otra conexión a Bybit.
  - el libro, del grabador de la suite (`book_recorder`), que lo tiene en memoria al día con cada mensaje de `orderbook.full`;
  - lo negociado, de los trades que ya recibe la grabación (`recorder.TradeFeed` llama a `ladder.add_trades`, aunque otro proceso grabe los trades). Se guardan 30 minutos por moneda;
  - **servidor** (`server/ladder.py`): `GET /api/book/ladder/{símbolo}?step=<ticks, 0 = automático>&rows&center&window=60|300|900|1800`. Responde 503 si el libro no se graba en ese proceso (un solo proceso por carpeta graba el libro) o se está sincronizando.
- **Columnas, por precio:** lo agregado o retirado en compra en los últimos 5 s (el libro de ahora contra el de hace ~5 s), compra en espera, precio, venta en espera, lo agregado o retirado en venta, y lo negociado en la ventana (venta agresiva en rojo y compra agresiva en verde).
  - Cantidades en la moneda, como Bybit. Barras proporcionales a lo más grande a la vista; lo que pasa el percentil 95 de lo que espera a la vista, en negrita.
  - Mejor compra y mejor venta más marcadas; el último precio, con recuadro.
  - Tus posiciones (entrada, SL, TP, liquidación) y órdenes, con una etiqueta en su fila, o en el borde con su precio si quedan fuera.
  - El pie dice los números exactos de la fila bajo el mouse; sin mouse, lo que espera a la vista y su desequilibrio.
- **Controles:** step (automático ~0.01% del precio, en BTC 5 USD; o 1 a 5000 ticks), ventana de lo negociado (1 a 30 minutos) y "Centrar". Sigue al precio sin saltar con cada tick: se recentra cuando el precio queda a menos de 1/5 del borde. La rueda lo mueve y deja de seguirlo.
- **Step en precio y por moneda (14/11, tras la primera prueba):** el usuario eligió 10 ticks en ETH para ver más rango, y eran 0.1 USD, más fino que el automático (0.2). Ahora cada opción dice el precio y los ticks ("2.5 · 250 ticks", `stepLabel`) y cada moneda recuerda el suyo (`ladderSettings.steps`, `stepFor`). El step de antes, uno para todas, queda para la moneda que se miraba.
- **Ritmo:** pide unas 4 veces por segundo, solo la moneda a la vista; cada 2 s si la pestaña no se ve. Cada pedido tardó 5 a 7 ms y pesa unos 2 KB (BTC, 40 filas).
- **Solo para mirar:** no envía, mueve ni cancela órdenes. Falta (fases siguientes): clic que pone el precio en la Limit del panel de trading y la cola estimada de tu Limit.
- **Probado** (14/11, copia aislada en 13300 con el libro real de BTC copiado a una carpeta temporal, grabación en esa carpeta, sin bot): BTC 5m con el mapa y el ladder juntos, ETH 1m con Oscuro, cambio de step y de ventana, rueda y pie con la fila bajo el mouse. Las marcas de las posiciones se probaron solo en `ladder.test.mjs`. No se probó en Electron.
- **Pruebas:** `server/tests/ladder_checks.py` (16) y `web/tests/ladder.test.mjs` (8).
- **Huecos que se ven en el mapa (revisado el 14/11):** en "Solo la sostenida", una vela queda en blanco si falta o quedó incompleto un minuto de su ventana. En BTC: del 13/11 15:15 a 15:42 (no se grabó en ningún lado) y el 13/11 22:12, un minuto incompleto en la nube (49 s) mientras la suite estaba cerrada hasta las 22:16. Lo de 15:15 a 15:42 no se puede llenar con la nube (no grababa el libro todavía); solo quedaría el archivo diario de Bybit, de 200 o 500 niveles, que no se baja sin permiso del usuario.

## Footprints: franjas con zoom, mínimo relativo y perfil de delta (14/11)

Pedido del usuario. Todo está en el indicador Order Flow y el modal de App 1, que la suite importa: vale igual en App 1.

1. **Franjas de stacked con zoom:** con el footprint a la vista, cada stacked deja una franja desde su vela hacia la derecha, tantos anchos de vela como "Largo" del modal (3 de fábrica), con borde arriba y abajo (`renderStackedBands`, después de todas las velas). Antes, con Nítido, solo quedaba una barra de 2 px en la celda y una sombra casi invisible detrás de la vela; las líneas de stacked se veían solo con poco zoom. En Clásico la vela ya pintaba su franja: se agrega lo que sigue a la derecha. Con Nítido, un imbalance suelto lleva también su barra de 2 px, más tenue, así se ve sin cifras.
2. **Filtros de imbalances relativos** (reemplazan el "volumen mínimo del lado dominante" en monedas; un valor guardado se ignora). Los calcula el almacén (`footprint_store.footprints`):
   - **"Volumen mínimo de la vela (%)":** una vela solo tiene imbalances si su volumen llega a ese % del promedio de las N velas anteriores (N de 1 a 100, 20 de fábrica). Sin velas anteriores no se filtra; la vela en curso se compara con lo que lleva. Cada footprint trae `candle_volume_ratio`. Reglas `candle_volume_pct` y `candle_volume_bars`; rutas `imbalance_candle_pct` e `imbalance_candle_bars`.
   - **"Volumen de la celda del imbalance (% de su vela)":** un imbalance suelto queda si su celda (compra + venta) tiene ese % del volumen de la vela; un stacked, si la suma de sus celdas lo tiene, y sus celdas siguen marcadas (`_share_filter`). Regla `cell_share_pct`; ruta `imbalance_cell_pct`.
   - 0 es sin filtro. Ese mismo día (14/11) hubo una primera versión, "% del volumen promedio por nivel de las velas anteriores": el usuario pidió comparar la vela con las anteriores y sumar el filtro de las celdas.
   - En un día de BTC 15m con 10 niveles: 238 imbalances en 84 velas sin filtros; 95 en 30 velas con 100% de vela; 55 en 17 con 150%; 151 con 10% de celda; 34 en 13 velas con 150% y 10%.
3. **Área de valor de cada vela** (pedido tras probar lo anterior): en el perfil de volumen de cada footprint, las barras del área de valor van en el color "Área de valor" del estilo (Nítido: dorado; en Clásico, el azul de siempre y las de fuera más tenues). `valueAreaRange()`: desde el POC se suma el nivel vecino con más volumen hasta el % elegido (70 de fábrica, de 50 a 95). Casilla "Área de valor en el perfil de cada vela" y su % en el modal. Solo dibujo: no pide nada al servidor.
4. **Perfil de delta:** "Perfil junto al footprint" en el modal: Volumen (de fábrica), Delta, o Volumen y al lado el delta (cada uno en la mitad del espacio). Barras desde la izquierda, largo según el mayor |delta| de la vela, verde si ganó la compra y rojo si la venta (`renderDeltaProfile`). No cambia lo que se pide al servidor.

- **Pruebas:** `orderflow.test.mjs` de App 1 suma 8 (36) y `test_footprint_rules.py` 3 (con `test_footprint_live.py`, 35). `run_checks.py` de la suite sigue en 46.
- **Probado** en la copia aislada (13100, sin grabar ni bot) con el almacén real de BTC 15m: franjas rojas a la derecha de las velas con stacked y "Volumen y al lado el delta". Los filtros relativos se probaron en el almacén y con la página armada, no en la pantalla. No se probó en Electron ni en la pantalla de App 1 (usa el mismo dibujo).

## Niveles de liquidez sostenida (14/11)

Pedido del usuario, la primera de las ideas de indicadores con el mapa y el ladder: como DOM Levels de ATAS, pero solo lo grande que esperó en el libro al menos N minutos, y diciendo cómo terminó cada nivel.

- **Dónde:** botón "Niveles" de la pestaña "Mapa" (encendido de fábrica) y su selector "≥ 15 min" a "≥ 4 h" (30 de fábrica), guardados con el mapa (`levels`, `levelMinutes`). El indicador es de App 1 (`SustainedLevelsIndicator.js`, cuentas en `sustainedLevels.js`), dibujado encima del mapa y debajo de las velas. App 1 no lo ofrece.
- **Servidor** (`server/book_levels.py`): `GET /api/book/levels/{símbolo}?from_ms&to_ms&minutes=15|30|60|120|240`, del libro de minutos (el mismo del mapa, cubos de ~0.03%: BTC 20 USD), cada lado aparte.
  - **Grande:** el USD del cubo pasa el percentil 95 de los cubos de su lado a ±2% del precio de ese minuto y es al menos 3 veces su mediana. Solo usa ese minuto.
  - **Tramo:** empieza al ser grande y sigue mientras tenga al menos la mitad de lo que tenía al empezar. Hasta 5 minutos seguidos sin grabar no lo cortan; más, termina "sin dato".
  - **Nivel:** el tramo que dura al menos N minutos. Se sabe desde entonces (`known`): antes se dibuja punteado y tenue.
  - **Cómo terminó**, con las velas de 1 minuto de Bybit: **consumido** si el precio llegó al nivel en el minuto en que se fue o el anterior; **retirado** si no (con la distancia, `dist_pct`); **activo** si sigue. **Toques:** minutos en que el precio llegó y el nivel siguió.
  - Lee desde 4 h antes de lo pedido, a lo sumo 3 días. Guarda 50 s cada respuesta y 55 s las velas de 1 minuto. A lo sumo 400 niveles, los de más USD × minutos.
- **Dibujo:** verde la compra y rojo la venta, con un contorno del color del fondo. Al final: ● consumido, × retirado, | sin dato. Los que siguen llevan en el borde derecho su USD promedio, cuánto llevan y sus toques.
- **Medido** con el libro real: 19 horas de BTC se calculan en 0.4 s, con 17 a 19 niveles de 30 minutos. El primer pedido tardó 5.8 s por las velas de Bybit.
- **"Retirado" lejos no es carnada:** la mayoría de los retirados de BTC estaban a 1.7-5% del precio. Lo que importa es un retiro cerca del precio, el patrón que mide `book_study`.
- **Probado** en la copia aislada con el libro real de BTC y ETH (sin grabar): BTC 15m con 30 minutos y 2 horas, y ETH 5m con Oscuro. Con Oscuro, sobre un mapa muy cargado, las líneas se distinguen poco. No se probó en Electron.
- **Pruebas:** `server/tests/book_levels_checks.py` (16) y, en App 1, `tests/sustainedlevels.test.mjs` (5).
- **El mapa sumaba compra y venta (visto el 14/11):** BTC tuvo compras en 65,500 de 55 a 200 BTC desde las 07:52. A las 10:19 se fueron y en el mismo precio aparecieron ventas por 74 a 113 BTC: el soporte pasó a resistencia. El mapa seguía mostrando la franja porque sumaba los dos lados en cada precio; "Niveles" los separa (el de compra termina "consumido" y el de venta empieza aparte), y desde ese día el mapa también (ver abajo).

## Mapa con compra y venta por separado (14/11)

Pedido del usuario tras ver el caso de 65,500.

- **Selector** "Compra y venta" (de fábrica) o "Una escala" (las dos sumadas, como antes), en la barra de la pestaña "Mapa", guardado con el mapa (`sides`).
- **Servidor:** `/api/book/heatmap` acepta `sides=1` y responde `cells_b` y `cells_a` en lugar de `cells`. Cada lado lleva su propio promedio ("toda") o su propio mínimo ("sostenida"): lo sostenido de un lado que aparece en un precio empieza de cero. Sin `sides`, igual que antes.
- **Dibujo** (`liquidityMap.js` de App 1): cada columna guarda las dos (filas de compra y luego de venta) y cada precio se pinta con el lado que más tiene, en su color: los del interés abierto del estilo (Nítido azul y naranja, Oscuro `#5B8CFF` y `#FF9800`, Muhammad cobalto y minio), distintos de las velas. Transparente con poco y firme con mucho; en lo más alto se oscurece (fondo claro) o se aclara (fondo oscuro). La etiqueta del mapa suma la leyenda ■ compra ■ venta.
- **Qué se ve:** con "Toda la liquidez", azul debajo del precio y naranja encima, con el borde siguiendo al precio. Con "Solo la sostenida", un soporte roto desaparece al irse las compras, y la resistencia en ese precio aparece en naranja cuando las ventas cumplen los minutos elegidos.
- **Probado** en la copia aislada con el libro real de BTC, en 5m con los dos modos y con Nítido y Oscuro. No se probó en Electron.
- **Pruebas:** `book_heatmap_checks.py` suma 5 (22): sumadas la franja sigue al cambiar de lado; por lado, la compra solo en la primera hora y la venta sostenida 30 minutos después. `liquiditymap.test.mjs` de App 1 suma 2 (12).

## Retiro cerca y defensa de zona (14/11)

Pedido del usuario: primero marcar aparte el nivel que se retira con el precio cerca, y después la defensa de sus zonas.

### Retiro cerca (en "Niveles")

- `book_levels.py`: un nivel retirado con el precio a media ATR de 15m o menos (`NEAR_ATR`; sin ATR, a 0.3% o menos, `NEAR_PCT`) lleva `near: true` y `dist_atr`. El ATR sale de las velas de 1 minuto (`_atr15`, 14 velas de 15m cerradas).
- Dibujo: ✕ grande con su etiqueta ("retiro cerca · 0.3 ATR · 4.5M"), y el estado de "Niveles" dice el último de la última hora ("último retiro cerca: compra 67,170 hace 3m").
- En las 24 horas del 13 al 14/11: BTC 2 retiros cerca de 11 retirados (a 0.29 y 0.34 ATR, 06:09 y 06:12), ETH ninguno de 14. Lejos del precio, retirarse es lo normal del libro.
- Pruebas: `book_levels_checks.py` suma 4 (16) y `sustainedlevels.test.mjs` de App 1 suma 1 (5).

### Defensa de zona (botón "Defensa")

- **Zonas:** tus líneas horizontales (su precio ±0.05%) y rectángulos (su rango, desde su primera hora; uno de más de 1.5% de alto no cuenta) de la moneda (`data/drawings`). Al cambiar un dibujo se vuelve a pedir.
- **Servidor** (`server/book_defense.py`): `GET /api/book/defense/{símbolo}?from_ms&to_ms`, a lo sumo 24 horas. Usa `book_study.visits` sin copiarla: la misma regla de la medición de semanas (llega tras estar 1/4 de ATR lejos; aguanta si se aleja 1/2 ATR antes de pasarla por 1/4 ATR; lo que había al acercarse y al llegar, lo negociado contra ese lado con los trades exactos, la antigüedad y el patrón). Guarda 50 s cada respuesta. ETH 20 horas con 5 zonas: 0.6 s.
- **Estado** de las zonas a 2 ATR o menos del precio, antes de que llegue: lo que hay de su lado en el último minuto contra 30 minutos antes (libro de minutos: el de cada segundo solo llega a ±0.8%) y su antigüedad. "Nueva de este lado" si 30 minutos antes la zona estaba del otro lado del precio; desde 2 veces, "15× lo de hace 30 min".
- **Dibujo** (`ZoneDefenseIndicator.js` y `zoneDefense.js` de App 1, encima de las velas): un círculo en cada llegada, en el borde por donde llegó, con la letra del patrón. Verde D defensa y A absorción; ámbar B barrido y R retiro y rebote; rojo X retiro y cruce y C consumida; gris … en curso. La última visita de cada zona lleva su etiqueta (quedó %, negociado, antigüedad); el estado va en el borde derecho, a su precio, y las etiquetas se corren para no taparlo. El estado del indicador cuenta cuántas visitas aguantaron.
- **Visto con el libro real (14/11):** la línea de 65,500 de BTC: a las 10:15 defensa (quedó 86%), a las 10:18 consumida (12.6M negociados contra la compra) y después el mismo precio defendido como resistencia (10:22 y 10:36). La línea de 1850 de ETH: sus ventas quedaron en 7% de lo de 30 minutos antes.
- **Probado** en la copia aislada con el libro y los trades reales de BTC y ETH, y tus líneas de ETH más zonas de prueba en una carpeta aparte (`SUITE_DATA_DIR`). No se probó en Electron. No es una señal ni está validado contra el azar.
- **Pruebas:** `server/tests/book_defense_checks.py` (13) y `tests/zonedefense.test.mjs` de App 1 (4).

## Menú "Capas", filtro, zonas automáticas y absorción y barrido del libro (14/11)

Pedidos del usuario tras probar la defensa y los niveles.

- **Barra del mapa** (el menú crece con su contenido: con el ancho fijo de los menús salía una barra de desplazamiento, y el usuario prefirió agrandarlo):
  ya no cabía en 1366 px. Quedan la moneda, los marcos, **"Capas ▾"** y el **filtro**. "Capas" (como el menú Pestañas) tiene el modo y los minutos del mapa, los colores, Niveles con sus minutos, Defensa de zona, Ladder y "Seguir al gráfico principal".
- **Filtro "Solo lo grande"** (0 a 100, guardado como `cut`): en el mapa sube el corte de abajo del contraste del percentil 30 al 95 (`cutPercentile` de `liquidityMap.js`): lo de menos queda transparente. En Niveles deja los de USD en ese percentil o más de los que están a la vista (`bigOnly`).
- **Defensa sin dibujos:** BTC no tenía dibujos y solo se veía el aviso. Ahora suma zonas automáticas (`auto_zones`, con las funciones de `book_study`): POC, VAH y VAL del perfil del día anterior, los FVG de 1h abiertos y los niveles del journal. `auto=0` las quita. En BTC, 12 horas: 13 zonas.
- **Minutos de Niveles:** sí cambian lo que se dibuja (BTC, 10 horas: 57 niveles con 15 min, 13 con 30, 9 con 1 h, 7 con 2 h y 4 con 4 h). Las franjas gruesas son del mapa, que tiene sus propios minutos; los niveles son las líneas finas con contorno.
- **Absorción y barrido del libro en Elementos OF** (`server/book_events.py`): la ruta `/api/orderflow/elements` de la suite suma dos códigos al resultado de `of_elements` de App 1, con su formato. Se conocen al cerrar la vela; guarda 50 s cada respuesta.
  - **AB, Absorción en el libro:** en una vela, en un cubo del libro de minutos (~0.03%), se negoció contra ese lado al menos 2 veces lo que esperaba en promedio; lo que esperaba al final es al menos la mitad de lo del principio; el precio cerró de su lado; y lo negociado pasa el percentil 90 de las velas de las 24 horas anteriores (sin mirar el futuro; con menos de 20 velas no marca). Alcista si fueron compras que absorbieron venta.
  - **BL, Barrido del libro:** un nivel sostenido (`book_levels`, 15 minutos o más) consumido en la vela. Bajista si fue una compra barrida.
  - En las 12 horas de BTC hasta el 14/11 a las 12:30: AB en 12 de 144 velas de 5m y 5 de 48 de 15m; BL 19. ETH: AB 9 y 6, BL 16. Tarda 1 a 2 s.
  - App 1 (`ofElements.js`) los tiene en su catálogo con `book: true` y encendidos de fábrica; su modal dice "libro: solo en la suite". App 1 no los calcula.
- **Probado** en la copia aislada con el libro, los trades, el almacén en vivo y las velas reales de BTC y ETH: el menú, el filtro al 80%, las zonas automáticas de BTC (estado de dos FVG de 1h y una visita que aguantó con 17M negociados) y los dos elementos en el modal y en la respuesta. No se probó en Electron. Nada está validado contra el azar.
- **Pruebas:** `server/tests/book_events_checks.py` (11), `book_defense_checks.py` (15), y en App 1 `sustainedlevels.test.mjs` (6) y `liquiditymap.test.mjs` (14).
- **Después (14/11): libro delgado (LD)**, el evento del libro que faltaba (`thin_book` en `book_events.py`):
  - en la vela, lo que esperaba a 0.25% del precio (compra debajo más venta encima, promedio de sus minutos, libro de minutos) queda bajo el percentil 5 de las velas de las 24 horas anteriores (sin mirar el futuro; con menos de 20 velas no marca). Poca liquidez cerca: el precio se puede mover con poco;
  - marca con celdas el lado más delgado: alcista (+1) si son las ventas, encima del precio; bajista si son las compras. Trae `bid` y `ask`;
  - en App 1 (`ofElements.js`) con `book: true`, encendido de fábrica, en el grupo Continuación;
  - en las 24 horas hasta el 14/11 a las 22 h, en 5m: BTC 31 de 288 velas, ETH 42 y SOL 46, casi todas del sábado por la tarde: el libro del sábado es más delgado que el del viernes, y el umbral sale de las 24 horas anteriores. Con percentil 10 marcaba el doble;
  - pruebas: `book_events_checks.py` suma 7 (18).
- **Medidas del libro en el Observador de App 1 (14/11):** las 9 del journal (`book_measures.py`) también van en la lectura de cada orden del Observador, en el grupo "Libro", y en su informe de ganadoras contra perdedoras. App 1 las importa con `book_reading.py` (ver `Backtester/CLAUDE.md`, "REGISTRO AUTOMÁTICO"). Solo órdenes desde el 13/11 a las 14:00 UTC, cuando hay libro grabado.

## Ladder para ejecutar (14/11)

Pedido del usuario: el ladder para ejecutar, del plan del price ladder.

- **Clic → panel de trading:** un clic en las columnas de Compra (o su Δ) pone una **Limit de compra** a ese precio en el panel de trading; en las de Venta, una de venta; en el precio o lo negociado, según el lado del precio (`pickSide`). Entre la mejor compra y la mejor venta pide elegir columna. La fila se resalta y el pie del ladder lo dice.
  - El precio viaja por `localStorage` (`suite_ladder_pick`, evento `storage`, que llega a las otras pestañas y ventanas) y por un evento de la misma ventana (`ladderPick.js`). Vence a los 30 s.
  - El panel (`TradingPanel.jsx`) deja la caja TP/SL, pone Limit, el lado y el precio, y lo avisa: el stop, el objetivo y el tamaño se revisan ahí, y enviarla sigue pidiendo la **confirmación de siempre**. No hay órdenes de un clic.
  - Si el panel está en otra moneda, lo avisa y no cambia nada. El gráfico que muestra esa moneda abre el panel si estaba oculto (`ChartView.jsx`).
- **Cola estimada de tus Limit:** en la etiqueta de cada Limit tuya en el ladder, "delante 0.5–2.0 · negoc. 1.0".
  - Al verla por primera vez: lo que esperaba en su precio exacto menos tu cantidad (se supone que estás al final). Si la orden llevaba más de 15 s puesta, dice "desde que se vio".
  - Lo negociado contra tu lado en tu precio te acerca; lo retirado no se sabe si estaba delante o detrás, por eso es un rango: pesimista (todo estaba detrás) y optimista (todo estaba delante, sin pasar de lo que espera ahora).
  - Servidor: `/api/book/ladder` acepta `watch=precio:desde,...` (hasta 10) y responde, en el precio exacto (un tick), lo que espera de cada lado y lo negociado desde esa hora; `partial` si los trades guardados (30 min) no llegan tan atrás.
  - La cola de cada orden se guarda en `suite_ladder_queue` (sobrevive a recargar) y sale al llenarse o cancelarse la orden. `botBook.linesFor` suma `createdAt` a las órdenes.
- **Probado** en la copia aislada con el libro en vivo de Bybit (sin bot): el clic en Compra a 65,410 en la pestaña del mapa llegó al panel de la pestaña del gráfico, que quedó en Limit, LONG y 65410 con su aviso. La cola se probó solo con las pruebas y con la ruta (sin órdenes reales). No se probó en Electron ni con el bot.
- **Pruebas:** `server/tests/ladder_checks.py` (19) y `web/tests/ladder.test.mjs` (12).

## Stop y objetivo desde el ladder, y cinta de operaciones grandes (14/11)

Pedidos del usuario tras probar el ladder para ejecutar: sin una caja TP/SL dibujada, el clic solo ponía el precio (faltaban el stop y el objetivo); pidió elegirlos en el ladder y que la app redibuje la caja. Y la cinta de operaciones grandes.

- **"Clic pone: Entrada · Stop · Objetivo"** bajo los controles del ladder (`ladderPlan.js`). Avanzan solos: entrada → stop → objetivo → entrada. El stop de una compra va debajo de la entrada y el objetivo encima (al revés en una venta); si no, el ladder lo dice y no cambia nada. Mover la entrada conserva el stop y el objetivo que siguen sirviendo; cambiar de lado los borra. "Limpiar" borra el plan (la caja dibujada queda).
  - El ladder marca "Plan entrada", "Plan stop" y "Plan objetivo" en sus filas.
  - Solo con la entrada, la Limit va al panel como antes (`ladderPick`).
  - Con los tres, el ladder **dibuja la caja TP/SL** de la moneda (`tpsl_ladder_<moneda>`, una por moneda que se reemplaza; desde la hora de la entrada, 2 horas de ancho): la guarda en `/api/drawings` y la avisa a las otras pestañas (`sendDrawings`). El panel la toma (`kind: 'box'`: usa la caja y Limit) y avisa; enviarla sigue pidiendo la confirmación de siempre. El pie del ladder dice el R/R y los % del stop y del objetivo.
- **Cinta de operaciones grandes** (`TapePanel.jsx`, a la derecha del ladder; "Cinta de operaciones grandes" en Capas, encendida de fábrica):
  - Servidor (`ladder.py`): los trades del mismo instante y lado son una orden (`add_order`, como el Smart Tape de ATAS y `build_flow.py`), guardadas 30 minutos. `GET /api/book/tape/{símbolo}?min_usd&limit`: las más recientes con USD sobre el mínimo, o sobre el percentil 99 de esos 30 minutos (automático), y lo comprado y vendido a mercado en los últimos 30 s.
  - Cada fila: hora, ▲ compra o ▼ venta agresiva, precio (o el rango si cruzó varios precios: un barrido), cantidad y USD. En negrita las de 3 veces el mínimo; resaltada si tocó el precio de una Limit tuya. Arriba, compra contra venta de los últimos 30 s con una barra. Mínimo: automático, 50k, 100k, 250k, 500k o 1M.
  - En BTC, en 20 s, juntó 363 órdenes y el mínimo automático quedó en 38.8k USD.
- **Probado** en la copia aislada con el libro y los trades en vivo de Bybit (sin bot): entrada, stop y objetivo en el ladder dibujaron la caja (65,430 / 65,370 / 65,550, R/R 1:2) en el mapa y en los dibujos guardados, y el panel de otra pestaña la tomó (LONG, Limit, con su SL y TP). La cinta mostró órdenes reales. No se probó en Electron ni con el bot.
- **Pruebas:** `server/tests/ladder_checks.py` (24), `web/tests/ladderplan.test.mjs` (5) y `ladder.test.mjs` (12).

## Órdenes de la cinta como líneas en el gráfico (14/11)

Pedido del usuario: al hacer clic en una orden de la cinta, verla en el gráfico como una línea horizontal con su información, y escoger dejarla en firme o borrarla, como referencia.

- **Clic en una fila de la cinta:** una línea horizontal a su precio promedio (USD / cantidad), con el texto "Cinta ▼ venta 1.16 · 76k · 14:47:19" (y el rango si barrió varios precios), del color de su lado. Provisional: punteada, fina y con "(provisional)". Hay una sola provisional por moneda: otro clic la reemplaza.
- **En la fila:** "Provisional · Dejar en firme · Borrar". En firme: continua, más gruesa, sin "(provisional)", y la fila dice "✓ En firme · Borrar".
- **Es un dibujo de la moneda** (`tapeLines.js`): tipo `horizontal` de App 1 con `label` y `tape` (la orden: hora, lado, USD, cantidad, rango). Se guarda en `/api/drawings` y se avisa a las otras pestañas (`sendDrawings`): se ve en el mapa, en el gráfico principal y en la Watchlist. La cinta guarda 30 minutos: una línea en firme de una orden que ya salió de la cinta se borra en el gráfico, como cualquier dibujo (seleccionarla y Suprimir).
- **App 1** (`HorizontalLine.js`): la línea acepta un texto opcional (`label`), dibujado arriba a la izquierda con fondo, y conserva `tape` al guardar. Una línea sin texto se ve igual que antes.
- **Probado** en la copia aislada con los trades en vivo: clic en una venta de 76k puso la línea provisional en el mapa; "Dejar en firme" la dejó continua y sin "(provisional)" en los dibujos guardados; "Borrar" la quitó sin tocar la caja TP/SL de la moneda. No se probó en Electron.
- **Pruebas:** `web/tests/tapelines.test.mjs` (6). Las de App 1 siguen pasando.
- **Después (14/11, pedidos del usuario):**
  - **Para el análisis del trade:** en el gráfico principal, un clic sobre una línea de la cinta en firme la selecciona y abre el menú "Incluir en el análisis" con "Orden de venta 98k (16:00) · Cinta"; marcada, entra a la lista del panel con su papel y nota, y va con la orden al journal y al Observador como cualquier nivel (`tapeDrawingLevels` de App 1). Las provisionales no se ofrecen. Probado: entró como n.º 1 de la lista.
  - **En firme no vencen:** la cinta guarda 30 minutos, pero "En firme (N)" lista todas las líneas en firme de la moneda (de la más nueva a la más vieja), cada una con "Borrar". Solo se van a mano.
  - **Estilo** (⚙ en la cinta, `suite_tape_line_style`): grosor (1 a 4 px), trazo (continua o punteada), opacidad (15 a 100%) y texto (corto "▼ 98k · 16:00", completo o sin texto, de 8 a 14 px). Se aplica a todas las líneas de la cinta de la moneda. De fábrica, discretas: 1 px, 55%, texto corto de 10 px sin fondo; la provisional, punteada y algo más visible.
  - **App 1** (`HorizontalLine.js`): `style.opacity`, `style.labelSize` y `style.labelBg`, opcionales; sin ellos se ve igual.
  - **Defensa de zona:** una línea de la cinta cuenta como zona ("cinta") con su texto corto; las demás líneas, con su precio redondeado (antes salía con 10 cifras).
  - Pruebas: `tapelines.test.mjs` (6) y `tapelevels.test.mjs` de App 1 (1).
- **La cinta titilaba (16/11, visto por el usuario al elegir una orden):** los botones "Provisional · Dejar en firme · Borrar" de la fila elegida no cabían en los 236 px de la cinta. La lista medía 249 px por dentro y 235 por fuera, salía una barra de desplazamiento horizontal y, con pocas filas, las barras podían aparecer y desaparecer. Ahora los botones bajan de línea, la lista nunca se desborda de lado (`overflowX: hidden`), cada fila conserva su lugar al llegar órdenes nuevas (la clave ya no es su posición en la lista) y la cinta solo se vuelve a dibujar si cambiaron sus líneas. En la copia aislada no se vio titilar antes del arreglo: se comprobó el desborde (249 contra 235 px) y que ya no está.

## Marcos de 1 día, 1 semana y 1 mes (16/11)

Pedido del usuario. En el gráfico principal y en la Watchlist, después de 4h: **1D**, **1W** y **1M**, con las velas de Bybit (`D`, `W` y `M`, también por su WebSocket).

- **Calendario (UTC):** el día empieza a las 00:00, la semana el lunes y el mes el día 1. `candles.candle_end()` da dónde termina una vela (el mes, el día 1 del siguiente) y `is_candle_start()` si una hora es el comienzo de una. Días que se cargan: 1000 en 1D, 2600 en 1W (desde marzo de 2020 en BTC, 348 velas) y 3000 en 1M (81 velas).
- **Nombres:** `candles.interval_code()` mira la mayúscula antes de pasar a minúsculas: `1M` es el mes y `1m` el minuto. También acepta `D`, `1D`, `1440`, `W`, `1W`, `10080`, `M` y `43200`.
- **Gráficos que se arman al abrirlos:** los de 1D, 1W y 1M no se arman al cargar la página, sino la primera vez que se abre cada uno, y después quedan armados como los demás (`openedTfs` en `ChartView.jsx`). `TimeframeTabs` de App 1 acepta `tabs`; App 1 sigue con sus cinco.
- **Qué indicadores dan:**
  - todos los que calculan con velas (perfil, delta de volumen, CVD, FVG, S&R, VWAP, patrones, Volumen de Respuesta);
  - footprints y Elementos OF solo en 1D (el almacén arma velas de minutos fijos, y 1440 empieza a las 00:00 UTC); en 1W y 1M responden vacíos, porque la semana de Bybit empieza el lunes (1970 fue jueves) y el mes no mide siempre lo mismo;
  - interés abierto: el diario de Bybit, en la hora de comienzo de cada vela;
  - Swing del servidor: en 1D y 1W (la semana alineada al lunes, `TF_OFFSET` en `swingServer.js`); en 1M no se calcula y el indicador queda sin flechas. El Swing en vivo de la Watchlist sigue vigilando solo de 1m a 4h.
- **No en la pestaña "Mapa":** el libro existe desde el 13/11, así que sigue con los cinco marcos de siempre.
- **Probado** en la copia aislada con velas reales de BTC: los tres marcos se dibujan, la vela en curso queda marcada, footprints de 1D con step 250 y Swing de 1D con 249 señales. Ningún pedido de los marcos nuevos falló. No se probó en Electron.

## Sabios de Williams y estructura SMC (20/11)

Pedido del usuario: un indicador de Smart Money Concepts (con el de LuxAlgo como referencia) y los indicadores de Bill Williams de *Trading Chaos* y los demás conocidos, en App 1 y en la suite, "todo, por fases". Las reglas, los indicadores y el probador están en App 1: `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS". Aquí, lo de la suite.

- **En el gráfico:** los nueve indicadores de App 1, importados sin copiarlos, con sus modales: Alligator, Fractales, Tres sabios, Zonas de Williams, AO, AC, Gator, MFI y Estructura SMC (`ChartView.jsx`: `DEFAULT_STATES` y `WITH_SETTINGS`). La Watchlist ofrece los livianos: Estructura SMC, Alligator, Fractales, Tres sabios, Zonas de Williams y AO.
- **Detección en el servidor** (`server/wise_smc_watch.py`, como el Swing del servidor): 4 s después del cierre de cada vela del marco pide a Bybit las últimas 1,000 velas de cada moneda (REST, solo lectura), deja fuera la vela en curso y anota las señales que se supieron desde la revisión anterior. Usa `williams.events` y `smc.events` de App 1, las mismas del probador.
  - **Cuándo se sabe cada una:** barra divergente, al cerrar la vela que confirma su swing (desde el motor 14 de App 1, el 30/11: 2 velas después); tres barras del AO, al cerrar su vela (la entrada es una orden stop en su extremo); ruptura de fractal, al cerrar la vela que pasa el fractal del lado correcto de los dientes (el probador la pone donde se supo el fractal, con la orden esperando; en vivo solo se sabe que valió cuando el precio lo pasa); ruptura de estructura, order block nuevo, breaker y barrido de iguales, al cerrar la vela que los da. Se anotan las dos estructuras, la mayor (50 velas) y la interna (5), con `scope`.
  - **De fábrica:** encendida, en 4h y con todas las monedas de la suite (`symbols: "all"`: una moneda agregada entra sola). Las siete señales y los parámetros de fábrica del probador.
  - **Registro:** `data/wsmc/signals/AAAA-MM-DD.jsonl` por día UTC en que se supo: moneda, marco, código, nombre, dirección, vela, `known_at`, `detected_at`, `delay_ms`, zona (`lo`, `hi`), `info` y el texto ("BOS bajista de la estructura mayor en 0.3003"). Configuración en `data/wsmc/config.json` (con temporal y reemplazo; un archivo dañado no se pisa y la detección queda apagada). Un solo proceso detecta por carpeta (`detector.lock`); el que toma el relevo lee los dos últimos días y no repite. Una pausa del PC se recupera al volver, con su demora. Una moneda agregada a la suite, o un marco o una moneda que se vuelven a vigilar, anotan desde ese momento: lo de antes no se anota tarde. Al guardar sobre un archivo dañado, este queda copiado en `config.danado-<fecha>.json`. `SUITE_WSMC=0` la apaga; sin esa variable vale `SUITE_SWING`, que las pruebas ponen en 0.
  - **Rutas:** `GET /api/wsmc/status` (si detecta, marco, monedas, señales de hoy y, por moneda, última revisión, señales y error; `sends: false`), `GET /api/wsmc/config`, `POST /api/wsmc/config` (`enabled`, `interval` 15m, 1h, 4h o 1D, `symbols` "all" o una lista, `codes`, `wise` y `smc`; un valor inválido responde 400 y nada cambia) y `GET /api/wsmc/log?symbol&limit&day`.
  - **No envía nada**, ni al bot ni a otro lado: queda para la central de alertas de confluencia. Ninguna de estas señales superó al azar en el probador.
- **Panel** (`WatchlistView.jsx`): en el panel del Swing, debajo, "Sabios de Williams y estructura SMC": si detecta, encenderla o apagarla, el marco que vigila y las últimas 30 señales (hora de Colombia, moneda y señal; el texto completo al pasar el mouse). Un clic abre la moneda en el gráfico, en el marco de la señal. Se lee cada 30 s mientras se ve el panel.
- **Defensa de zona** (`book_defense.py`): suma a las zonas automáticas los order blocks de 1 hora (`ob_zones`), con `smc.compute` de App 1 (interna de 5 y mayor de 50) sobre las velas del almacén de trades de 12 días: cada uno desde el cierre de la vela que rompe la estructura hasta el cierre de la vela que lo rompe (así se ve la visita que lo rompió). Los 8 más recientes vivos en las horas pedidas, de hasta 1.5% de alto, con el nombre "OB 1h alcista interno" o "mayor". `book_study` (la medición de semanas) no los usa.
- **Journal** (`wise_smc_measures.py`, medidas versión 3: las guardadas se vuelven a calcular): doce medidas en el grupo "Williams y SMC", en 4h y 1h, con las velas que ya pide `journal_measures` cortadas en la última cerrada antes de decidir y leídas desde el lado del trade: Alligator (1 despierto a favor, −1 en contra, 0 dormido), zona de Williams, AO a favor en ATR, estructura mayor SMC a favor, lugar en el rango mayor (0 en el extremo a favor: discount en un largo) y distancia al order block vivo más cercano del lado del trade, en ATR. Van en el detalle y en el informe de ganadoras contra perdedoras.
- **Pruebas:** `server/tests/wise_smc_checks.py` (40): `detect()` igual a los eventos de App 1, lo sabido hasta una vela no cambia con las siguientes, cada señal anotada una vez y solo desde el arranque, sin repetir al reiniciar, la pausa, la moneda agregada, el marco retomado, la configuración (también la dañada), las rutas y las medidas del journal. `book_defense_checks.py` suma 6 (21): los order blocks son los de `smc.compute` y los ya sabidos no cambian con menos velas.
- **Probado** (20/11) en una copia aislada del servidor (13300, datos en una carpeta temporal, sin grabar ni bot) con velas reales de Bybit: las 20 monedas de fábrica en 4h, revisadas en 3.4 s, anotaron las señales de los dos últimos días (por ejemplo un BOS bajista de TRX en 0.3003 y su order block nuevo de 0.3225 a 0.3242). El panel se vio en la Watchlist a 1366 px y un clic en la señal abrió TRX en 4h. Los order blocks de la defensa y las medidas del journal solo con las pruebas. No se probó en Electron.

## Puerta móvil (21/11): fase 1 de la app Android

Pedido del usuario: una app Android para seguir los trades del bot (Bybit y, cuando exista, Alpaca), con aviso al abrirse una posición, las capturas de apertura y cierre, y cerrar una posición desde el celular. Aceptó el concepto y pidió empezar por la fase 1: lo del servidor. La app todavía no existe.

**Plan aceptado:**

| Fase | Qué | Estado |
|---|---|---|
| 1 | Puerta móvil, emparejamiento, vigilante de eventos y avisos | Hecha (servidor), sin probar con un celular |
| 2 | App (React + Capacitor) de solo lectura, pantalla del QR en la suite y "modo directo" | Hecha (`13.AltagraciaMobile`), probada en el navegador; el APK no se armó |
| 3 | Cerrar posición desde la app (huella y confirmación), probado en Demo | Falta |
| 4 | Vigía en Northflank, Alpaca cuando tenga trading y mudanza al servidor | Falta |

- **Modo directo (fase 2, pedido del usuario):** con el PC apagado, la app lee las posiciones directo de Bybit con una clave de **solo lectura** guardada en el celular. Nunca las claves del bot, y sin cerrar desde ahí.
- **Conexión:** por Tailscale (red privada entre el PC y el celular). Nada queda expuesto a internet.

**Apagada de fábrica.** Sin `mobile_host` no se abre ningún puerto ni corre el vigilante. Para encenderla, en `config/suite.json`:

```json
{ "mobile_host": "100.x.y.z", "mobile_port": 13002, "mobile_fcm_credentials": "C:\\ruta\\firebase-cuenta-de-servicio.json" }
```

`mobile_host` es la IP de Tailscale del PC. `SUITE_MOBILE=0` la apaga aunque esté configurada. El servidor de la suite (13000) y el bot (5000) siguen en `127.0.0.1`.

- **Dispositivos y firmas** (`server/mobile_devices.py`, `data/mobile/devices.json`):
  - emparejar crea un celular pendiente con un secreto al azar, que la suite muestra una sola vez (para un QR). El secreto no viaja por la red; vence a los 10 minutos si no se usa. Hasta 10 celulares;
  - cada pedido va firmado: `X-Device`, `X-Time` (±90 s), `X-Nonce` (no se acepta dos veces) y `X-Sign` = HMAC-SHA256 del método, la ruta con su consulta, la hora, el nonce y el sha256 del cuerpo. Un pedido capturado no se puede repetir ni cambiar;
  - diez firmas malas en un minuto desde una dirección: 429;
  - un archivo de dispositivos dañado no se pisa: nadie entra (503).
- **Puerta** (`server/mobile_gate.py`), otra aplicación en su puerto, sin documentación pública. Fase 1, solo lectura:

| Ruta | Qué da |
|---|---|
| `GET /m/hello` | Nombre del celular, hora del servidor y marcas (`brokers`, `can.close_position: false`). Activa el emparejamiento |
| `GET /m/overview` | Modo, cuenta activa, pausa, posiciones abiertas, P&L sin realizar y cuántas están sin stop |
| `GET /m/positions` | Posiciones del bot (de su WebSocket privado), cada una con `broker` |
| `GET /m/trades?days` | Trades del journal con su decisión y sus imágenes |
| `GET /m/image/{sesión}/{archivo}` | Una imagen del journal |
| `GET /m/events?after` | Eventos del vigilante |
| `POST /m/push-token` | El token de avisos del celular (`null` lo quita) |

  No hay rutas de órdenes, cierre, configuración ni claves. Si la dirección todavía no existe (Tailscale sin conectar) o el puerto está ocupado, reintenta cada 30 s sin tumbar la suite.
- **Rutas del PC** (en el 13000, con palabra): `GET /api/mobile/status`; `POST /api/mobile/pair` (`EMPAREJAR_CELULAR`; responde el contenido del QR: dirección, puerto, id y secreto); `POST /api/mobile/devices/{id}/revoke` (`REVOCAR_CELULAR`); `POST /api/mobile/test-push` (`ENVIAR_AVISO_PRUEBA`).
- **Vigilante** (`server/mobile_events.py`): cada 5 s lee del bot el journal, el estado y los avisos críticos (solo GET; no consulta Bybit). Eventos: `trade_open`, `trade_close` (con P&L y R), `critical`, `paused`, `resumed`, `bot_down` (30 s sin respuesta) y `bot_up`.
  - La primera vuelta es la línea de base: lo que ya había no se avisa. El estado queda en `data/mobile/watch_state.json`, así un reinicio no repite nada.
  - Un cambio visto más de 15 minutos tarde (la suite estaba cerrada) se anota sin aviso.
  - Los eventos quedan en `data/mobile/events.jsonl`; cada uno lleva `broker` (hoy `bybit`).
- **Avisos push:** Firebase (FCM HTTP v1). Necesita el archivo de la cuenta de servicio del proyecto de Firebase y el paquete `google-auth` (`pip install google-auth requests`), que **no está instalado**. Sin ellos no envía y `/api/mobile/status` dice por qué; los eventos quedan igual. Un token que Firebase ya no reconoce se quita.
- **Capturas:** las sigue tomando la página de la suite (pestaña 1): con la suite cerrada no hay capturas, y la de apertura llega unos 10 s después del aviso.
- **Alpaca:** el bot no opera en Alpaca. Los eventos, las posiciones y los trades llevan `broker` para que entre por la misma puerta cuando exista.
- **Pruebas:** `server/tests/mobile_checks.py` (90), sin conexión, con bot y Firebase falsos y la puerta levantada de verdad en un puerto libre de `127.0.0.1`. `run_checks.py`, `bot_checks.py` y `journal_checks.py` siguen pasando.
- **No probado:** con un celular, con Tailscale, con Firebase real, ni dentro de la suite corriendo con el bot real.

**Fase 2 (21/11):**
- **App:** `13.AltagraciaMobile` (ver su `CLAUDE.md`): inicio, posiciones, trades con su decisión y sus capturas, avisos y ajustes.
- **Pantalla del QR:** Bot > "Configuración y riesgo" > "Celulares (app Android)" (`web/src/MobileDevices.jsx`): estado de la puerta y de los avisos, celulares con su última vez, "Emparejar celular…" (muestra el QR una sola vez y se cierra sola cuando el celular lo usa), "Revocar…" y "Enviar aviso de prueba". La página suma el paquete `qrcode`.
- **Reloj del celular:** si la firma es buena pero la hora no coincide, la puerta responde 401 con la hora del servidor (`now`) y la app corrige y repite. No cuenta como intento malo. Una firma mala nunca recibe la hora.
- **CORS de la puerta:** deja leer a la página local de la app (`https://localhost` de Capacitor, o `localhost` en desarrollo). No es una barrera: no hay cookies y cada pedido va firmado.
- **Demostración:** `server/tests/mobile_demo.py` levanta la puerta en `127.0.0.1:13092` con datos inventados, para ver la app sin el bot.
- **Probado:** la app en el navegador a 375×812 contra la demostración (emparejar, las cinco pantallas, las capturas firmadas y el aviso de sin conexión). La página de la suite arma con la pantalla del QR, pero **no se vio en pantalla**.

## Hyperliquid (21/11)

Paso 2 del plan de indicadores on-chain (`docs/PLAN_INDICADORES_ONCHAIN.md` en la raíz del repositorio), pedido por el usuario.

Hyperliquid es un exchange de perpetuos en su propia cadena: las posiciones de cada billetera, con su apalancamiento y su precio de liquidación, son públicas. Su historia gratis empieza en 2025, así que la grabamos nosotros, como el libro de Bybit.

- **Solo lee:** usa la API pública `info`, sin clave. Nunca envía órdenes ni nada a Hyperliquid.
- **Grabador:** `server/hl_recorder.py`. Arranca con el servidor y graba en `OrderFlowData/live/hyperliquid/`:
  - **`ctx/AAAA-MM-DD.jsonl`, cada minuto** (cada 5 hasta la tarde del 21/11): por moneda de la suite, el interés abierto (en monedas y en USD), el funding, el precio marca y el de oráculo, la prima y el volumen de 24 h (`metaAndAssetCtxs`, un pedido para todas). Unos 4 MB por día.
  - **`wallets.json`, una vez al día:** las cuentas a seguir, sacadas del leaderboard público (`stats-data`, unos 38 MB, de 2.5 a 3.5 minutos). Son las 300 de más capital y las 1,000 de más volumen operado en el mes, sin repetir: unas 1,200.
    - Las de más capital usan poco apalancamiento. Medido el 21/11: el short de BTC más grande, de 32.7 M USD, se liquidaría en 96,110, a +59%.
    - Las muy activas son las que tienen liquidaciones cerca del precio. De 150 por volumen salieron 16 posiciones con la liquidación a menos de 25%, por 124 M USD.
  - **`positions/AAAA-MM-DD.jsonl`, cada 15 minutos (la vuelta completa):** una línea por vuelta con las posiciones de esas cuentas en las monedas de la suite (`clearinghouseState`, un pedido por cuenta, 3 a la vez con 0.3 s de pausa). Cada posición es `[billetera, moneda, tamaño con signo, entrada, liquidación, apalancamiento, valor en USD]`. Unos 66 KB por vuelta, unos 6 MB por día.
  - **`fast/AAAA-MM-DD.jsonl`, cada minuto (la vuelta rápida, 21/11, pedida para el mapa):** solo las cuentas con alguna liquidación a menos de 10% del precio (`FAST_BAND_PCT`), hasta 200 (`FAST_MAX`), de más a menos USD en riesgo. Mismo formato.
    - **Por qué no todas cada minuto:** la API deja 1,200 de peso por minuto y cada cuenta pesa 2, así que una vuelta completa necesita al menos 2 minutos; hoy tarda 5.
    - **Lo que se ve** (`latest_positions`, el mapa y el indicador) junta las dos: de cada cuenta, su consulta más reciente. La vuelta completa decide quién queda: una cuenta que salió de la lista o que no respondió se va, salvo que la rápida la haya consultado después.
- **Monedas:** las de la suite, con el nombre de Hyperliquid (`hl_coin`: BTCUSDT → BTC, 1000PEPEUSDT → kPEPE, SHIB1000USDT → kSHIB). Una moneda agregada a la suite entra en la vuelta siguiente.
- **Un solo grabador por carpeta** (`live/hyperliquid/recorder.lock`). `SUITE_HL=0` lo apaga; sin esa variable vale `SUITE_RECORD`. Al arrancar retoma la última vuelta del día. Una cuenta que falla no corta la vuelta, y un error de una vuelta reintenta en la siguiente (el leaderboard, a la media hora). Mientras la lista de cuentas sigue bajando, las vueltas de posiciones reintentan cada 30 s: hasta la tarde del 21/11 dormían la vuelta entera, y la primera llegaba unos 20 minutos después de abrir la suite.
- **Rutas:**

| Ruta | Qué hace |
|---|---|
| `GET /api/hyperliquid/status` | Si graba, monedas, carpeta, bytes, y por cada vuelta (estado, ballenas, posiciones) la última hora, cuántos y el último error. `/api/suite/status` trae `hyperliquid` |
| `GET /api/hyperliquid/ctx/{símbolo}` | El último estado de la moneda |
| `GET /api/hyperliquid/liqmap/{símbolo}?bucket_pct=0.25&top=10` | El mapa de liquidaciones de la última vuelta: en cada franja de precio, el USD de los largos (debajo del precio) y de los cortos (encima) que se liquidarían ahí, solo a menos de 25%. Trae además las posiciones más grandes de esa banda |

- **Medido en vivo el 21/11** (carpeta temporal, 6 monedas, API real):
  - el estado tardó 1.8 s;
  - el leaderboard, 150 s, con 1,219 cuentas elegidas;
  - la vuelta de posiciones tardó 10.8 minutos de uno en uno (664 posiciones) y 5.05 minutos con 3 a la vez (1,218 de 1,219 cuentas respondieron, 662 posiciones);
  - en BTC (precio 60,332): 281 posiciones; se liquidarían 150 M USD de largos y 170 M de cortos a menos de 25%, en 37 franjas de 1%. La mayor, 31 M USD de largos entre 46,456 y 47,059. En ETH, 32 M de largos y 69 M de cortos.
- **Limitaciones:**
  - graba en el PC solo con la suite abierta; para eso está la nube (ver "En la nube (22/11)", abajo);
  - el precio de liquidación de una cuenta con margen cruzado depende de toda la cuenta y cambia con sus otras posiciones: es un valor del momento de la vuelta;
  - se sigue una parte de las cuentas, no todas.
- **Indicador "Liquidaciones Hyperliquid"** (21/11, en la lista de indicadores del gráfico principal; apagado de fábrica):
  - **Dónde está el código:** en App 1 (`HyperliquidLiqIndicator.js`, cuentas en `hlLiquidations.js`), registrado en `IndicatorManager`. App 1 no lo ofrece: no tiene esos datos. La suite lo enciende con su nombre en `DEFAULT_STATES` de `ChartView.jsx`;
  - **Qué dibuja:** las 3 franjas de 0.5% del precio más cargadas de cada lado, de 500k USD o más. Arriba los cortos (celeste) y abajo los largos (rosa), con los colores del indicador Liquidaciones. Más USD, más firme;
  - **Etiqueta:** "HL cortos 30M · 2 cuentas · +2.7%";
  - **Estado:** cuántas posiciones hay a menos de 25% y la antigüedad de la consulta, bajo los otros estados;
  - **Fuera de la vista:** las franjas que no caben se avisan en el borde de arriba o de abajo;
  - **Análisis del trade:** cada franja se puede elegir con un clic ("Liquidaciones de cortos (Hyperliquid)"), así entra al Observador y al journal;
  - **Ritmo:** lo pide a `/api/hyperliquid/liqmap` cada minuto. Una moneda que Hyperliquid no lista (LPT, MUBARAK) dice "moneda que Hyperliquid no lista".
  - **Probado en pantalla** (21/11, copia aislada en 13300, con carpetas temporales y la API real):
    - la vuelta completa tardó 4.8 minutos (1,218 cuentas, 1,026 posiciones) y la rápida 22 s (83 cuentas cercanas);
    - en BTC 4H, 5 franjas, entre ellas 52 M USD de cortos a +13.3% y 15 M de largos a −3.3%, con los avisos de las que no caben;
    - un clic en una franja ofreció "Liquidaciones de cortos (Hyperliquid)" en "Incluir en el análisis";
    - la etiqueta de la franja más alta puede quedar bajo los botones del gráfico, como otras etiquetas del borde.

    No se probó en Electron.
- **Falta (siguientes pasos del plan):**
  - la capa del mapa con la historia minuto a minuto (necesita una ruta que lea `fast` y `positions`);
  - con 4 a 6 semanas grabadas, el estudio: ¿el precio va a buscar esos grupos más que un nivel al azar?
- **En la nube (22/11, pedido del usuario: semanas seguidas de datos, gratis):** el collector de Northflank corre el mismo grabador, así se graba aunque la suite esté cerrada. Va dentro del servicio que ya existe: el plan gratis no da otro.
  - **Copia exacta:** `5.Order_flow/cloud_collector/hl_recorder.py`; `hl_cloud_checks.py` comprueba que siga igual. Un cambio se hace aquí y se copia allá.
  - **Lista de cuentas por partes:** el leaderboard (~38 MB) se lee a medida que llega (`RowStream`, con `raw_decode` del JSON de Python, y `WalletPicker`, que guarda solo las 300 y las 1,000 que se eligen). Antes se leía entero: pasaba de 250 MB, la mitad de la memoria del servicio. Con la lista real del 22/11 (46,465 filas) da las mismas 1,218 cuentas en el mismo orden, con 1 MB de memoria contra 258 MB y 0.5 s de CPU. Vale también en el PC.
  - **Días:** la nube guarda `HL_KEEP_DAYS` (14 de fábrica; unos 13 MB por día, medido en el PC el 22/11), y cada hora borra los más viejos (`cleanup_days`).
  - **Rutas de la nube:** `/api/hyperliquid/status`, `/ctx`, `/liqmap` (las mismas de la suite), y `GET /api/hyperliquid/days` (bytes completos de cada carpeta y día) y `GET /api/hyperliquid/file/{ctx|positions|fast}/{día}?offset=` (desde ese byte, hasta 8 MB y solo líneas enteras).
  - **Bajada** (`server/hl_cloud.py`): 2 minutos después de abrir la suite y luego cada 10, baja de cada archivo solo lo que se agregó desde la vuelta anterior, a `OrderFlowData/live/hyperliquid_cloud`. Un pedido cortado no se guarda, y hasta 40 MB por vuelta. `SUITE_HL_CLOUD=0` lo apaga; sin esa variable sigue a `SUITE_HL` y luego a `SUITE_RECORD`. Estado en `GET /api/hyperliquid/cloud` y en `hyperliquid_cloud` de `/api/suite/status`.
  - **Leer las dos:** `hl_recorder.read_rows(datos, carpeta, día)` junta lo del PC y lo de la nube en orden. Manda el PC: una línea de la nube entra solo si el PC no tiene otra a menos de media vuelta. Lo usará la capa del mapa con la historia y el estudio.
  - **Medido en el PC** (22/11, el grabador como en la nube, con las 20 monedas de fábrica y la API real; un solo pedido a la vez en las vueltas, porque la suite grababa desde la misma IP):
- **memoria del proceso** al leer la lista de cuentas: de 54 a 58 MB. La forma de antes, en paralelo y con la misma lista, de 52 a 350 MB;
    - **CPU:** 6 s en 21.5 minutos: la lista (46,446 filas, 1,218 cuentas, 4 a 5 minutos de bajada), una vuelta completa (1,218 cuentas, 1,016 posiciones, 14.5 minutos de a un pedido) y tres vueltas rápidas (88 cuentas). En la nube, con 3 pedidos a la vez, la vuelta completa vuelve a tardar unos 5 minutos;
    - no se midió dentro del collector ni en Northflank: falta desplegar.
  - **Desplegado el 22/11** (build `clear-muscle-9783`, commit 0db5b61 de la rama `deploy` de `albriciasgi-ai/footprint-collector`):
    - en la nube, la lista de cuentas (1,217) bajó en segundos y la primera vuelta completa tardó 226 s, con las 1,217 cuentas y 1,009 posiciones;
    - el mapa de BTC dio 109 posiciones cercanas, como la suite;
    - el servicio quedó en 181 de 512 MB y 31% de su CPU durante esa vuelta.
    - `hl_cloud.py` contra la nube real (carpeta temporal): la primera vuelta bajó 126 KB y la segunda, nada.

    Ver `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md`, "Hyperliquid (22/11/2026)".
- **Pruebas:** `server/tests/hl_checks.py` (34, con la vuelta rápida, el reintento y la lista por partes), `hl_cloud_checks.py` (16: la copia del collector, sus rutas corriendo en el mismo proceso, la bajada, `read_rows` y la limpieza) y, en App 1, `tests/hlliquidations.test.mjs` (6), sin conexión:
  - los nombres de las monedas;
  - el estado y las ballenas elegidas por capital y por volumen;
  - las posiciones y el mapa;
  - el grabador con un HTTP falso: anota por día, una cuenta caída no corta la vuelta, solo pide `info` y retoma al arrancar.

## Reglas en vivo (24/11)

Pedido del usuario: grabar en vivo Impulso, FVG nuevo y B1, las tres reglas que con el motor 6 quedaron cerca de la fase 2 y cuya fase 3 nunca se miró. El plan, fijado antes de registrar, está en `docs/PLAN_REGLAS_EN_VIVO.md`: las reglas exactas, los datos y el juicio. No se cambian: `POST /api/rules/config` solo enciende o apaga.

- **Módulo** (`server/rule_watch.py`, datos en `data/rules`): 90 s después del cierre de cada vela de 4 horas (y 20 s después de arrancar), por cada una de las 50 monedas del probador (`rule_tester.candle_symbols("all")`):
  - pide a Bybit las velas que faltan (la primera vez, 1,000) y suma las cerradas a lo visto (`span/{moneda}.json.gz`). La vela en curso no cuenta. Si entre lo visto y lo nuevo falta una vela, o falta una en medio, queda el error y no se anota nada hasta que estén todas;
  - corre `rule_tester.run` de App 1 con cada regla sobre lo visto, desde `since` (el primer cierre que vio el registro en esa moneda), sin minuto a minuto;
  - compara con lo anotado (`orders/{regla}/{moneda}.json`) y escribe lo nuevo en `log/AAAA-MM-DD.jsonl`: señal, entrada, salida con su R, "no entra" (había una posición abierta) y "no se opera".
- **Por qué se recalcula desde `since`:** las velas cerradas de Bybit no cambian, así que la corrida da siempre lo mismo y la suite puede estar cerrada días sin perder nada. Lo anotado como final no se reescribe: si una corrida da otra cosa (por ejemplo, tras un cambio del motor del probador), queda una revisión, una sola vez.
- **B1, el OI y el funding:** usa los archivos de App 1 (`OrderFlowData/oi/{moneda}_4h.json` y `OrderFlowData/funding`). Si no llegan al cierre de la última vela (`flow_ready`), los pone al día (`oi_update.update` y `funding_update.update`, a lo sumo cada 10 minutos por moneda) y, si siguen sin llegar, B1 de esa moneda espera y la vuelta se repite a los 10 minutos. Impulso y FVG no esperan. Una moneda sin serie de OI no da señales de B1, como en el probador.
- **Rutas:** `GET /api/rules/status` (estado, por regla cerradas y abiertas, errores y monedas en espera), `/report` (R por trade con el margen por semanas, por lado y las lecturas a los 3, 6 y 12 meses), `/log?record&symbol&limit`, `GET/POST /api/rules/config` (`{"enabled": bool}`). `/api/suite/status` trae `rules`.
- **Panel** (`WatchlistView.jsx`, `RuleSections`): debajo de DX. Estado y botón, una fila por regla (trades, R por trade con su margen, abiertas; la lectura vencida al pasar el mouse), las posiciones abiertas y las últimas 25 entradas, salidas y revisiones. Un clic abre la moneda en 4h. Se lee cada 60 s.
- **Partes plegables (24/11):** cada parte del panel lateral de la Watchlist (las del Swing, los sabios, DX y las reglas) se pliega con un clic en su título (`Fold` en `WatchlistView.jsx`). Plegada, deja el título con una nota corta (estado y cuenta). Se recuerda en `suite_wl_folds`; de fábrica todo va desplegado. Una parte nueva del panel se arma con `Fold` y un `id` propio.
- **Un solo proceso por carpeta** (`detector.lock`). `SUITE_RULES=0` lo apaga; sin esa variable vale `SUITE_SWING`, que las pruebas ponen en 0. Una configuración ilegible lo deja apagado y lo dice.
- **Nunca envía nada,** ni al bot ni a otro lado.
- **Peso:** una vuelta de las 50 monedas son 50 pedidos de velas a Bybit cada 4 horas, por el turno de `candles.bybit_turn()` como los demás. La primera vuelta baja 1,000 velas por moneda.
- **Vigilaba 43 monedas, no 50 (hallado y corregido el 25/11):** `rule_tester.CANDLE_DIR` de App 1 era una ruta relativa (`backtesting_cache`) y el servidor de la suite corre desde su propia carpeta, así que `base_symbols()` salía vacío y faltaban las 7 de siempre (BTC, ETH, SOL, ARB, GALA, SUI y TRX). Ahora la ruta va junto a `rule_tester.py` (lo mismo en `measures._cache_path`); para App 1 es la misma carpeta. Lo registrado en las 43 vale. Las 7 empiezan en el primer cierre de 4 horas que vea la suite con el arreglo: cada moneda arranca donde la ve por primera vez (`span` sin `since`), sin rehacer lo anterior.
- **Pruebas:** `server/tests/rule_checks.py` (53): el registro vela a vela igual a una corrida del probador, con cualquier ritmo; sin repetir al reiniciar; la vela en curso y los huecos; la espera de B1; la revisión una sola vez; el margen por semanas, las lecturas, la configuración y las rutas; desde el 25/11, que las monedas de siempre salgan sin importar la carpeta de trabajo.
- **Probado con Bybit real** (24/11, carpeta temporal, sin la suite): BTC, SOL, DOGE y LINK, 30 días vela a vela, 642 s: el registro quedó igual al del probador, sin revisiones ni errores. Después se comprobó que el OI de BTC llega al último cierre al ponerlo al día. No se probó dentro de la suite, en pantalla ni en Electron.

## DX en vivo (22/11)

> **24/11:** repetida con el motor 6 del probador, DX no pasa ninguna fase (−0.075, −0.077 y −0.123 R por trade en las 7 monedas). Ver `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, «DX con el motor 6: no pasa». El registro sigue corriendo hasta que el usuario decida. Desde ese día, una diferencia con lo anotado como final se avisa una sola vez (`_revise`): antes se repetía en cada vela.

Paso 4 del plan de las estrategias de Byko y Dale (`docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, "DX en vivo"). DX, los apilados desplazados, es la única regla de esos PDF que pasó las fases 2 y 3 del probador, por poco y sensible a la ejecución. Se registra en vivo antes de creerla, y cómo se juzga quedó fijado en el plan antes de registrar nada. Nunca envía nada: ni al bot ni a otro lado.

- **La regla:** la de las fases 2 y 3, sin cambios (`dx_watch.RULE_RAW`, la de `OrderFlowData/research/dale/2026-11-22/dx.py`).
  - Desde el motor 6 del probador de App 1 (23/11), con `maxFeeR: 0`: sin el tope de la comisión, que deja fuera las
    señales cuya comisión pasa de 0.3 R. DX se juzgó sin él, y sus stops son cortos (en BTC, comisión media de 0.20 a
    0.24 R en las fases 2 y 3).
  - Monedas: las 7 con almacén (BTC, ETH, SOL, ARB, GALA, SUI y XRP), en 30 minutos.
  - No se configura: solo se enciende o se apaga.
- **Cómo registra** (`server/dx_watch.py`):
  - 75 s después de cada cierre de 30 minutos, si el almacén en vivo ya tiene la vela (`market_routes._store_until`), pide a `of_elements` de App 1 (`live=True`) las velas y los desequilibrios apilados nuevos. Si el almacén va detrás, vuelve a mirar cada 30 s, hasta 10 minutos;
  - cada vela se guarda tal como se vio y no se vuelve a calcular (`data/dx/span/{moneda}.json.gz`): el registro es lo que se sabía en ese momento;
  - desde `since` no se salta ninguna vela (22/11). La que todavía no está completa (toca un hueco de la grabación, como el de un reinicio de la suite, o pasa del último guardado) se espera hasta que la nube o el día oficial la completen, y las siguientes esperan con ella; el estado de la moneda dice cuál espera (`waiting_for`). Un registro que ya saltó una vela la vuelve a leer (`_heal`): la orden que esperaba o estaba abierta y con la vela completa no existe se anula (evento "anulada", que el panel muestra), y lo final se queda con una revisión. Una que en dos días no llega se salta, con un evento "hueco". Antes, el reinicio del 22/11 a las 21:27 UTC dejó 65 s sin grabar y la vela de las 21:00 UTC se saltó en las 7 monedas;
  - corre `rule_tester.run` de App 1 desde que arrancó el registro de esa moneda (`since`), con 20 días de velas antes para el ATR diario y las zonas;
  - compara con lo anotado y suma lo nuevo: la orden armada, su entrada, su salida con su R, las que vencen, las que se llenan con otra posición abierta y las que no se operan;
  - lo final no se reescribe: si una corrida posterior dijera otra cosa, queda una "revisión" en el registro;
  - al arrancar la suite pone al día lo que pasó mientras estuvo cerrada, con lo que grabó la nube.
- **La ejecución, con la cinta** (`OrderFlowData/tape` o, donde falta, `live/tape`):
  - cuándo se llenó la limit: el primer trade que la pasa;
  - en cada salida, el disparo (el primer trade en el stop o el objetivo) y el precio de una orden a mercado: el peor entre el trade del disparo y el promedio, pesado por cantidad, de los trades a mercado del lado de la salida en los 100 ms siguientes. Con medio segundo, lo primero que se fijó, en una mecha de BTC el promedio tomaba precios de después de la vuelta, que una orden a mercado no consigue;
  - con ese precio, el R con la ejecución medida, con las comisiones del probador;
  - en el objetivo, si el precio lo pasó en el minuto siguiente (una limit ahí se habría llenado);
  - si la cinta tocó antes el stop o el objetivo, aunque el minuto a minuto diga otra cosa.
- **Rutas:** `GET /api/dx/status`, `/api/dx/report` (trades, R por trade con su margen, con la cuenta del probador y con la ejecución medida, por moneda y lado, deslizamiento y las lecturas a los 3, 6 y 12 meses del plan), `/api/dx/log` y `GET/POST /api/dx/config` (`{"enabled": bool}`). `/api/suite/status` trae `dx`.
- **Datos** en `data/dx`: `config.json`, `span/`, `orders/{moneda}.json`, `log/AAAA-MM-DD.jsonl` y `detector.lock` (un solo proceso registra por carpeta). `SUITE_DX=0` lo apaga; sin esa variable vale `SUITE_SWING`, que las pruebas ponen en 0.
- **Panel:** en el panel del Swing de la Watchlist, debajo de los sabios y SMC:
  - si registra, desde cuándo, los trades con su R y su margen, y el R con la ejecución medida;
  - las lecturas del plan, cuando llegan;
  - la posición abierta de cada moneda y las 3 órdenes que esperan más cerca del precio, con el total. Hay muchas a la vez: en la prueba con datos reales, unas 40 por moneda;
  - lo último anotado.

  Un clic abre la moneda en 15m.
- **Defensa de zona:** la limit de las órdenes, su precio ±0.05%, va a las zonas automáticas de la pestaña Mapa (`book_defense.ZONE_SOURCES`). De las que esperan van las 2 más cerca del precio de cada lado, y además las que se llenaron, hasta una hora después. Así se ve lo que hizo el libro donde esperaba la orden.
- **Una versión refinada** (por ejemplo, con la tendencia a favor) sería otro registro: `DxWatch` con su regla y su carpeta, y `make_router` con su prefijo. Antes de registrarla, su regla se fija en el plan.
- **Pruebas:** `server/tests/dx_checks.py` (48), sin conexión:
  - el registro hecho vela a vela da los mismos trades que una corrida del probador sobre las mismas velas, con revisiones cada 2 o cada 5 velas;
  - una vela con hueco se espera y no se salta, un registro que ya saltó una la repara (lo que anotó sin ella y no existe se anula, sin dejar una posición abierta de más), y una que en dos días no llega se salta con su evento, una sola vez;
  - lo anotado hasta una hora es igual con o sin las velas posteriores, y una vela ya vista no cambia aunque después cambien los datos;
  - tras reiniciar sigue igual, cada orden pasa por sus pasos en orden y, si el almacén va detrás, espera la vela;
  - la medición con una cinta armada a mano, también una mecha que se da vuelta;
  - el informe, sus lecturas, las zonas de la defensa, el estado y las rutas.
- **Probado con datos reales (22/11):** una repetición como si el registro hubiera arrancado el 15/11, con revisiones cada 2 horas hasta el 22/11 a las 16:00 UTC, sobre el almacén y la cinta reales (solo leyendo, en una carpeta aparte).
  - En las 7 monedas, lo anotado es igual a una corrida del probador sobre las mismas velas.
  - La primera revisión de cada moneda tarda de 3 a 6 s (los 20 días de antes); después, de 0.2 a 0.3 s por moneda.
  - **Lo que dio:** 164 trades en 7.6 días (unos 650 por mes, como en las fases 2 y 3). Con la cuenta del probador, +0.27 R por trade; con la ejecución medida, +0.26. Son días que ya estaban en la fase 3 (salvo el 22/11): sirve para probar el código, no como resultado.
  - **Deslizamiento medido** en los stops: 0.011% en la mediana; el 10% peor, más de 0.048%. Los 75 objetivos fueron pasados por el precio: una limit ahí se habría llenado.
  - La copia aislada del servidor (13300, sin grabar ni bot, con DX encendido) siguió desde la repetición y registró en vivo: la vuelta de las 7 monedas tardó 0.6 s. El panel se vio en la Watchlist a 1024 px, sin desborde.
- **Observado** en la repetición:
  - en cada moneda esperan unas 40 órdenes a la vez, y 759 se llenaron con otra posición abierta, contra 164 que entraron. Un bot que la operara tendría que manejar muchas órdenes en espera;
  - **zonas unidas:** cuando dos zonas se arman en la misma vela y del mismo lado, el probador las une en una sola orden. Entra en el borde de una y pone el stop en el borde lejano de la otra. Así el stop queda lejos de lo que pide Dale (10% a 20% del ATR diario). Pasó en 63 de 1,327 señales y en 17 de los 164 trades, con un riesgo medio del 2.8% del precio (0.7% en los demás) y −0.32 R (+0.34 en los demás). Las fases 2 y 3 se corrieron igual, así que el registro lo conserva. Una orden por zona sería parte de la versión refinada.
- **Falta:**
  - el registro de la suite del usuario empezó el 22/11 a las 21:00 UTC (16:00 en Colombia);
  - con la suite cerrada no registra; al abrirla, pone al día lo que grabó la nube;
  - el deslizamiento no mira la profundidad del libro: una orden grande deslizaría más.

## Scanner (22/11)

Paso 1 del plan `docs/PLAN_SCANNER.md` (raíz del repositorio), pedido por el usuario el 22/11: buscar en Bybit las mejores monedas para operar según las condiciones del mercado y verlas en la Watchlist. Decidido con él: órdenes de 1,000 USDT de fábrica (opera con menos de 1,000; en la Demo prueba con cualquier monto); cripto y zona de innovación, sin las ST; las monedas del scanner no se graban hasta "Agregar a la suite"; LPT, TRB y KAS se quedan en la suite.

- **Solo mira:** lee datos públicos de Bybit. Nunca envía nada al bot, no agrega monedas a la suite y no graba su libro ni su cinta.
- **Cómo calcula** (`server/scanner.py`):
  - cada 30 s, un pedido: el ticker de todos los perpetuos USDT (831 el 22/11), con precio, turnover, OI, funding y mejor compra y venta;
  - candidatas: las de los grupos elegidos con 5 M USD o más en 24 h (hasta 150), más BTC y las de la suite;
  - de cada candidata, velas de 15 min de 31 días (3 pedidos la primera vez, después uno cada 15 min) y el OI de 15 min. Las velas se guardan en arreglos de números (`BarStore`) y se arman de a una moneda al calcular;
  - el libro (50 niveles; 500 si no alcanza) cada 5 min de todas las monedas de las listas y de todas las que cumplen la regla de una lista (hasta 200), y si queda lugar hasta 40, de las de más volumen relativo. Las que acaban de cumplir una regla en la vuelta de 15 min se miden en esa misma vuelta. Un libro de menos de 1 min no se vuelve a pedir, y el detalle de una moneda trae el suyo al día (hasta el 23/11, 40 libros para todo: ver "Tras el primer día");
  - cada 6 h, `instruments-info` (grupo con `symbolType`, etiqueta ST, alta, tick e intervalo del funding) y los anuncios de cierre (`/v5/announcements/index`, `type=delistings`);
  - todo pedido pasa por `candles.bybit_turn()`. Arranca 30 s después del servidor, para no sumarse a la carga inicial.
- **Medidas** (solo velas cerradas):
  - volumen relativo de 1 h, 4 h y 24 h contra la misma ventana a la misma hora de los 30 días anteriores, de días del mismo tipo (entre semana o fin de semana; con menos de 4, todos los días);
  - retornos y movimiento propio (retorno − beta × retorno de BTC; beta y correlación de 30 días con retornos de 1 h);
  - ATR de 1 h, 4 h y diario, su expansión, eficiencia de 7 días, lugar en el rango de 30 días y ruptura del máximo o mínimo de 20 días;
  - OI de 1 h, 4 h y 24 h con el cuadrante precio-OI, y funding llevado a 8 h y por día;
  - costo de ida y vuelta (comisión taker 0.055% por lado, spread y deslizamiento para el tamaño) y en R de un stop de 1 ATR de 1 h y de 1.5 ATR de 4 h; con entrada limit, la comisión maker. Sin libro, estimado con el spread mediano de la última hora (`cost_estimated`);
  - banderas: innovación, ST, menos de 30 días, acción o ETF (con su bolsa cerrada), anuncio de cierre, funding extremo, libro fino o que no alcanza, pocas velas y una semana bajo el piso (solo las de la suite, `liquidity.json`).
- **Listas:**
  - **En juego:** libro suficiente (ida y vuelta de 20 bps o menos para el tamaño) y volumen relativo de 24 h de 1.5 o más, o de 1 h de 3 o más. Ordena por el de 24 h;
  - **Tendencia con fuerza:** libro suficiente, rompe el máximo o el mínimo de 20 días, eficiencia de 7 días en el tercio alto (al menos 0.15) y movimiento propio de 7 días a favor;
  - **Rápidos:** precio 1% y OI +4% en 5 min, o precio 10% y OI +1% en 15 min, con 1 M USD por día o más (los ejemplos del Pump Screener de WunderTrading), en todo el universo de los grupos elegidos;
  - **Mis monedas:** las de la suite, de más a menos turnover.
- **Entrar y salir:**
  - para entrar a En juego o Tendencia hace falta el libro medido; con el estimado entraban libros finos que salían al medirse;
  - una moneda que deja de cumplir su regla sigue `hold_min` (60 min), marcada "(sale)" y al final de la lista;
  - si ya no se puede operar (libro fino, grupo que no se mira, ST), sale en el acto;
  - en Rápidos queda 30 min desde el último aviso;
  - cada entrada y salida queda en `data/scanner/events/AAAA-MM-DD.jsonl`, con su porqué.
- **Estado del mercado:** BTC (24 h, 7 días, promedio de 20 días, eficiencia, ATR diario contra su año), amplitud, dispersión (rango intercuartil de los retornos de 24 h), correlación con BTC de 7 y 30 días, parte mejor que BTC, funding y cambio del OI ponderados por OI, volumen relativo mediano, sesión y fin de semana. La lectura (en bloque: correlación ≥ 0.70 y dispersión ≤ 3 puntos; cada una por su lado: correlación < 0.50 o dispersión ≥ 6) es una hipótesis del plan.
- **Registro para juzgarlo:** cada 15 min, en `data/scanner/log/AAAA-MM-DD.jsonl.gz` (un miembro gzip por vuelta, `Scanner.read_log` lo lee y salta un final cortado), la configuración, el mercado, las listas y 34 medidas de cada candidata. Ocupa cerca de 1 MB por día (medido el 23/11; el plan decía 0.5).
- **Datos** en `data/scanner`: `config.json` (con temporal y reemplazo; uno dañado no se pisa y el scanner queda apagado), `log/`, `events/`, `liquidity.json`, `state.json` (las listas y los libros recientes, para los reinicios: ver "Tras el primer día") y `scanner.lock` (un solo proceso por carpeta). `SUITE_SCANNER=0` lo apaga; sin esa variable vale `SUITE_SWING`, que las pruebas ponen en 0.
- **Rutas:**

| Ruta | Qué hace |
|---|---|
| `GET /api/scanner/status` | Si mira, universo por grupo, candidatas y cargadas, última vuelta (`cycle`, con `compute_seconds`), libros (`books`: la vuelta de 5 min; `books_extra`: los medidos en la vuelta de 15 min), lo retomado al arrancar (`restored`), cuántas hay en cada lista y los errores. `sends: false`. `/api/suite/status` trae `scanner` |
| `GET /api/scanner/list?lista=enjuego\|tendencia\|rapidos\|mias&limit=` | Las filas de una lista con sus medidas, `chips` (el porqué), `flags` (los avisos) y `member` (desde cuándo, dirección y si está "saliendo"), su regla en palabras, el estado del mercado y la configuración |
| `GET /api/scanner/coin/{símbolo}` | Todas las medidas de una moneda, en qué listas está y si es candidata. Si su libro tiene más de 5 min, lo pide antes |
| `GET /api/scanner/market` | El estado del mercado |
| `GET /api/scanner/events?limit=&day=&lista=` | Entradas y salidas, las más nuevas primero |
| `GET/POST /api/scanner/config` | `enabled`, `size_usdt`, `floor_usd`, `max_candidates`, `groups`, `allow_st`, `taker_pct`, `maker_pct`, `stop_atr1h`, `stop_atr4h`, `book_max_bps`, `rvol24_min`, `rvol1h_min`, `hold_min` y `fast`. Un valor inválido o un campo desconocido: 400 y nada cambia. No mueve dinero: sin palabra de confirmación |

- **En la Watchlist** (`WatchlistView.jsx`, `ScannerPanel.jsx`):
  - botón "Scanner" en la barra, junto a "Panel del Swing": los dos paneles van en el mismo lugar, uno a la vez. Cuando la cuadrícula muestra el scanner, el botón dice la lista ("Scanner · En juego");
  - la cuadrícula elige sus monedas: "Mis monedas" (de fábrica, como antes), "Las del scanner" o "Las dos", con la lista y cuántas (6 a 20; 12 de fábrica). Las que ya se ven conservan su lugar y una nueva entra al final. Solo con "Mis monedas" se arrastra para ordenar;
  - en la cabecera de cada celda, el primer motivo, el costo en R (verde hasta 0.10, rojo desde 0.20; * = estimado) y "!" con los avisos;
  - el panel: estado del scanner (encender o apagar), la cuadrícula, el estado del mercado, las cuatro listas con su regla, una tabla (moneda, porqué y R) y, con un clic, el detalle: medidas, costo, libro, si está en la suite y en el bot, y "Abrir en otra pestaña" (hasta el 23/11, "Abrir en el gráfico"), "Fijar en la cuadrícula" y "Agregar a la suite" (con confirmación; avisa que empieza a grabar). Debajo, las últimas entradas y salidas y "Ajustes del scanner";
  - una moneda fijada se ve siempre; fijarla con "Mis monedas" pasa la cuadrícula a "Las dos";
  - las monedas del scanner muestran los indicadores livianos de siempre (salen de las velas). Sin grabar, no tienen footprints ni libro;
  - el gráfico abre una moneda que no es de la suite: su selector la agrega como "· sin grabar" (`ChartView.jsx`).
- **En otra pestaña (23/11):** pedido del usuario tras ver la primera tanda: abrir una moneda del scanner en el gráfico principal cambiaba el análisis que estaba haciendo ahí.
  - Qué abre otra pestaña: un clic en el nombre de una moneda del scanner en la cuadrícula (todas con "Las del scanner"; con "Las dos", las que no son de la suite) y "Abrir en otra pestaña" del panel. La moneda llega en el marco de la cuadrícula;
  - cuál: la que ya abrió el scanner, si sigue con el gráfico, o la primera libre de la 2 a la 5 (`scannerTabNumber` de `tabChoice.js`, `openScannerTab` de `tabs.js`). Nunca la pestaña del clic ni un gráfico abierto a mano. En Electron es su ventana, que se trae al frente;
  - la pestaña queda marcada como del scanner en su ventana (`?origen=scanner` y `sessionStorage`): lo sigue siendo al recargarla, deja de serlo si se abre desde el menú "Pestañas", y su título dice "Pestaña N · scanner" (desde el 29/11, "Pestaña N · Watchlist": también la usa el clic del mapa). Su latido lo anota (`role`);
  - su gráfico arranca ya con esa moneda y ese marco (`START_FOCUS` de `SuiteApp.jsx`, `URL_CHART_TIMEFRAME` con 1D, 1W y 1M) y los guarda como suyos, sin armar antes los de la última vez;
  - con las pestañas 2 a 5 abiertas, la barra de la Watchlist lo avisa y nada cambia;
  - las monedas de la suite siguen abriéndose en el gráfico principal, igual que las señales del Swing, de los sabios y de DX.
  - **Probado** (23/11, copia aislada en 13300 con Bybit real, sin grabar ni bot, en el navegador integrado):
    - el clic en BLESS abrió "Pestaña 2 · scanner" con BLESSUSDT en 15m ("· sin grabar"), con el papel en su ventana y en su latido, y la pestaña 1 siguió con BTC;
    - con esa pestaña viva y la 3 con un gráfico abierto a mano, MMT fue a la 2;
    - con la 2 abierta de nuevo desde el menú, perdió el papel y ELSA fue a la 4;
    - con las cuatro abiertas, nada se abrió y la barra lo dijo 6 s;
    - con "Las dos", las 21 de la suite fueron al gráfico principal (SOL) y las del scanner a otra pestaña;
    - "Abrir en otra pestaña" del panel llevó PIEVERSE a la 5.

    Ese navegador abre las ventanas nuevas en la misma pestaña, así que el reuso se comprobó con la dirección pedida. No se probó en Electron: usa la misma ventana por pestaña que el botón "Mapa" (`openTabWindow` de `desktop/main.cjs`). Una pestaña cerrada cuenta como abierta hasta 90 s si no avisó al cerrarse, como con el mapa.
- **Tras el primer día (23/11):** el usuario preguntó qué seguía en el plan. Antes de contestarle se leyó el registro de su suite de esa mañana (16 vueltas desde las 08:19), que mostró dos fallos, y pidió corregirlos.
  - **"En juego" se tapaba en las horas de más movimiento:**
    - para entrar hace falta el libro medido, y se medían 40 libros cada 5 min, primero los de las listas. Con las listas en más de 40 monedas (En juego, Tendencia y Rápidos juntas), ninguna moneda nueva se medía;
    - entre las 09:30 y las 10:15 cumplían la regla de 52 a 74 monedas, y la lista se quedó en unas 37;
    - a las 09:45 quedaron fuera ACE (volumen de 24 h ×147), ELSA (×34), ENSO (×28), BREV (×16) e IDOL (×12), mientras la duodécima de la lista tenía ×1.2.

    Ahora, cada 5 min, se miden los libros de todas las de las listas y de todas las que cumplen una regla (`refresh_books`, hasta 200); si queda lugar hasta 40, los de más volumen relativo. Las que acaban de cumplir una regla se miden en la misma vuelta de 15 min (`books_extra`), así que entran en ella y el registro las trae. Un libro de menos de 1 min no se vuelve a pedir.
  - **Las de 10 a 20 bps de spread en el ticker no se medían** (hallado en la copia aislada): el estimado pide la mitad del límite y descartaba sin medir monedas cuyo libro sí alcanza. Esa vez MMT (volumen ×32), H y MON entraron solo porque sobraba lugar en la vuelta de los libros. Ahora cuentan para medirse (`_could_enter`); para entrar sigue haciendo falta el libro medido y suficiente.
  - **Un reinicio vaciaba las listas y repetía entradas:**
    - vivían en memoria: los dos reinicios de esa mañana (10:24 y 10:30) las dejaron vacías un minuto o dos;
    - anotaron unas 40 entradas de monedas que ya estaban, de las 145 del día;
    - las que no volvieron se quedaron sin su salida. Para juzgar el scanner con el registro, esas entradas no son del mercado.

    Ahora las listas (con su hora de entrada y la última en que cumplieron su regla), su orden y los libros de menos de 15 min se guardan en `data/scanner/state.json`: al entrar o salir una moneda, cada 5 min y al cerrar. Se retoman al tomar el candado, antes de la primera vuelta. Una lista se retoma si el scanner dejó de mirar menos que su espera (una hora En juego y Tendencia, 30 min Rápidos). Si fue más, no se sabe qué pasó: sus monedas salen a la hora en que se las vio por última vez, con `gap` en el evento ("· corte" en el panel), y las que cumplan entran de nuevo.
    - Solo guarda el proceso del candado, después de retomar lo anterior: otro proceso no pisa el estado.
    - Sin medidas todavía (recién arrancado), lo retomado conserva su orden y no aparece "(sale)".
    - Una candidata cuyas velas no llegaron (tras un reinicio no hay velas en memoria) ya no sale en el acto: sigue la hora de espera.
  - **Lo que anduvo:** la lista Rápidos se vio en vivo (hasta 8 monedas a la vez), y el registro ocupa cerca de 1 MB por día, el doble de lo calculado en el plan.
  - **Probado** (23/11, copia aislada en 13300 con Bybit real y datos temporales, sin grabar ni bot):
    - la primera vuelta cargó 92 candidatas en 42 s (389 pedidos, sin errores). Midió en la misma vuelta los libros de las 21 que cumplían una regla (2.3 s), y su registro trae En juego con las 13 que cumplían con libro suficiente: ninguna quedó fuera;
    - reiniciada a los 2.6 min, retomó las 16 de En juego con su hora de entrada y los 40 libros antes de la primera vuelta. La vuelta siguiente no anotó ninguna entrada de una moneda que ya estaba: entraron SKY y BMT a En juego y DGAI a Tendencia, y salió H;
    - con un estado guardado 3 h antes, las listas empezaron vacías y el panel mostró las cuatro salidas con "· corte" y su explicación al pasar el mouse;
    - con el código anterior y los datos falsos de las pruebas, los mismos casos fallan: la primera vuelta deja fuera a la que cumple, con las listas llenas se pide un libro en vez de tres, y tras el reinicio las listas arrancan vacías y se anotan 4 entradas repetidas.
  - **Visto y sin cambiar:** una moneda con el libro justo en el límite (H, SKY y BMT, con unos 20 bps de spread y deslizamiento de ida y vuelta) entra y sale según el libro de cada vuelta de 5 min, porque la que ya no se puede operar sale en el acto.
- **Limitaciones:**
  - la suite no acepta monedas de una sola letra (H, A, B…; `symbols.py` pide 2 a 20): el scanner las mira y el panel lo dice en lugar de ofrecer "Agregar a la suite";
  - mira solo con la suite abierta: el registro tiene huecos con el PC apagado. Tras un corte de más de una hora, las listas empiezan de nuevo (las salidas de ese corte llevan `gap`).
- **Probado** (22/11, copia aislada en 13300 con datos temporales, sin grabar ni bot, Bybit real; la Watchlist a 1366×768, en Nítido y Oscuro):
  - 831 perpetuos (406 cripto, 110 innovación, 245 acciones, 62 ETF, 4 materias primas y 4 forex) y 77 a 78 candidatas;
  - la primera vuelta tardó de 40 a 74 s (unos 310 pedidos, ningún rechazo de Bybit), las medidas 1.3 s y los libros de 40 monedas de 4 a 17 s;
  - memoria del proceso: de 96 a 131 MB de trabajo tras la primera vuelta. Con las velas como diccionarios eran 256 MB;
  - En juego, de 16 a 17 monedas, con PIEVERSE (volumen de 24 h ×69, 261 M USD, costo 0.02 R) arriba; el oro tokenizado (XAUT, PAXG) entró con 0.26 R. Tendencia, entre 0 y 1: el mercado estaba entrecortado (eficiencias de 7 días de 0.02 a 0.15). Lectura: "mixto" (correlación 0.66, dispersión 3.9 puntos);
  - la cuadrícula con "Las del scanner" y "Las dos" (32 celdas), una fijada, ajustes guardados y uno inválido rechazado, "Agregar a la suite" (en la copia) y XVG abierta en el gráfico principal como "XVGUSDT · sin grabar".

  No se vio la lista Rápidos en vivo (no hubo un movimiento así), ni en Electron, ni "Agregar a la suite" grabando de verdad. Rápidos se vio el 23/11 en el registro de la suite del usuario: hasta 8 monedas a la vez y 14 entradas en la mañana.
- **Hallado al probar y corregido:**
  - toda moneda salía "(sale)" entre dos revisiones: se medía contra la hora del pedido (`evaluated_at`);
  - las monedas de una letra quedaban fuera del universo (13);
  - los libros finos entraban con el costo estimado y salían al medirse;
  - una moneda en tendencia sin volumen alto podía quedar sin libro y no entrar nunca.
- **Pruebas:** `tests/scanner_checks.py` (120), sin conexión, con un Bybit falso: lectura de instrumentos, tickers, velas y anuncios; volumen relativo por tipo de día; ATR, eficiencia, correlación y beta; costo con un libro conocido y en R; candidatas, listas, entrar y salir, la lista rápida y el orden de los libros (también con las listas llenas, 23/11); registro con un final cortado, eventos, liquidez, candado, el estado al reiniciar (23/11), configuración y rutas.
- **Falta** (pasos 2 a 4 del plan): posicionamiento (proporción de cuentas, liquidaciones, Hyperliquid de todas las monedas), las listas Compresión y Posicionamiento extremo, "candidata a quitar" más visible, el estudio en App 1 ("¿aporta elegir por volumen relativo?", con el universo sin sesgo de supervivencia) y, si lo confirma, los detectores y la central de alertas sobre las monedas del scanner.

## Monedas (23/11): un solo registro de lo que se guarda de cada moneda

**Pedido:** al agregar RUNE desde el scanner, el usuario preguntó qué hacía falta para bajar de ella lo mismo que de las monedas guardadas, y después pidió elegir desde un menú de la suite, moneda por moneda, lo que se guarda: la nube, el almacén de trades y lo demás. Plan en `docs/PLAN_MONEDAS.md`; esto es la fase 1 (el PC). La nube (fase 2) y App 1 (fase 3) se muestran como están.

- **Registro** (`server/coins.py`, `data/coins.json`): solo lo elegido. Una moneda sin entrada graba todo, como antes, y su almacén se pone al día si ya tiene historia: el primer día no cambió nada. Un `coins.json` ilegible no se pisa: se graba todo y el módulo no deja cambiar nada hasta arreglarlo.
- **Grabar en el PC** (trades, libro y Hyperliquid, cada uno aparte):
  - al arrancar, cada grabador recibe las monedas de la suite que lo tienen encendido (`coins.recording_lists` en `_startup`);
  - encender vale al instante, con los mismos `add_symbol` de agregar una moneda;
  - apagar vale al reiniciar la suite: los grabadores del libro y de Hyperliquid son copias exactas de los del collector, y sacar una moneda en caliente sin dejar huecos mal anotados obligaría a cambiarlos en los dos lados. La fila dice "hasta reiniciar";
  - `book_cloud.py` tapa los huecos del libro solo de las que lo tienen encendido;
  - «+ Moneda» y el «+» del gráfico graban lo elegido antes para esa moneda o, si no, todo (`COINS.recording_options`).
- **Almacén** (`server/coin_history.py`), con las herramientas del panel de Order Flow sin cambiarlas:
  - `ingest.py MONEDA` se lanza aparte (como desde el panel): sigue aunque se cierre la suite, y al volver la suite la encuentra por su candado (`work/MONEDA.lock`). Su avance sale de `status_MONEDA.json`;
  - una descarga a la vez, como en el panel: si baja otra (del panel, de su cola o de la suite), la pedida espera. Lo pedido queda en `coins.json` y se retoma al arrancar; un pedido que ya empezó y no sigue se da por cumplido;
  - al terminar una descarga, de quien sea, `build_store.py` arma el almacén si le faltan días y lo tiene encendido. `build_store.py` no tiene candado: no se arma si alguien escribió en su `store/` o `flow/` en los últimos 90 s, si la descarga terminó hace menos de 3 min (el panel arma el suyo hasta 2 min después) ni mientras corre `official.py`. Un armado que no completa la moneda no se repite antes de 6 h;
  - «Detener» escribe `stop` en `control.json`, como el panel: la descarga termina el día en curso, las que esperaban se cancelan y después `stop` vuelve a `false` (si no, la cola del panel y `official.py` quedarían detenidos);
  - `official.py` pone al día las que tienen el almacén encendido, salvo las que se bajan o se arman en ese momento (`_official_symbols`);
  - con `SUITE_RECORD=0` (pruebas y copias aisladas) solo mira: no baja ni arma nada. `SUITE_COIN_HISTORY=1` la enciende igual.
- **Página:** el módulo "Monedas" (`CoinsView.jsx`), desde "Pestañas" → "Monedas · Abrir aquí". «Agregar a la suite» del scanner abre el módulo con esa moneda, para elegir antes de agregarla. Un botón en la barra de la Watchlist la partía en dos líneas a 1366 px: no se puso. Por moneda:
  - quitar de la suite o agregar (con lo elegido antes);
  - las tres grabaciones, lo que escriben por día (libro y cinta, promedio de los últimos 3 días UTC completos) y lo que ocupa en el disco;
  - el almacén: en qué está (bajando, en espera, armando, sin historia, a medias, por armar o al día) con su botón, y la casilla de tenerlo al día;
  - el Swing (con `/api/swing/config`, como su panel);
  - como información: la nube (`/api/symbols` del collector), el grupo de App 1, DX y el bot.
- **Rutas:** `GET /api/coins`, `POST /api/coins` (agregar con lo elegido y la historia), `POST /api/coins/{moneda}` (una opción), `POST` y `DELETE /api/coins/{moneda}/history` (pedirla o sacarla de la espera) y `POST /api/coins/history/stop`. Quitar de la suite sigue en `DELETE /api/suite/symbols/{moneda}`.
- **Pruebas:** `tests/coins_checks.py` (94), con herramientas falsas en una carpeta temporal: el registro y su archivo dañado, las listas al arrancar, una descarga a la vez, la espera tras otra del panel o de su cola, el avance, armar al terminar y lo que lo impide, un armado que falla, «Detener», el reinicio, lo que ocupa y escribe por día, las rutas y que `main.py` usa el registro. `web/tests/coins.test.mjs` (9), los textos.
- **Probado en dos copias aisladas** a 1366×768:
  - con el `OrderFlowData` real, solo mirando (Oscuro): las 23 monedas del usuario, unos 204 MB por día entre todas y la descarga de RUNE desde el panel con su avance (57 %, 1,044 de 1,820 días); agregar, quitar, apagar el libro, el Swing y «Pestañas»;
  - con herramientas falsas (Nítido): bajar la historia, la espera, «Detener», «Seguir bajando», el armado solo al terminar, apagar el almacén y «Agregar a la suite» del scanner.

  No se probó en Electron ni con una descarga real de Bybit.

## Seguimiento del scanner (24/11)

**Pedido:** «poder ver desde el momento en que encuentra una moneda, en qué punto ocurrió un movimiento importante luego, qué variables y/o indicadores se estaban activando en ese momento y que podamos definir un procedimiento para tomar las decisiones de compra». Se le dio un concepto en 4 partes (el seguimiento, verlo en pantalla, la historia del scanner y el procedimiento) y pidió empezar por el seguimiento («Sí, empieza»). Esto son las partes 1 y 2. Las definiciones quedaron fijadas antes de registrar en `docs/PLAN_SEGUIMIENTO_SCANNER.md`, con lo medido antes en `OrderFlowData/research/scanner/2026-11-24/`.

- **Servidor** (`server/scan_follow.py`). No cambia el scanner: cada minuto lee lo que ya anota (`data/scanner/events` y `log`) y arma:
  - **un hallazgo** cada vez que una moneda entra a En juego, Tendencia o Rápidos sin estar en ninguna y sin haber salido de todas en las 2 h anteriores. Si estaba o volvió antes, es el mismo. Su foto: las 34 medidas de la última vuelta en o antes de la entrada, el mercado y los motivos;
  - **su lado:** el de la lista en que entró (el movimiento propio de 24 h, la ruptura de 20 días o el cambio que la hizo entrar a Rápidos);
  - **del arranque:** En juego y Tendencia, si el scanner no miró en los 30 min anteriores a la vuelta que la encontró (al abrir la suite o tras un corte). Ya venía moviéndose y su hora no es la del hallazgo: se cuenta aparte. Rápidos nunca;
  - **el control:** 2 candidatas por vuelta, al azar pero siempre las mismas (por la hora y la moneda), fuera de las listas, sin BTC ni monedas de un hallazgo abierto;
  - un evento de los últimos 3 min espera a que la vuelta escriba su registro.
- **A las 24 h y 10 min** pide a Bybit la historia (unos 11 pedidos, con el límite de la suite):
  - velas, OI, proporción de cuentas en largo y prima del funding, de 5 min, de t0 − 24 h a t0 + 24 h;
  - las velas de 15 min de 35 días;
  - BTC.

  Con eso mide:
  - el movimiento importante (la primera vez a 3 ATR de 1 h del precio del hallazgo), cuándo y si sigue o gira;
  - la carrera a 2 ATR, y lo máximo a favor, en contra y el cierre a 1, 4, 12 y 24 h;
  - lo que se movió antes, el OI, las cuentas en largo, la prima, el volumen de la última hora y BTC;
  - los 33 elementos de velas del probador de App 1 (`signal_sweep.element_signals`, ajustes de fábrica), en 15 min y 1 h, cada uno en la vela en que se conoce.
    Desde la unión con el motor 7 de App 1 (25/11) son 35 (suma el esfuerzo con resultado y el medidor que gira), con
    las definiciones nuevas de los patrones, el rombo, las cajas, el cambio de carácter y el Lector VPA. Lo medido no
    anota con qué motor: los hallazgos medidos antes conservan los del motor 6, y el informe junta los dos.

  Todo sale de la historia pública: con la suite cerrada se mide al abrirla y da lo mismo. Lo anotado desde el 23/11 se arma al encenderse: unos 170 hallazgos y 270 controles, en cerca de una hora y primero los hallazgos. Si Bybit no da las 24 h, otra vez en 10 min; tras 12 intentos queda «sin datos». Nunca envía nada ni graba nada en vivo.
- **Datos** (`data/scanner/follow`, un miembro gzip por línea, como el registro del scanner):
  - `episodes/` (la foto al abrirse);
  - `index/` (lo medido, en corto);
  - `closed/` (lo medido completo de los hallazgos, con sus 48 h en velas de 15 min y sus elementos);
  - `state.json` y `follow.lock`.

  Medido en la copia: 7.3 KB por hallazgo medido, 1.4 KB por fila del índice y 0.8 KB por foto. Son unos 1.6 MB por día con unos 130 hallazgos y 192 controles. Sin comprimir y con la serie de 5 min eran 3.1. `SUITE_FOLLOW=0` lo apaga; sin esa variable vale `SUITE_SCANNER`.
- **Memoria:** en memoria queda la lista de los últimos 14 días, sin lo que solo usan el informe y el detalle. El informe lee del disco (hasta 90 días) y queda 2 min en memoria.
- **Rutas:**
  - `GET /api/follow/status`;
  - `/api/follow/episodes` (`?days` hasta 14, `kind`, `lista`, `startup`);
  - `/api/follow/episode/{id}`: un hallazgo medido sale del disco; uno abierto o un control se mide al pedirlo, con lo que va;
  - `/api/follow/report` (`?days` hasta 90, `?startup=1`).

  `/api/suite/status` trae `follow`.
- **Página:** el módulo "Seguimiento" (`FollowView.jsx`), desde "Seguimiento" en el panel del scanner o desde "Pestañas" → "Seguimiento · Abrir aquí".
  - **Hallazgos:** la lista (días, lista, en vivo o del arranque, o el control) con qué pasó, la carrera, lo de 4 h y 24 h, los elementos al hallazgo, el volumen y el costo. Uno abierto dice hace cuánto y, con el scanner encendido, cuántos ATR va a favor.
  - **El detalle** (un clic): sus 48 h en un gráfico propio, en ATR de 1 h desde el precio del hallazgo. Lleva:
    - las líneas de ±2 y ±3 ATR, y los puntos de la carrera y del movimiento importante;
    - el volumen, el OI, las cuentas en largo y BTC;
    - una fila por elemento: primero los que se encendieron cerca del hallazgo o antes del movimiento, y de ellos los que menos se encienden.

    Al pasar el mouse, cada vela. Debajo, las variables al hallazgo y los elementos de la hora antes a las 4 h después. "Abrir en el gráfico" abre la moneda en otra pestaña, como las del scanner.
  - **Informe:**
    - los bloques: en vivo por lista, del arranque y el control;
    - los ocho cortes del plan;
    - los elementos al hallazgo, con el reparto: cuántos pasan de ±2 errores contra lo que da el azar;
    - lo que se enciende antes del movimiento importante.

  El gráfico es del módulo (un canvas con los colores del estilo): no toca el gráfico de App 1.
- **Pruebas:**
  - `tests/follow_checks.py` (98), sin conexión, con un registro del scanner armado a mano y un Bybit falso. Cubre el lado, el hallazgo y lo que es el mismo, el arranque, el control, lo que espera, el reinicio, la medida a las 24 h, los reintentos, lo guardado, el informe y las rutas. Comprueba también que los elementos de App 1 no miran el futuro: lo conocido hasta una hora no cambia con las velas siguientes;
  - `web/tests/follow.test.mjs` (11): los textos y las cuentas del gráfico.
- **Probado en una copia aislada** (13300, sin scanner, sin grabar ni bot), con una copia del registro real del scanner y Bybit real, a 1366×768:
  - la lista, el detalle de uno medido y de uno abierto, y el informe;
  - el botón del panel del scanner y la fila de «Pestañas».

  Con la copia midiendo, la lista respondió en 55 a 300 ms. No se probó en Electron.
- **Falta** (pasos del plan):
  - el order flow del día siguiente para los hallazgos (hay que decidir el disco);
  - la historia del scanner de 2023 a 2026;
  - el procedimiento de compra.

## Central de estrategias en vivo (28/11)

**El Contexto OI en la central (04/12):** los bloques «oir», «oin» y «oil» de la cocina leen el OI de 5 minutos de
`oi_history`, que App 1 pone al día solo al arrancar su backend. `main.py` pone `kitchen.OI_LIVE = _kitchen_oi_live`:
pide a Bybit (`/v5/market/open-interest`, 5min, hasta 8 páginas de 200) el tramo que falta al final, desde el hilo de la
cocina, y lo guarda 60 s por moneda. Sin probar contra la red. Ver `1.Altagracia_Crypto_Backtester/Backtester/NOTAS_TECNICAS.md`,
«CONTEXTO OI».

Pedido del usuario (`docs/PLAN_CENTRAL_ESTRATEGIAS.md`, «Etapa 3 adelantada»): llevar la cocina de App 1 a la suite, con el servidor evaluando y la página dibujando, un solo motor, estrategias por moneda y por lista, las mismas filas de colores, una pestaña de semáforos y una semiautomática que vale hasta que él la quite. Pasos 1 a 4 (28/11) y el 5, la automática con la capa «Salida», el 02/12 (abajo, «La automática»).

**Ninguna estrategia ha pasado las tres fases del probador de App 1.** La semiautomática viene apagada, el origen `CENTRAL` viene bloqueado en el bot y nada se probó con dinero real ni contra Bybit.

### Estrategias y motor

- Las estrategias se guardan en `OrderFlowData/strategies/strategies.json` con `kitchen_store.py` de App 1 (importado sin copiarlo). `main.py` fija `ORDERFLOW_STRATEGIES` desde `orderflow_data`.
- El motor es `kitchen.py` de App 1. La suite enciende `kitchen.LIVE` (el order flow lee también los días de la nube y el PC) y baja `kitchen.FLOW_STALE_S` a 20 s.
- **Monedas con solo días en vivo** (28/11, pedido del usuario): con `LIVE`, una moneda sin almacén oficial (AVAX, BNB, INJ, KAS, LPT, ALGO, SHIB y MUBARAK, grabadas desde el 12/11) sirve para los bloques de order flow con `LIVE_MIN_DAYS` (3) días o más (`kitchen.store_info`).
  - Sus umbrales relativos salen de los días que haya, hasta 30, y piden 100 velas anteriores (`of_elements`): en 4h no marcan hasta tener unos 17 días completos.
  - La pestaña «Cocina» lo dice («el order flow sale de sus N días grabados en vivo») y los semáforos, en la nota de la fila («order flow con N días en vivo»).
  - Medido el 28/11 con los trades reales, solo leyendo, en 3 días: en 15m y 1h, AVAX, BNB e INJ marcan con los elementos relativos una parte de las velas parecida a la de BTC (mediana de 2.8 a 4.5 %; BTC, 4.2 y 2.8 %); en 4h, nada todavía.
- Detalle del motor: `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "COCINA DE ESTRATEGIAS (26/11/2026)", "En disco y en vivo (28/11)".

### Vigilante (`server/kitchen_watch.py`, paso 1)

Con la forma de `wise_smc_watch.py`. Solo registra.

- **Armar:** una versión exacta de una estrategia guardada, en un marco (1m a 4h), para una lista de monedas o para todas las de la suite (`"all"`: una moneda agregada entra sola). El id es `<estrategia>-v<versión>-<marco>`. Armar otra vez la misma cambia sus monedas: las que ya estaban conservan su fecha. Queda en `data/kitchen/armed.json`.
- **Cada vuelta:** 4 s después del cierre de la vela del marco más corto armado. Por cada estrategia y moneda cuya vela cerró:
  - pide las velas a Bybit: completas la primera vez y cada 6 horas (3 días en 1m, 10 en 5m, 30 en 15m, 60 en 1h y 200 en 4h); entre medio, las últimas 200. La vela en curso nunca se guarda;
  - corre `kitchen.status` en un hilo, a lo sumo 3 a la vez;
  - anota las señales de las velas que cerraron desde la revisión anterior.
- **Una señal:** clave `estrategia|versión|moneda|marco|vela|lado`. Va a `data/kitchen/signals/AAAA-MM-DD.jsonl` (día UTC en que se supo) con el cierre, el máximo, el mínimo y el ATR de su vela, su zona, `delay_ms`, `late` (velas de atraso), `gap` (falta alguna de las últimas 60 velas), `flow_late` y cuántos bloques no contaban.
- **Lo que no cuenta:**
  - lo anterior a armar;
  - tras un reinicio, lo que cerró con la suite apagada: una moneda empieza a contar cuando el proceso la ve;
  - una pausa corta del PC sí se recupera, hasta 12 velas, con `late` mayor que 0.
- **Esperas** (vuelve a mirar cada 4 s, sin anotar nada):
  - Bybit todavía no da la vela recién cerrada (hasta 60 s);
  - con bloques de order flow, el almacén en vivo no tiene la vela (`market_routes._store_until`). Pasados 170 s evalúa igual y marca `flow_late`.
- **Lo que en la cocina calcula el gráfico** (VWAP, interés abierto, CVD, delta y Swing): lo arma el servidor (abajo, «Las series del gráfico, en el servidor»). Si una serie no se pudo armar, el estado lo dice (`unavailable` con `why: "page"` y `page_errors`) y ese bloque no se cumple.
- **Quien escucha** (`listeners`): la señal se anota primero y después se llama a cada uno. Lo que devuelve queda en `data/kitchen/actions/AAAA-MM-DD.jsonl` y sale junto a la señal. Si uno falla, queda su error y la señal no se repite.
- Un solo proceso vigila por carpeta (`detector.lock`). `SUITE_KITCHEN=0` lo apaga; sin esa variable vale `SUITE_SWING`.
- **Costo:** cada evaluación tarda de 0.3 a 1.5 s de un hilo. Con muchas monedas en 1 minuto no alcanza: va bien para marcos de 15m en adelante, o pocas monedas en 1m.

| Ruta | Qué hace |
|---|---|
| `GET /api/central/status` | Si vigila, lo armado, la última vuelta, las señales de hoy y la carpeta de las estrategias. `sends: false` |
| `GET /api/central/armed`, `POST /api/central/arm`, `POST /api/central/disarm` | Lo armado; armar `{strategy, v, tf, symbols}`; desarmar `{id}` o `{all: true}` |
| `GET /api/central/state` | Los semáforos: una fila por estrategia, moneda y lado, lo más avanzado primero. Desde el 01/12 cada fila trae `trail`, sus últimas 60 velas capa por capa (ver "La tira de los Semáforos y el fucsia (01/12)") |
| `GET /api/central/candles/{symbol}?tf&n` | Las últimas `n` velas cerradas (5 a 300) de una moneda y marco, las que ya guarda el vigilante; solo si no las tiene las pide una vez a Bybit (01/12, el detalle de los Semáforos) |
| `GET /api/central/log?symbol&limit&day` | Las señales, las más nuevas primero, cada una con sus `actions` |
| `GET /api/kitchen/strategies` y demás | Las rutas de `kitchen_store` de App 1 |
| `GET /api/kitchen/catalog`, `POST /api/kitchen/evaluate/{symbol}` | El motor, para la pestaña «Cocina» |

### Las series del gráfico, en el servidor (`kitchen_page.py`, en App 1 desde el 29/11)

Pedido del usuario el mismo 28/11, tras ver el paso 1: el VWAP, el interés abierto, el CVD, el delta y el Swing «se usan en las estrategias» y tienen que estar.

> **Desde el 29/11** (etapa 1 de la cocina en el backtesting global de App 1; ver `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, «COCINA DE ESTRATEGIAS», «En el backtesting global»):
> - `kitchen_page.py` y `swing_rules.py` viven en `1.Altagracia_Crypto_Backtester/Backtester/backend`: el backtesting global arma con ellos la fase entera. La suite los importa sin copiarlos, como `kitchen.py`. `swing_watch.py` pone por su cuenta el backend de App 1 en la ruta antes de importar `swing_rules` (lo importan muchos módulos y pruebas sin pasar por `main.py`);
> - **el CVD y el OI acumulado, sin ventana** (decidido por el usuario): el CVD es la suma del delta de las últimas N velas (N, su reinicio, 100 de fábrica) y el OI acumulado, el cambio del OI en las últimas 1,000 velas. Ya no dependen de dónde empieza la ventana, en la página ni aquí. Lo de abajo que dice lo contrario es de antes;
> - **los ajustes viajan con cada versión** de la estrategia (los que lee: VWAP, flow del interés abierto, CVD, Swing y los del modal), y armarla los usa (`fromVersion` en lo armado). Las reglas del Swing de la versión van sobre las de la moneda (su filtro VWAP y sus zonas). Una versión guardada antes no los trae: van los del gráfico al armar, como antes;
> - **`SIGNAL_GAP` del motor pasó de 3 a 0:** dos señales del mismo lado ya pueden salir en velas seguidas, también en los semáforos y en la semiautomática (que igual pide no tener una posición ni una orden en la moneda).

- **Qué arma,** con las claves que la página manda al motor (`IndicatorManager.getKitchenSeries` de App 1):
  - `lines`: `vwap` y sus bandas `vwap_u1`…`vwap_l3`, con `vwap_calculator` de App 1, como `/api/vwap`;
  - `nums`: `oi_hist` (cambio por vela), `oi` (su suma) y `oi_flow` (OI menos su EMA 13, suavizado), con la cuenta de `OpenInterestIndicator` sobre el interés abierto de `/api/open-interest` (local + Bybit); `delta` (el volumen con el signo de la vela) y `cvd` (su suma, reiniciada cada `resetPeriod` velas);
  - `marks`: `swing`, las señales del Swing del servidor con las reglas de la moneda, en la vela con que se conocen.
- **Sobre qué velas:** las últimas 1,000 cerradas, lo recorrido de la cocina. El interés abierto, el flow y el CVD dependen de dónde empieza esa ventana, en la página y aquí.
- **Solo lo que la estrategia lee** (`needs`): una que no lee el interés abierto no lo pide a Bybit.
- **Ajustes:** al armar desde la pestaña «Cocina», la página manda los del gráfico (`getKitchenLiveSettings` de App 1): tipo de VWAP, hora de reinicio, periodo móvil, bandas y ancla; suavizado del flow; reinicio del CVD; y los del modal de SMC, Williams, VPA, Volumen de Respuesta y S&R. Quedan en lo armado (`page` y `settings`); cambiarlos en el gráfico después no cambia lo armado: se arma otra vez. Sin ellos van los de fábrica.
- **Cada fuente va aparte:** si una falla, su serie no va, el bloque sale como no disponible con el motivo en `page_errors`, y las demás siguen.
- **Diferencias con la página, a sabiendas:**
  - el delta es siempre el estimado de las velas. La página usa el real cuando todas las velas a la vista tienen su footprint; para el delta real están los bloques «Delta de la vela» y «CVD de N velas» de la cocina;
  - el Swing usa las reglas del servidor para la moneda, las mismas que dibuja el gráfico de la suite.
- **Costo:** un pedido a Bybit por moneda y vuelta para el interés abierto (queda en memoria 60 s) y, con el filtro VWAP del Swing encendido, las velas del VWAP.
- **Pruebas:** `server/tests/kitchen_page_checks.py` (33). `kitchen_page_parity.mjs` corre en node la función de la página con los indicadores de App 1 y compara el delta, el CVD, los tres modos del interés abierto, el VWAP y las marcas del Swing en tres casos (el interés abierto completo, tarde y con huecos, y anterior a la ventana). Con el vigilante, vela a vela: dos estrategias que leen esas series dan las señales del motor, y sin la fuente o con ella caída no dan ninguna.
- **Probado en vivo** el 28/11, en la copia aislada con Bybit real: una estrategia que lee las cinco series, armada en BTC y ETH en 1m y 15m, quedó sin bloques por contar y sin errores.

### Cocina en el gráfico (paso 2)

- El panel derecho del gráfico tiene dos pestañas: «Panel de trading» y «Cocina» (`sidePanel` en `suite_chart_<n>`). El panel de trading sigue montado.
- `KitchenLive.jsx` monta `KitchenPanel` de App 1 con `live`: le da las velas cerradas del marco a la vista (`MiniChart.getCandles` y `closedCandles`), la hora y lo que calculan los indicadores encendidos. En 1D, 1W y 1M dice que la cocina trabaja de 1m a 4h.
- Las filas bajo las velas salen por `getTradeBands`, como en App 1. La función que recibe el gráfico es siempre la misma (`getKitchenBands` con `kitchenOnRef`): en vivo el gráfico se redibuja con cada precio desde un dibujo ya armado, y una función nueva no la vería.
- Un clic en una vela la elige (`onPickCandle`), solo con la cocina a la vista y sin un análisis post-trade abierto.
- **Lo que pinta la cocina es el borrador,** con lo que calcula la página y solo con los indicadores encendidos. La señal la da el servidor con la versión guardada y sus propias series: pueden diferir si los ajustes del gráfico cambiaron después de armar, o si el gráfico usa el delta real.
- **Armar:** bajo cada estrategia guardada: versión, marco y monedas («solo esta», «todas las de la suite» o «una lista…»), con «Armar» y «Desarmar».

- **Lo resaltado, propio de cada estrategia (28/11, pedido del usuario):** con la pestaña «Cocina» a la vista, el gráfico numera lo resaltado de la estrategia que muestra la cocina, no la lista del análisis del trade. `KitchenLive` pasa `onLevelsKey` a `KitchenPanel`, y `ChartView` da esa lista a `MiniChart` (`levelsKey`) mientras `kitchenOn` y sin un análisis post-trade. Con «Ver su gráfico ↗», la pestaña de una estrategia guardada usa la de esa estrategia, la misma que en las demás pestañas (es por su id). Detalle en `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "COCINA DE ESTRATEGIAS", "Lo resaltado de cada estrategia y su gráfico en App 1 (28/11)". En la pantalla de la suite no se vio: se vio en App 1, con la misma pieza; la suite compila.

### Semáforos y avisos (paso 3)

> Desde el 29/11 el módulo se ve de otra manera (tablero en vivo con mapa de proximidad, estrategias como tarjetas y señales): ver "Bot, Journal y Semáforos (29/11)". Lo de abajo cuenta cómo nació; sus cuentas (`central.js`) siguen.

- Módulo «Semáforos» (`CentralView.jsx`): desde el menú «Pestañas» o «Ver semáforos» de la cocina. Lee el servidor cada 5 s.
- Tres luces por fila, por etapas y sin porcentajes (`central.js`):
  - contexto: se cumple (hace cuántas velas) o no;
  - zona: lejos, cerca o tocando, con la distancia en ATR;
  - gatillo: «paso k de n», las velas que le quedan de plazo y «a punto»; con señal, «señal de largo».
- La nota dice lo que no cuenta en vivo, lo que se espera y los errores. Un clic en la moneda la abre en el gráfico, en su marco.
- **Un gráfico por estrategia** (28/11, pedido del usuario):
  - `openStrategyTab(moneda, marco, id, versión)` de `tabs.js` abre la primera pestaña libre de la 2 a la 5 con `?modulo=chart&moneda=&marco=&estrategia=&version=` (`URL_STRATEGY`); sin libre, `CentralView` lo abre en la misma con `onOpenChart(moneda, marco, { id, v })`;
  - `ChartView` guarda cuál es (`strategyView`, en `suite_chart_<n>`), lee esa versión de `/api/kitchen/strategies` (`strategyDoc`), abre la cocina y, recién pedida, enciende sus indicadores (`strategyIndicators` de App 1): en las pestañas 2 a 5 quedan solo esos; en la 1 se suman;
  - `KitchenLive` pasa a `KitchenPanel` `scope` (`<id>v<versión>`) y `preset`: el borrador va en `kitchen_draft_v1_<moneda>|<scope>` y arranca con esa versión. «Soltar» vuelve al borrador de la moneda.
- **Cuánto lleva cada paso** (28/11): cada paso de `side_now` trae `have`, `need`, `of` y `win`. `stepPart` (`central.js`) lo dice, y un paso a medias va claro en el semáforo. Hallado al revisar por qué no se encendían las luces del usuario: no había error, sus estrategias estaban lejos de su zona.
- **Monedas a elegir, explicaciones y EMA** (28/11, tras la prueba del usuario):
  - `CoinPicker.jsx`: al armar, «elegir monedas…» abre casillas con las monedas de la suite y las de las listas del scanner (En juego, Tendencia con fuerza y Rápidos) que no están en ella (`coinGroups` y `toggleCoin` en `central.js`, hasta 60). Lo usan `CentralView` y `KitchenLive`, en lugar de la lista escrita. El servidor ya aceptaba una lista;
  - una moneda del scanner no se graba: sus bloques de order flow salen como no disponibles;
  - «Qué significa cada cosa», arriba del módulo: guardar, armar, desarmar, ticket y semiautomática;
  - `zoneLight` conoce la zona que pide salir de ella (`rel` = out): lleno al salir, claro mientras sigue dentro;
  - el indicador EMA de App 1 está en el gráfico (con su modal) y en la Watchlist.
- **Semáforo de cuadros** (28/11, pedido del usuario): la tabla va con una fila por estrategia y moneda (`groupRows`) y, por lado, una pila de cuadros (`Semaphore`, de `semaphoreCells`): el triángulo de la señal, el contexto, la zona y un cuadro por paso, con los `TONES` de la cocina de App 1. Lleno, claro (cerca, a medias, «a punto» o el paso que se espera) o vacío. `rowSummary` da el texto de cada lado. Los estilos van en la pieza: no hay CSS nuevo.
- **«Estrategias guardadas»** (28/11, tras la prueba del usuario: una guardada no aparecía): los semáforos muestran solo lo armado, y guardar no arma. La sección lista todas las guardadas (`savedWithArmed`), primero las que están sin armar, con «Armar» (versión, marco, y su moneda o todas las de la suite). Armada desde aquí no lleva los ajustes del gráfico: van los de fábrica, o los que ya tenía.
- «Señales recientes» dice qué se hizo con cada una (`actionText`).
- **Avisos de Windows** (`centralNotifications.js`): cada señal nueva, solo en la pestaña 1; lo anterior a abrir la página no avisa.
- **Celular:** con la puerta móvil encendida, cada señal va por `MOBILE_EVENTS.notify` (evento `signal`).

### Semiautomática (`server/kitchen_auto.py`, paso 4)

- **Ticket:** uno por estrategia armada y moneda, en `data/kitchen/auto.json`: lados (los dos, solo largos o solo cortos), tamaño (por riesgo o monto fijo) y salida (stop en ATR, detrás de la vela, en la zona o, desde el 28/11, en el swing anterior; aire en ATR; objetivo en R), con los rangos de la capa «Salida» de la cocina. El stop en la zona o en el swing tiene un tope de 5 ATR desde el 02/12 (`kitchen.EXIT_CAP`): más lejos, va en ATR; el ticket no lo pide. Un ticket nuevo parte de la salida de la estrategia guardada. **No vence:** vale hasta que se quita.
- **La orden:** a mercado, con el precio del momento, por `bot_routes.trade_payload` (la misma validación del panel) y `/api/trade/manual` del bot. Lleva `origin: "CENTRAL"`, `pattern` (la estrategia y su versión) y `client_key` (la clave de la señal). La cuenta es `kitchen.signal_plan` de App 1.
- **El riesgo incluye las comisiones (02/12, pedido del usuario):** con el tamaño por riesgo, lo que arriesga el ticket incluye la comisión taker de entrada y la de salida en el stop (`signal_plan(..., fee=TAKER_FEE)`, 0.055% por lado), como en las alertas del bot. Antes era solo de precio: en Demo, dos stops con 10 USDT de riesgo costaron 13.16 y 14.97. El deslizamiento sigue fuera. Las acciones van al simulador sin comisión. La cocina de App 1 y el backtesting global no cambian (`fee` es 0 de fábrica).
- **Frenos:** el interruptor general y el del ticket; largo y corto en la misma vela, que no abren ninguno (desde el 02/12, decisión del usuario, como la cocina y el backtesting global; la señal trae `both` del vigilante); el lado; la cuenta Real activa en el bot sin el permiso de Real (desde el 02/12, ver «Demo o Real»); la señal tarde (una vela o más, o más de 90 s tras el cierre), con hueco, con el order flow atrasado o con bloques que no cuentan; el precio a más de 0.5 ATR del cierre; una posición o una orden en la moneda; el bot en pausa o sin responder; el tope de órdenes por día (5; cuentan las enviadas y las de resultado desconocido).
- **Lo que queda anotado** (`kind: "auto"`): `sent` con la orden de Bybit, `skipped` con el motivo, `failed` (el bot dijo que no) o `unknown` (sin respuesta: no se reintenta).
- **Palabra:** encender y dejar un ticket listo piden `"confirm": "ARMAR_SEMIAUTOMATICA"`. Apagar, quitar un ticket y «Desarmar todo» no.
- **En el bot:** el origen `CENTRAL` viene bloqueado (403) y se permite en Bot > «Configuración y riesgo» > orígenes. Exige stop y objetivo, no ejecuta dos veces la misma `client_key` y no entra con una posición abierta en la moneda. El trade queda en el journal con origen `CENTRAL · ESTRATEGIA` y la estrategia con su versión. Ver `10.TradingBotDesktop/CLAUDE.md`, "Origen CENTRAL".
- Un `auto.json` ilegible deja todo apagado.

| Ruta | Qué hace |
|---|---|
| `GET /api/central/auto` | Configuración, tickets y órdenes de hoy |
| `POST /api/central/auto/config` | `enabled`, `max_per_day` (1 a 50), `late_s` (10 a 600), `max_move_atr` (0.05 a 3) y `real` (02/12: permitirlo pide `"confirm": "OPERAR_EN_REAL"`) |
| `POST /api/central/auto/ticket`, `/ticket/off` | Deja listo o quita un ticket |
| `POST /api/central/auto/off` | Apaga el interruptor general, cada ticket y cada automática, y quita el permiso de Real |
| `POST /api/central/auto/strategy` | La automática de una estrategia armada (02/12, abajo) |

### La automática (paso 5, 02/12)

Pedido del usuario: seguir el plan desde donde iba. El paso que seguía sin esperar una decisión suya era este. Ese día ya operaba en Demo con la semiautomática, con las estrategias de las pruebas de App 1 (T04 a T08), con 29 tickets copiados a mano de la salida de cada una, uno por moneda. T05 no tenía ninguno, así que solo avisaba.

- **Un interruptor por estrategia armada** (`automatic` en `auto.json`, por id de lo armado): cada señal, en cualquiera de sus monedas (también las que entran con «todas las de la suite»), sale con la capa «Salida» de esa versión exacta (`KitchenAuto.exit_of`: el documento guardado, por `kitchen.clean_exit`). Es la misma salida que juzga el backtesting global, con su tope del stop (`maxAtr`) y su tamaño.
- **Un ticket manda en su moneda:** con su propia salida, o apagado, sin orden ahí. Sin ticket ni automática, la señal solo se registra, como antes.
- **Lo demás, de la semiautomática:**
  - el interruptor general («Semiautomática»);
  - los frenos y el tope de órdenes por día, compartido;
  - el riesgo con las dos comisiones;
  - el origen `CENTRAL` y la clave de la señal.

  Cada acción lleva `via`: `auto` o `ticket`.
- **Solo con una cuenta de práctica:** Demo o testnet de Bybit; paper de Alpaca en acciones con el bot. Esa mañana era `AUTO_REAL = False`, fijo en el código y solo para la automática. Desde la tarde lo decide el permiso de Real del tablero, también para el ticket: ver «Demo o Real (02/12)».
- **Encenderla pide `"confirm": "ARMAR_AUTOMATICA"`;** apagarla, no. Desarmar la estrategia se la lleva (`prune`), y «Apagar todo» la apaga. Armar otra versión es otro id: la automática no pasa sola a la nueva.
- **Largo y corto en la misma vela** (también con ticket): el vigilante marca las dos señales (`both` en la señal) y ninguna abre: «señal de largo y de corto en la misma vela: no abrió ninguna». Antes la semiautomática abría el largo (va primero) y el corto se frenaba por la posición. Es lo que hacen el backtesting global (H19) y la cocina de App 1 desde la tanda 4 de las pruebas. En los registros del usuario del 01 y el 02/12 no hubo ninguna vela así.
- **En la página:**
  - «Estrategias»: el paso 5 del panel de armar, «Automática», con la salida en palabras y su confirmación (`confirmAutomatic`). La automática y el ticket en todas sus monedas se excluyen: con uno, el otro se apaga;
  - en la tarjeta de cada estrategia, «automática · su salida»;
  - en el tablero, «automática» en la columna del ticket, el detalle del mapa, «Si se da», la tarjeta «Semiautomática» («N estrategias en automática») y «Apagar todo»;
  - en las señales, «ORDEN ENVIADA · … · automática». Desde aquí, la cantidad va con 6 cifras significativas, también la de un ticket: antes salía con todos los decimales de la cuenta (0.04658281759499622).

**Decidido por mí, por confirmar con el usuario:** solo en Demo (desde la tarde, salvo con el permiso de Real); un ticket manda sobre la automática en su moneda; en el panel, automática o ticket en todas; la automática cuelga del interruptor general.

**Visto en pantalla** el 02/12 en una copia aislada: servidor en 13400 con carpetas temporales y una copia de las estrategias del usuario, un bot falso que dice «Demo» (o «Real» a pedido) y velas reales de Bybit, a 1366×768.
- En «Estrategias»: el paso 5 al cambiar lo armado de T08, «Lo que va a pasar», su confirmación, el aviso y la etiqueta en la tarjeta; T05, sin tickets, sigue en «solo avisa».
- En el tablero: «N estrategias en automática» y el detalle del mapa («Automática: si llega la señal, sale sola…»).
- Dos estrategias de prueba en 1 minuto, en automática:
  - con «Demo», dos señales reales (SOL y ETH) salieron solas al bot falso, a mercado, con el stop a 2 ATR, el objetivo a 2.5R y 10 USDT de riesgo con las comisiones (59.33 SOL);
  - con «Real», la de DOGE solo avisó;
  - la que da largo y corto a la vez anotó las dos señales sin abrir ninguna.

Así se lee en «Señales».

**Sin ver:** Electron, los estilos oscuros, una acción en automática (solo con las pruebas) y nada contra el bot real.

**Pruebas:**
- `kitchen_auto_checks.py` (80, desde 48): cada camino y sus frenos, la cuenta Demo, acciones con el bot y con el simulador, el archivo, las rutas y, de punta a punta con el vigilante, la automática en dos monedas con la salida de su versión, y una estrategia de largo y corto a la vez que no abre nada;
- `central_stock_checks.py` (22) y la de punta a punta de `kitchen_auto_checks.py` usan ahora el volumen alto «a favor» (el lado es el color de la vela): sin dirección, daba largo y corto en cada vela;
- `central.test.mjs` (15) y `centralboard.test.mjs` (14).

### Demo o Real (02/12)

Pedido del usuario, ya con la automática hecha y la semiautomática abriendo posiciones en Demo: «dejemos hecho todo lo de hacer los trades automáticos en cuenta real. Quiero poder simplemente cambiar fácilmente de demo a real en un futuro, que no tengamos que codificar nuevamente».

- **El permiso** (`real` en la configuración de `auto.json`, apagado de fábrica):
  - sin él, la central (tickets y automática) solo envía con una cuenta de práctica activa en el bot: Demo o testnet de Bybit, según `/api/status` del bot (`mode`, o el de `account`), y paper de Alpaca en acciones con el bot (`/api/stocks/status`; al simulador va sin preguntar);
  - con la cuenta Real activa, o si el bot no dice cuál es, la señal solo avisa: «la cuenta activa del bot es Real y la central solo opera en Demo: Real se permite en el tablero»;
  - con el permiso, envía a la cuenta activa, sea cual sea.
- **Reemplaza** el `AUTO_REAL = False` de esa mañana, fijo en el código y solo para la automática: el ticket enviaba con cualquier cuenta. Ahora el ticket también queda bajo el permiso (decidido por mí, por confirmar): pasar el bot a la cuenta Real para operar a mano no hace salir solos los tickets.
- **Encenderlo pide `"confirm": "OPERAR_EN_REAL"`** en `/api/central/auto/config` (no vale la palabra de la semiautomática); quitarlo, no. «Apagar todo» también lo quita. Un `auto.json` de antes, sin el campo, queda sin el permiso.
- **Pasar a Real, el día que se quiera:**
  1. agregar la cuenta Real en Bot › Configuración › Cuentas (nombre, API key y secret con permiso de órdenes, sin «Demo»);
  2. activarla con «Usar esta…» (`CAMBIAR_CUENTA`);
  3. permitir Real en el tablero de los Semáforos, con el enlace de la tarjeta «Semiautomática».

  Volver a Demo es activar la Demo. Las estrategias, lo armado, los tickets y la automática no se tocan. La configuración de cada moneda, las direcciones, los orígenes (`CENTRAL`), la pausa y el riesgo diario son del bot y valen para la cuenta activa. El bot fija el apalancamiento de cada moneda en la cuenta nueva con su primera orden, y aprende solo el modo de posición (one-way o hedge).
- **En la página:**
  - en la tarjeta «Semiautomática», junto al tope, un enlace con el permiso y la cuenta activa (`central.realLink`): «solo Demo», «cuenta Real: solo avisa» (ámbar), «Real permitido» (ámbar) u «operando en Real» (rojo). Un clic quita el permiso, o pide confirmarlo con la cuenta activa, «Solo Demo → Demo o Real», cómo pasar a Real y volver, los topes que siguen (el de la central, una posición por moneda y el riesgo diario del bot) y el origen `CENTRAL` si el bot lo bloquea;
  - la regla de la cuenta (`central.accountRule`) en lo que va a pasar al armar, en el ticket, en la automática y al encender la semiautomática. El detalle del mapa dice además si la cuenta Real activa frena la orden;
  - en «Señales», ese motivo va como «SOLO AVISÓ»: es la regla, no un freno.
- **Las monedas que el bot no opera:** el bot rechaza la orden de una moneda que no tiene configurada (404), o que tiene «Desactivada» o solo el otro lado (403).
  - Ese día, 14 de los 29 tickets del usuario eran de 13 monedas sin configurar. Con su visto bueno se agregaron al bot, con 10 USDT, 1 %, 2 %, 10x y «Ambos lados»: AAVE, ACE, ALGO, APE, EUL, FIGHT, HYPER, LPT, MEME, RARE, SHIB1000, TRB y VANA.
  - El tablero avisa las monedas con un ticket listo, o de una estrategia en automática, que el bot no opera (`central.botGaps`, con `/api/bot/config` y `/api/bot/directions` cada 15 s). El panel de armar avisa las de lo que se arma con ticket o en automática (`chosenGaps`).
  - «Agregarlas al bot…» (`CentralParts.addCoinsToBot`) agrega las que faltan con 10 USDT, 1 %, 2 % y 10x y les da «Ambos lados» (a las que ya estaban, solo eso), con su confirmación y la palabra `CAMBIAR_CONFIG`. El riesgo, el stop y el objetivo de la moneda en el bot no cuentan para la central: cada orden lleva los suyos. Son para las alertas de otras apps.
  - Las acciones no cuentan: van al simulador o a Alpaca.
  - Quedan sin configurar ANIME, BARD, BNB, BTW, SAHARA y WLFI: armadas sin ticket, solo avisan.
- **Antes de Real, revisar** el riesgo diario del bot (20,000 USDT el 02/12; se cambia en Bot › Configuración › Riesgo) y el tope de órdenes por día de la central.

**Visto en pantalla** el 02/12 en la copia aislada: servidor 13400 y un bot falso con su cuenta Demo o Real, sus monedas y sus direcciones, con velas reales de Bybit y la página a 1366×768.
- El enlace en sus cuatro estados, la confirmación (con «REAL · Real prueba») y quitar el permiso con un clic.
- Con la cuenta Real activa y el permiso, cinco señales de 1 minuto salieron solas al bot falso (SOL, ETH y DOGE). Al quitarlo, a las 19:15:07, la siguiente (ETH, 19:15:08) solo avisó, y así se lee en «Señales».
- El aviso del tablero con ADA (desactivada) y DOGE (sin configurar): «Agregarlas al bot…» agregó DOGE con 10x, les dio «Ambos lados» a las dos y el aviso se fue. En el panel de armar, el aviso con las 16 monedas de la suite que el bot falso no tenía.

**Sin ver:** una cuenta Real de verdad y Bybit real, el bot real con este código, Electron y los estilos oscuros. El texto del freno se acortó después de verlo («Real se permite en el tablero»).

**Pruebas:**
- `kitchen_auto_checks.py` suma 8 (89 con la de la misma vela que trajo main): el ticket y la automática frenados con la cuenta Real sin el permiso y enviados con él (también una acción a Alpaca live), el permiso solo true o false, su palabra en la ruta, quitarlo sin palabra y «Apagar todo»;
- `central.test.mjs` suma 2 (17): la regla, el enlace y las monedas del bot;
- `centralboard.test.mjs` (14), al día.

### Pruebas y lo visto

- `server/tests/kitchen_checks.py` (45; 54 desde el 01/12, con la tira y la ruta de las velas): armar; vela a vela anota las señales que el motor da de una sola vez; cada señal una vez; nada anterior a armar; el reinicio; la pausa corta; Bybit sin la vela; `"all"` y la moneda que llega; lo de la página y el order flow; quien escucha; el archivo dañado; el candado y las rutas.
- `server/tests/kitchen_auto_checks.py` (46), contra un bot falso: de fábrica apagado, la orden con su stop y su objetivo, cada freno, lo que contesta el bot, de punta a punta con el vigilante (nunca dos veces la misma señal, el tope del día), el ticket que no vence y las rutas.
- `web/tests/central.test.mjs` (9; 14 al 29/11).
- **Visto en pantalla** el 28/11, en una copia aislada (servidor 13400, página 13401, carpetas temporales, sin grabar ni bot), con velas reales de Bybit, a 1366×768:
  - los semáforos de BTC, ETH y SOL en 1 minuto, cambiando con cada vela, y una señal real de ETH anotada 5.0 s después del cierre;
  - la pestaña «Cocina» con sus fichas, la estrategia guardada abierta desde el disco (51 señales en BTC 15m), las filas bajo las velas con sus EMA y la vela elegida con un clic;
  - el editor del ticket y «Encender…», con sus confirmaciones, y el ticket «listo» en su fila.
- **Hallado al verlo y corregido:** las filas no se dibujaban en vivo (el gráfico seguía con la función del primer dibujo).
- **Sin ver en pantalla:** «Armar» desde la pestaña (se armó por la ruta), una orden de la semiautomática (no había bot), el aviso de Windows, el celular, los estilos oscuros y Electron. Tampoco una estrategia de order flow evaluada por el vigilante con el almacén real: la copia aislada no lo tenía (el order flow en vivo se midió aparte, leyendo el almacén).

## Bot, Journal y Semáforos (29/11)

**Pedido del usuario:** el bot, el journal y los semáforos le parecían «rudimentarios y poco intuitivos» y la experiencia «tediosa y confusa». Pidió un concepto profesional con imágenes, con la inspiración visual (solo eso, nada de IA) de TradeZella, TraderMake.money, TraderSync, Tradervue y Trademetria. El concepto, en un lienzo con 8 pantallas (https://claude.ai/artifact/VgikvEUC2YZdfGfNRCkjQD), se construyó después en cuatro fases, cada una probada antes de la siguiente.

- **Fase 1, la barra común y las piezas** (`SuiteShell.jsx`, `ux.css`, `uxTheme.js`, `ux.js`, `uxParts.jsx`, `uxIcons.jsx`, `uxDialogs.jsx`, `botPulse.js`):
  - arriba, en el Bot, el Journal y los Semáforos: los módulos (Gráfico, Watchlist, Semáforos, Journal, Bot y «Más»: Mapa, Monedas y Seguimiento), la cuenta activa en amarillo (DEMO) o rojo (REAL), que lleva a las cuentas, el P&L abierto y el de hoy, la salud del bot, de Bybit y de los datos, «Pausar» o «Reanudar», Pestañas y Estilo;
  - debajo, las pestañas del módulo, una frase de lo que se ve y la fecha;
  - los colores salen del estilo elegido de App 1 (variables `--ux-*`), también Oscuro, Personalizado y Muhammad; con el Clásico, los de Nítido;
  - confirmaciones propias (`confirmAction`, `askText`): título, la cuenta, antes → después y lo que va a pasar; y avisos abajo a la derecha (`notify`). Las palabras del servidor son las de siempre;
  - el gráfico, la Watchlist, el Mapa, Monedas y Seguimiento no cambian.
- **Fase 2, el Bot** (`BotCabin.jsx`, `BotActivity.jsx`, `BotConfig.jsx`, `botCabin.js`; `BotView.jsx` se quitó):
  - **Cabina:** la cuenta con su patrimonio, el P&L abierto, lo realizado hoy, el riesgo del día y el estado del bot; cada posición con una barra del stop al objetivo y el precio de ahora; «SIN STOP» arriba y en rojo, con «Poner SL…»; mover el SL o el TP, quitar el TP, cerrar y cancelar, con las rutas de siempre (`runPositionAction` de `botBook.js` acepta la confirmación nueva; el gráfico y el panel siguen con la suya); las órdenes pendientes, la actividad y los orígenes;
  - **Actividad:** órdenes, cierres, alertas y avisos en palabras, con filtros y búsqueda (desde el mismo 29/11, de 4 horas a 6 meses o todo el historial: ver "Actividad del Bot hasta todo el historial, y el clic del mapa (29/11)");
  - **Configuración:** secciones (Riesgo, Orígenes, Monedas, Cuentas, Celulares y Ejecución) con su resumen; las monedas en una tabla con un editor al costado que dice «Vas a cambiar».
- **Fase 3, el Journal, ahora un módulo propio** (antes, Bot › Journal; `JournalView.jsx`, `JournalSummary.jsx`, `JournalTrades.jsx`, `JournalParts.jsx`, `journalView.js`):
  - **Resumen:** seis cifras, el P&L acumulado y por día (en USDT o en R) con la mayor caída, el calendario del mes, por origen, por moneda y la distribución de R;
  - **Trades:** la lista por día con filtros y búsqueda, y una hoja al costado con Resumen, Imágenes, Regla del laboratorio, Medidas y Notas;
  - **Días:** el calendario grande y la tabla por día. **Informes:** ganadoras contra perdedoras y el dashboard de App 1 (Monte Carlo y «Exportar a Excel» incluidos);
  - el periodo (este mes, el anterior, de 7 a 365 días) y los filtros valen para las cuatro. «Ver en el gráfico», el análisis post-trade y «Volver al journal» siguen.
- **Fase 4, los Semáforos** (`CentralView.jsx`, `CentralStrategies.jsx`, `CentralParts.jsx`, `centralBoard.js`):
  - **Tablero en vivo:**
    - arriba, el vigilante (su última vuelta y la próxima), las señales de hoy (enviadas, solo avisaron, frenadas o con problema), lo que hay ahora (señal, a punto, en marcha, esperando) y la semiautomática con su interruptor, su tope por día, «Apagar todo» y si el bot permite el origen CENTRAL;
    - el **mapa de proximidad:** una fila por estrategia armada y una columna por moneda, con la etapa más avanzada de sus dos lados (señal, a punto, paso k/n, en la zona, cerca, contexto, lejos, sin datos, o «leyendo…» mientras el servidor lee los trades de un bloque de order flow). Un clic abre su gráfico con la cocina en esa estrategia;
    - **lo más cerca de una señal:** las filas por etapa con una luz por capa y su nombre (contexto, zona con su distancia, los pasos del gatillo y la señal), «cómo va» en palabras y el ticket; «Esperando» va plegado salvo que sea lo único. El menú «⋯» abre su gráfico y pone, edita, apaga, enciende o quita el ticket (en un cajón al costado);
    - a la derecha, las señales de hoy con lo que se hizo con cada una (orden enviada con su cantidad, stop y objetivo; solo avisó; frenada y por qué; sin confirmar; rechazada) y los próximos cierres de cada marco armado;
    - filtros de marco y moneda, «Solo lo cercano» y «¿Qué es armar, ticket y semiautomática?».
  - **Estrategias:** las guardadas como tarjetas (su frase, lo armado y desde cuándo, sus tickets y sus señales de 7 días), con «Ver en la Cocina ↗», «Armar…», «Cambiar lo armado…» y «Desarmar». El panel de armar va en pasos (versión, marco, monedas, ajustes y un ticket opcional) y dice «Lo que va a pasar»:
    - cambiar la versión o el marco de lo armado ofrece reemplazarlo (se desarma lo de antes y se van sus tickets) o armarla además;
    - un ticket nuevo parte de la salida guardada y de los lados de la estrategia; con varias monedas deja uno en cada una;
    - armada desde aquí, una estrategia usa los ajustes de fábrica del gráfico, o los que ya tenía. Para los del gráfico se arma desde la pestaña «Cocina», como antes, y el panel lo dice.
  - **Señales:** las de los últimos 8 días (los archivos del servidor por día), con filtros por moneda, estrategia y lo que se hizo.
  - «Nueva en la Cocina» abre el gráfico con la pestaña «Cocina» (`focusSymbol.kitchen` en `ChartView.jsx`; nada más del gráfico cambia).
  - Lo que el servidor escribe sin tildes («la senal llego tarde») se muestra con ellas (`whyText`), y un precio con los decimales que trae (`naturalPrice`).
- **Sin cambios en el servidor ni en el bot:** las rutas, las palabras de confirmación y los frenos son los de siempre.
- **Pruebas:** `ux.test.mjs` (10), `botcabin.test.mjs` (9), `journalview.test.mjs` (7) y `centralboard.test.mjs` (13). Las 14 de la página pasan (128) y la página se arma.
- **Visto en pantalla** en una copia aislada (servidor 13400 con datos temporales y la central encendida, página 13401 y un bot falso en 5400, con velas reales de Bybit), a 1366×768, en Nítido y en Oscuro:
  - fase 1: la barra, «Más», la cuenta, Pestañas y pausar y reanudar;
  - fase 2: poner un SL (con su validación), cerrar, cancelar, quitar el TP, cambiar el riesgo y el apalancamiento, un origen y renombrar una cuenta;
  - fase 3: las cuatro pestañas, una nota, una imagen borrada, la lectura de la regla y las medidas;
  - fase 4: dos estrategias de la carpeta armadas desde «Estrategias» (una en BTC, ETH y SOL en 5m; otra en las 20 de la suite en 1m, con 20 tickets listos), el tablero con sus filas reales, un ticket apagado desde el cajón, «Cambiar lo armado» de 5m a 15m (reemplazó lo de antes), la ayuda, encender la semiautomática (cancelado), «Solo lo cercano», «Ver en la Cocina ↗» (abrió la pestaña 2 con la cocina en esa estrategia) y «Nueva en la Cocina». Las señales de la prueba se escribieron a mano en la carpeta temporal.
- **Hallado al probar y corregido:** con React en modo estricto el tablero quedaba en «Leyendo…» (una marca de montaje que no volvía a encenderse); una estrategia con un bloque de order flow salía «sin datos» mientras el servidor leía sus trades (ahora «leyendo…»); una zona fija de otra moneda daba distancias de miles de ATR (ahora «más de 99 ATR»).
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad, una señal real llegando mientras se mira, la semiautomática encendida enviando una orden, y nada contra el bot real ni Bybit.

## Watchlist y Semáforos como mapa (29/11)

**Pedido del usuario:** para la Watchlist, el menú del Bot (la barra común), un panel lateral más amable y prototipos con ideas para que sea «más armoniosa y bonita visualmente». En el lienzo de prototipos (https://claude.ai/artifact/ETaoWvfHUuPUEPZ1QS9sGD) eligió un híbrido de las tarjetas y el mapa de calor (cada cuadro con la línea de la tarjeta), el panel con Mercado, Scanner y Detectores, y el detalle de la moneda elegida a la derecha. Propuso además un mapa igual para los Semáforos, que muestre qué tan lista está cada estrategia: «muestra cuando se va a dar un movimiento, no cuando ya ocurrió». Aprobó los dos prototipos con un cambio para los Semáforos: «tonos de verdes, amarillos y blancos. El concepto es el de un semáforo real donde el rojo lo reemplaza el blanco». Pidió construirlos por fases.

### Fase 1: la Watchlist

- **Barra común** (`SuiteShell.jsx`, que suma `tools` y `clock`): las pestañas «Mapa» (de fábrica) y «Gráficos» (la cuadrícula de siempre, que se arma la primera vez que se abre y después queda armada), sus controles junto a las pestañas, «Monedas ▾» (Mis monedas, una lista del scanner con cuántas, y las fijadas), «+ Moneda» e «Indicadores» (en Gráficos).
- **El mapa** (`WatchMap.jsx`, cuentas en `watchMap.js`):
  - un cuadro por moneda; el color dice el cambio de 24 h, con la misma escala para todas: 6 escalones por lado (hasta 0.5, 1.5, 3, 6, 10 % y más), con los colores de subida y bajada del estilo y un texto de contraste 4.5 o más;
  - dentro, la línea de 24 h (un cierre cada 30 min y el precio de ahora), con la escala de cada moneda (franja del ±1 % y raya del precio de hace 24 h) o una común (la de la mayoría: un pump no aplasta a las demás);
  - por el cambio o en el orden de la lista; un punto azul para tus monedas y verde para las del scanner;
  - un clic la abre en el gráfico de otra pestaña, siempre la misma, y la muestra en el panel (antes del cambio del mismo 29/11, un clic la elegía y el doble clic la abría: ver "Actividad del Bot hasta todo el historial, y el clic del mapa (29/11)").
- **Servidor** (`server/watch_map.py`, `GET /api/watch/map?symbols=`): precio, cambio, volumen, funding e interés abierto de los tickers (los del scanner si tienen menos de 90 s; si no, un pedido propio, guardado 15 s) y la línea de 24 h con las velas de 15m de Bybit, pedidas una vez por vela cerrada. A lo sumo 80 monedas; espera 4 s, y lo que falta llega en el pedido siguiente (`pending`). Una moneda que falla se vuelve a pedir al minuto.
- **El panel lateral** (`WatchSide.jsx`), que se oculta y se recuerda por pestaña:
  - arriba, la moneda elegida: precio, cambio, su línea grande, volumen, funding, interés abierto, rango de 24 h, por qué está en el scanner y su costo, y «Abrir en el gráfico», «Fijar» y «Agregar a la suite»;
  - **Mercado:** la lectura del scanner y seis cifras (BTC con su línea, volatilidad, amplitud, movimiento propio, dispersión, y funding e interés abierto);
  - **Scanner** (`ScannerPanel.jsx`, rehecho con el estilo nuevo y la misma lógica): el estado, las listas con su cuenta, una fila por moneda con su porqué y su costo en R, el detalle de cada una, las entradas y salidas de hoy y los ajustes;
  - **Detectores:** el Swing del servidor, los sabios y SMC, DX y las reglas en vivo, cada uno en una tarjeta con su estado, su interruptor y sus últimas anotaciones (lo que antes estaba en el panel largo).
- Las fijadas se ven siempre. La cuadrícula de gráficos (marco, días, columnas, indicadores y orden) no cambió.

### Fase 2: los Semáforos

> Desde el 01/12 cada cuadro lleva la tira de su estrategia en lugar de la línea de 24 h de la moneda, el detalle trae las velas de su marco, y el amarillo pasó a fucsia, con el «verde semáforo»: ver "La tira de los Semáforos y el fucsia (01/12)". Lo de abajo es como se construyó el 29/11.

- **Vista «Mapa»** del Tablero en vivo, de fábrica (`CentralView.jsx`); «Lista por etapa» es la de antes. Se elige junto a las pestañas y se recuerda por pestaña (`suite_central_view_<n>`).
- **Un cuadro por moneda** (con su estrategia más lista y «+N» si hay otras armadas ahí) o **uno por estrategia y moneda** (`suite_central_by_<n>`). Lo más listo primero; con el mismo estado, más pasos cumplidos, la zona más cerca y lo que cierra antes (`semTiles` de `semMap.js`).
- **El color, como un semáforo** (`semPalette`, variables `--sem-*` de `uxTheme.js`):
  - **verde,** en el orden del usuario (con alerta, muy cerca de una y con la alerta ya activada): «señal ahora» (el más fuerte, con un pulso suave), «a punto» (le falta el último paso) y «señal hace N velas» (el más claro: una señal en sus últimas 10 velas, como decidió el usuario). Una señal reciente no tapa a lo que está a punto: en el mismo cuadro, la estrategia a punto va al frente;
  - **amarillo,** de menos a más: con su contexto, cerca de la zona, en la zona y con pasos del gatillo («paso k de n»);
  - **blanco:** quieta (lejos de su zona o sin su contexto); con borde punteado, «leyendo…», «sin datos» y «esperando» (la primera revisión);
  - el verde es el de subida del estilo (el de la Watchlist) y el amarillo, el de la divergencia llevado al de un semáforo (`#FBBD04` en Nítido). Cada estado lleva un texto de contraste 4.5 o más, en Nítido, Oscuro y Muhammad.
- **Cada cuadro:** la moneda, su estado, la estrategia con su lado y su marco, la línea de 24 h de la moneda (de `/api/watch/map`) con la franja de la zona más cercana (o, si queda lejos, «▲ zona a 2.4%») y el triángulo de la señal en su vela. Abajo, una luz por capa (C contexto, Z zona, 1, 2… los pasos: llena si se cumple, a medias, vacía) y una pista: lo que falta, la distancia a la zona o lo que se hizo con la señal.
- **Arriba,** cuántos cuadros hay de cada color y los próximos cierres de cada marco, con cuántas estrategias y monedas se miran en cada uno. **Abajo,** la leyenda.
- **Al lado, el detalle del cuadro elegido** (de fábrica, el más listo; × lo quita):
  - su estado y cuánto falta para que cierre su vela, «cómo va» y la línea grande con su zona;
  - cada capa con su luz verde, amarilla o blanca, y la de la señal;
  - **«Si se da»:** la orden que saldría con una señal ahora (lado, entrada, stop, objetivo y tamaño), con la cuenta de `signalPlan` de la cocina y su ticket, o la salida de la estrategia si no tiene ticket. Con una señal ahora o reciente, lo que se hizo con ella;
  - su ticket (poner, encender, editar, apagar o quitar), «Ver su gráfico ↗», «Abrir en el gráfico» y las demás estrategias de esa moneda, que se eligen con un clic.

  Debajo, las señales de hoy. Un doble clic en un cuadro abre su gráfico con la cocina en esa estrategia.
- **«Lista por etapa»,** con los mismos colores en las celdas del mapa de proximidad y en los grupos (Señal, A punto y En marcha). Las luces de cada capa de sus filas siguen con los colores de la cocina (contexto azul, zona verde, paso naranja), como pidió el usuario el 28/11.
- **Las señales del mapa:** 10 velas son 40 horas en 4h, más atrás de lo que trae el registro de cada 5 s (las 150 señales más nuevas de todas las estrategias). Mientras se ve el mapa, la página pide además las 1,000 más nuevas cada 30 s y les suma las de cada 5 s.
- **Servidor:** el estado de cada estrategia trae los precios de la zona más cercana (`zone.lo` y `zone.hi`, de `side_now` de App 1), la vela de ahora (`high`, `low`) y el swing anterior (`swing`, de `status`); `kitchen_watch.state()` los pasa a cada fila. No cambia lo que se evalúa.
- **Decidido por el usuario al verlo:** después de una señal, el cuadro sigue en verde 10 velas (se había propuesto 3, las que vale una señal en la cocina); las celdas de «Lista por etapa» con los colores del semáforo y la hora del cierre una vez por marco, arriba del mapa, quedan así.

### Pruebas y lo visto

- **Pruebas:** `watch_map_checks.py` (28), `watchmap.test.mjs` (13), `semmap.test.mjs` (15) y dos más en `test_kitchen.py` de App 1 (67). Pasan las 16 de la página, `run_checks.py` (48), `scanner_checks.py` (120), `kitchen_checks.py` (45), `kitchen_auto_checks.py` (48), `kitchen_page_checks.py` (33) y `kitchen.test.mjs` de App 1 (46), y la página se arma.
- **Visto en pantalla** en una copia aislada (servidor 13400 con datos temporales y el scanner, el Swing y la central encendidos, página 13401, bot falso en 5400 y velas reales de Bybit), a 1366×768:
  - **Watchlist:** 20 y 32 monedas (con En juego), el orden, la moneda elegida, el menú de monedas, la vista Gráficos, Mercado, Scanner, Detectores, fijar y soltar, la escala común, el doble clic y el panel oculto, en Nítido y Oscuro;
  - **Semáforos:** con las dos estrategias armadas de la copia (las 20 monedas en 1m y tres en 15m), los cuadros reales salieron en amarillo («con su contexto») y en blanco. Para ver cada estado, la página recibió en la prueba filas simuladas (señal ahora, señal hace 2 velas, a punto, paso 1 de 3, en la zona, cerca, leyendo, sin datos y esperando): los colores, la franja de la zona, «Si se da», «También en…», elegir y quitar, el doble clic (abrió la pestaña 2 con su gráfico), «uno por estrategia y moneda» y «Lista por etapa», en Nítido y Oscuro.
- **Hallado al probar y corregido:** en los cuadros con muchas capas la pista quedaba cortada y la hora del cierre se repetía en cada cuadro (ahora va arriba, una vez por marco); la leyenda no cabía; sin la primera revisión, el ticket decía «una señal de  solo avisa».
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad (sus colores, solo con las pruebas), una señal real llegando mientras se mira, y nada contra el bot real ni Bybit.

## Actividad del Bot hasta todo el historial, y el clic del mapa (29/11)

**Pedido del usuario,** tras probar lo anterior: en el Bot se veía a lo sumo lo de los últimos 7 días, «es muy poco»: varias opciones hasta 6 meses y una más con todo el historial. Y en la Watchlist, en el mapa, que un clic en una moneda abra su gráfico en una pestaña aparte.

- **Bot › Actividad** (`BotActivity.jsx`, `activityQuery` y `ACTIVITY_WINDOWS` de `botCabin.js`):
  - la ventana va de 4 horas a 6 meses (4 h, 24 h, 7 días, 15 días, 1 mes, 3 meses y 6 meses) y «Todo el historial». Se recuerda por pestaña (`suite_bot_activity_hours_<n>`);
  - **las órdenes** salen del historial completo del bot (`GET /api/bot/orders/history?days=`, nueva, en `bot_routes.py`: le pide todo al bot con `limit=0` y lo corta por fecha; `days=0`, todo). Antes eran las últimas 50 de `/api/bot/overview`, que sigue igual para la barra común y la Cabina;
  - **las alertas:** `/api/bot/alerts?minutes=` ya no se corta en 7 días: llega a diez años, y `minutes=0` es todo. El bot las lee de su registro (`logs/alerts_received.log`);
  - **los cierres:** el journal con los días de la ventana (todo: 3,650);
  - la lista se muestra de a 300, con «Mostrar 300 más · quedan N»; cada ventana más larga que 7 días se vuelve a leer cada 2 minutos, y mientras llega dice «leyendo el historial…» (`usePoll` de `botPulse.js` recuerda de qué pedido es lo que tiene y descarta una respuesta de otra ventana);
  - los avisos críticos siguen siendo los que el bot guarda en memoria desde que arrancó (hasta 100).
- **Watchlist, el mapa** (`WatchMap.jsx`, `openMapCoin` en `WatchlistView.jsx`): un clic en un cuadro abre esa moneda, sea de la suite o del scanner, en el gráfico de otra pestaña, y el panel la muestra arriba. Es siempre la misma pestaña: la que ya abrió la Watchlist si sigue con el gráfico, o la primera libre de la 2 a la 5 (`openScannerTab` y `tabChoice.js`, como las monedas del scanner desde el 23/11). Su título pasó de «Pestaña N · scanner» a «Pestaña N · Watchlist» (el papel interno sigue siendo `scanner`). El doble clic ya no hace falta. «Abrir en el gráfico» del panel sigue abriendo una moneda de la suite en el gráfico de esta pestaña.
- **Pruebas:** `bot_checks.py` suma 7 (66): la ruta del historial con 7 días, 6 meses, todo, una hora con zona, `days` negativo o de más y sin historial del bot. `run_checks.py` suma 1 (49): los minutos de las alertas que llegan al bot. `botcabin.test.mjs` suma 1 (10). Pasan las 16 de la página, `journal_checks.py` (89) y `watch_map_checks.py` (28), y la página se arma.
- **Visto en pantalla** en la copia aislada (servidor 13400, página 13401, bot falso en 5400), a 1366×768, con una copia del historial real del bot (623 órdenes desde el 23/11/2025 y 6,735 alertas desde enero) servida por el bot falso, sin tocar los archivos del bot:
  - «Todo el historial»: 7,421 sucesos en menos de un segundo (630 órdenes, 48 cierres, 6,741 alertas y 2 avisos), los primeros 300 con «Mostrar 300 más · quedan 6,720», y 600 tras un clic. Con el filtro «Todo», que no repite las alertas ejecutadas: 7,020 en todo el historial, 3,130 en 6 meses y 3,015 en 1 mes;
  - el mapa: ETH (de la suite) y FIGHT (del scanner) pidieron la misma pestaña 2 con su moneda en 15m, y quedaron en el panel; abierta con esa dirección, la pestaña se llamó «Pestaña 2 · Watchlist», con ETH en el gráfico y su papel anotado.
- **Hallado al probar y corregido:** la lista de ventanas quedó con el nombre viejo y la pestaña «Actividad» salía en blanco.
- **Sin ver en pantalla:** Electron (las ventanas de las pestañas 2 a 5; el panel de pruebas no abre ventanas: se comprobó la dirección pedida y la pestaña abierta con ella) y el bot real.

## La tira de los Semáforos y el fucsia (01/12)

**Pedido del usuario:** en el mapa de los Semáforos, cada estrategia traía «una imagen genérica de un gráfico de precio que parece no tener relación con la moneda analizada. No deja hacerle click encima ni nada, cambiémosla por algo que sea más útil». Era la línea de 24 h de la moneda: la misma en todas sus estrategias, sin relación con su marco, y sin responder al mouse. Se le propuso la tira de cada estrategia y, en el detalle, las velas de su marco; pidió un mock (https://claude.ai/artifact/FZboGAfWL8xuNMYwaPQngb) y dijo «el resto está bien construirlo como propones». De los colores pidió amarillos más claros, después más contraste, después «me gustan los verdes del verde semáforo. Puedes mezclarlo con otros colores, no sólo amarillo? como rosado, fucsia y otros», y entre dos temas eligió el fucsia.

- **La tira de cada cuadro** (`Trail` de `SemMap.jsx`; `semTrail`, `trailCols` y `trailTip` de `semMap.js`):
  - las últimas velas de la estrategia en su marco, tantas como caben (una cada 8 px, de 12 a 60), con una fila por capa: C el contexto, Z la zona y 1, 2… los pasos del gatillo;
  - cada celda llena si se cumple, clara a medias (cerca de la zona, un paso con parte de sus bloques o el que se espera) y casi vacía si no. Arriba, ▲ o ▼ donde dio señal; la vela de ahora va enmarcada a la derecha, y abajo dice «N velas de 15m · ahora ↑»;
  - se pinta con la regla de las luces (`semaphoreCells` de `central.js`): la última columna es lo que dicen las luces de ahora;
  - va en el color del texto del cuadro, así se lee sobre el verde, el fucsia y el blanco;
  - al pasar el mouse marca la columna y un globo dice la hora de esa vela y cada capa en palabras («Z · Zona: cerca · a 0.4 ATR»);
  - reemplaza la línea de 24 h (`useCoinLines` se quitó): los Semáforos ya no piden `/api/watch/map` ni, para las acciones, `/api/stocks/map`.
- **Las acciones** (las de la fase 5, que llegaron a main el mismo 01/12 con el PR #99, antes de este cambio): su tira y las velas de su detalle son las de su reloj en diferido. `check_stock` pide la tira como el de una moneda, y `/api/central/candles` da las de `_stocks["rows"]`, las mismas que evalúa el vigilante, sin pedirle nada a Bybit. Las noches y los fines de semana no son velas: cada columna de la tira lleva su hora (`times`). El detalle conserva «acción · diferido» y «cierra en» con el reloj de las acciones.
- **El detalle del elegido** (`DetailChart` de `SemMap.jsx`; `detailChart` y `candleTip` de `semMap.js`):
  - las 40 últimas velas de su marco con la franja de su zona más cercana, o «▲ su zona, fuera de la vista» si queda lejos (no aplasta las velas), sus señales de la tira y, a la derecha, las líneas de «Si se da» con sus precios: stop, entrada y objetivo, las que caben;
  - al pasar el mouse, la hora, el cierre y lo que decía cada capa en esa vela. Un clic abre su gráfico, como «Ver su gráfico ↗»;
  - pide las velas al elegir el cuadro y otra vez en cada vela que cierra. `planFor` de `CentralView.jsx` da ahora `{ text, order }`: el texto de «Si se da» y los precios de `signalPlan` para las líneas.
- **Tamaño máximo de los cuadros:** 330 × 200 px (`tileLayout` de `watchMap.js` acepta `maxW` y `maxH`; la Watchlist no los pasa). Con pocas estrategias no llenan el mapa.
- **El servidor:**
  - cada fila de `/api/central/state` trae `trail`: sus últimas 60 velas (`TRAIL` de `kitchen_watch.py`), con lo que daba el estado al cierre de cada una (`kitchen.status(..., trail=)` y `side_trail` de App 1; el motor deja hasta 120). Por capa, una cadena con un carácter por vela: `ctx`, `zone` (un dígito hexadecimal: 1 se cumple, 2 la toca, 4 cerca y 8 salió de ella) con `dist` en ATR, por paso `live` y `have` (con `need` y `of`), `sig` y `near`; `t` es la hora de la primera, y `times` la de cada una solo si falta alguna. No cambia lo que se evalúa;
  - `GET /api/central/candles/{symbol}?tf&n` (nueva): las últimas `n` velas cerradas (5 a 300), de las que ya guarda el vigilante; solo si no las tiene (una moneda y un marco que no vigila) las pide una vez a Bybit.
- **Los colores** (`semPalette` de `semMap.js`, variables `--sem-*`):
  - el «verde semáforo» (`#22A447`) para lo que está listo (señal, a punto y señal reciente) y el fucsia (`#D9309A`) para lo que va a medio camino (con su contexto, cerca, en la zona y gatillo), en lugar del verde de subida del estilo y el amarillo;
  - los mismos en todos los estilos, mezclados con el fondo de las tarjetas: cuatro fucsias de claro a fuerte y tres verdes, el de la señal el más fuerte, cada uno con su texto de contraste 4.5 o más. Con Muhammad: contexto `#F6DDE7`, cerca `#F1C1DB`, en la zona `#EC9FCC`, gatillo `#E574B9`, señal reciente `#B1DCB9`, a punto `#79C68C` y señal `#1B8037`, con texto blanco;
  - «Lista por etapa» los toma en su mapa de proximidad y en sus grupos. «En amarillo» pasa a «En fucsia» (en el código, el grupo `middle`). Las luces de cada capa de sus filas siguen con los colores de la cocina.
- **Pruebas:** `kitchen_checks.py` suma 9 (54): la tira de cada fila, su última columna igual al estado de ahora, sus señales iguales a las anotadas y la ruta de las velas (sin pedir a Bybit si ya las tiene, una sola vez si no, y sus 400). `test_kitchen.py` de App 1 suma 2 (69): la tira igual a pedir el estado en cada vela, y la zona y las horas con una vela que falta. `semmap.test.mjs` pasa de 15 a 20. `central_stock_checks.py` suma 3 (22): la tira y las velas del detalle de una acción, con su reloj y sin pedir a Bybit, y una acción fuera del registro. Pasan las 18 de la página y `test_kitchen_tester.py` (18), y la página se arma.
- **Visto en pantalla** en una copia aislada (servidor 13400 con datos temporales y la central encendida, página 13401, bot falso en 5400, velas reales de Bybit), a 1366×768, con dos estrategias de la carpeta armadas: «Prueba Shorts» en las 20 monedas en 1m y «prueba 2_bajista» en BTC, ETH y SOL en 15m.
  - **Muhammad:** los cuadros con su tira (C, Z y 1), «con su contexto» en fucsia claro y la leyenda; el globo de la tira; el detalle con 40 velas de 1m, las líneas de «Si se da» y «su zona, fuera de la vista»; el globo de una vela del detalle; «Uno por estrategia y moneda», con la franja de la zona en el detalle de una de 15m; y «Lista por etapa» con los colores nuevos.
  - **Oscuro:** los cuadros en fucsia oscuro con su tira y el detalle.
- **Hallado al probar y corregido:** el globo de la tira daba distancias de cientos de millones de ATR (una zona fija de otra moneda): ahora dice «más de 99 ATR», como las luces.
- **Sin ver en pantalla:** los cuadros en verde con datos reales (las estrategias de la copia solo daban «quieta» y «con su contexto»: el verde, en las pruebas y en el mock), una acción en el mapa (su tira y sus velas, solo con las pruebas: llegaron a main el mismo día, después de verlo), el clic del detalle abriendo su gráfico, Nítido y Personalizado, Electron, y nada contra el bot real ni Bybit.

## Escritorio (Electron)

Pedido del usuario (12/11): que la app no se congele por inactividad (el navegador frena las pestañas en segundo plano) y no pierda datos ni alertas. La página es la misma que sirve el servidor; Electron solo la muestra sin ese freno.

- **Arranque:** `INICIAR_DESKTOP.bat` (instala Electron en `desktop/` la primera vez y lo abre). También `cd desktop` y `npm start`.
- **Archivos:** `desktop/package.json` (Electron 33, como Apps 9 y 10), `desktop/main.cjs` y `desktop/icon.ico`. `desktop/node_modules/` no va a git.
- **Ícono (12/11):** el usuario eligió el perfil de volumen azul y oro con fondo blanco ("P1": barras azules fuera del área de valor, doradas dentro y la línea del POC). Antes, ese mismo día, había elegido el monograma "A" verde, que queda como diseño `a`. `desktop/make_icon.py` lo dibuja con Pillow y escribe `desktop/icon.ico` (16 a 256 px), `desktop/icon.png` y `web/public/icon.svg` (ícono de la página). En 16 a 24 px usa barras más gruesas y el borde más marcado. `python -B make_icon.py a` vuelve al monograma. `app.setAppUserModelId('Altagracia.TradingSuite')` hace que la barra de tareas y los avisos muestren la app con su ícono y no como Electron. Si cambian `web/index.html` o `web/public`, la app también vuelve a armar la página.
- **Al abrir:**
  1. Si el código de la página (de la suite o de App 1, o `web/package.json`) es más nuevo que `web/dist/index.html`, la vuelve a armar (si falla, sigue la anterior). Antes, si `web/package.json` es más nuevo que lo que instaló npm (`node_modules/.package-lock.json`), corre `npm install` (13/11: los paquetes del dashboard). Si falta la página, corre `npm install` (si falta `web/node_modules`) y `npm run build` en `web/`, con la salida en la ventana de carga.
  2. Pide `/api/suite/status`. Si responde, usa ese servidor y no lo toca. Si no, lo lanza sin ventana (`python -B server\main.py`, cwd en la suite) y espera hasta 120 s. Si se cierra al arrancar o no responde, la ventana de carga lo dice.
  3. Abre la ventana principal en `http://127.0.0.1:<puerto>/`. Si el servidor que ya corría no sirve la página (arrancó antes de armarla), avisa que hay que cerrarlo.
- **Configuración:** puerto `SUITE_PORT` > `port` de `config/suite.json` (o `SUITE_CONFIG`) > 13000. Python `SUITE_PYTHON` > `python` de `config/suite.json` > `C:\Python314\python.exe`. Las variables `SUITE_*` pasan tal cual al servidor que lanza.
- **Sin freno:** `backgroundThrottling: false` en todas las ventanas, los switches `disable-renderer-backgrounding`, `disable-background-timer-throttling` y `disable-backgrounding-occluded-windows`, y `powerSaveBlocker.start('prevent-app-suspension')`.
- **Ventanas extra:** un `window.open` del mismo origen, o en blanco (las ventanas que App 1 llena con un portal), abre otra ventana Electron con las mismas preferencias, que comparte el hilo de la página que la abrió. Las pestañas 2 a 5 (`?pestana=n`, menú "Pestañas") no: desde el 13/11 la app crea su ventana propia, una por número y con su propio hilo (`openTabWindow`), y pedirla otra vez la trae al frente con el módulo pedido. Una URL externa va al navegador del sistema y no abre ventana; tampoco se navega fuera del origen.
- **Bandeja:** "Mostrar", "Nueva ventana" y "Salir". "Nueva ventana" abre la primera pestaña libre, de la 2 a la 5 (desde el 13/11; antes abría otra pestaña 1, que repetía las imágenes del journal y los avisos). Cerrar la ventana principal la oculta en la bandeja y la página sigue trabajando; si la página la cierra con `window.close()`, se vuelve a abrir oculta. Solo "Salir" cierra de verdad.
- **Al salir:** cierra el servidor solo si lo lanzó la app. Si ese servidor se cae mientras la app corre, lo vuelve a lanzar (hasta 5 veces en 10 minutos) y recarga las ventanas. Una página caída se recarga sola.
- **Una sola instancia:** abrirla otra vez muestra la ventana existente. Si el código cambió desde que arrancó (la página, el servidor, el backend de App 1, `local_tape.py`, `sync_nube.py` o `main.cjs`), se reinicia sola con la versión nueva (`newestCode()`, 51 ms). Antes, cerrar con la X y volver a abrir mostraba la versión vieja: el 12/11 el usuario probó así y ningún arreglo estaba corriendo. "Reiniciar" en la bandeja y en el menú Suite hace lo mismo a pedido. "Registro del servidor" abre `data/servidor_desktop.log`: en Electron el servidor corre sin ventana, mientras que `INICIAR.bat` sí abre su terminal. El servidor responde la página (`/` y `.html`) con `Cache-Control: no-cache`, para que Electron no muestre una página vieja de su caché.
- **Menú:** Suite (nueva ventana, ocultar, salir) y Ver (recargar, recargar sin caché, herramientas de desarrollo, zoom y pantalla completa).
- **Registros:** `data/desktop.log` (la app) y `data/servidor_desktop.log` (salida del servidor que lanzó), o en `SUITE_DATA_DIR`.
  - **Sin crecer sin límite (23/11):** al medir los datos del scanner, el usuario vio que lo que más crecía era este registro: 221 MB en 11 días (2.3 millones de líneas y 63 arranques, unos 20 MB por día), dentro de la carpeta de OneDrive. Casi todo era la línea de acceso de uvicorn de cada pedido: el 76%, pedidos que salieron bien, y el 24%, 503 del bot apagado (`/api/bot/positions` y `/api/bot/orders/open`, sobre todo), que la página pide cada pocos segundos.
  - **Servidor** (`server/quiet_log.py`, con dos líneas en `main.py`):
    - los pedidos que salen bien (código menor que 400) no se anotan;
    - de un error se anota el primero, y los iguales (mismo método, ruta sin la consulta y código) a lo sumo una vez cada 10 min, con una línea `[SUITE] N pedidos iguales sin anotar desde las HH:MM: GET /api/bot/positions 503`;
    - un pedido que tarda 5 s o más se anota como `[SUITE] pedido lento: GET … 200 en 7.2 s`;
    - los avisos, los errores del servidor y los arranques siguen como antes;
    - `SUITE_ACCESS_LOG=1` vuelve a anotar todos los pedidos, para diagnosticar.
  - **App de escritorio** (`rotateLog` en `desktop/main.cjs`): al lanzar el servidor, un registro de más de 20 MB pasa a `servidor_desktop.log.1` (reemplaza al anterior) y se empieza otro. La primera vez, el registro de antes queda entero en el `.1`; se borra solo en la rotación siguiente.
  - **Medido:** con el registro del 23/11, lo que queda son los arranques, avisos y errores (0.9 MB en 11 días) más una línea por error repetido cada 10 min: unos 0.1 a 0.2 MB por día con el bot apagado todo el día.
  - **Probado:** `tests/log_checks.py` (22), también con el registro que arma uvicorn al arrancar; la rotación con un script aparte que toma `rotateLog` de `main.cjs` (sin registro, del tamaño del tope, más grande y reemplazando el `.1`); y una copia aislada del servidor en 13300: 5 pedidos que salieron bien y ninguna línea, 6 al bot apagado y una, 3 a una ruta que no existe y una, y los historiales de SOL al abrir la página como lentos (de 6 a 10 s). No se probó dentro de Electron.

Probado el 12/11 con un servidor de prueba en 13200 (`SUITE_DATA_DIR` y `SUITE_ORDERFLOW_DATA` en carpetas temporales, `SUITE_BOT_URL=http://127.0.0.1:9`) y perfil de Electron aparte:
- lanzó el servidor, la ventana pidió `/`, los archivos de la página, velas y footprints;
- `window.open('/?pestana=2')` y `window.open('')` abrieron ventanas Electron;
- con la ventana cerrada (oculta en la bandeja), un `setInterval` de 50 ms dio 60 de 60 ticks en 3 s;
- `window.close()` desde la página la reabrió oculta; una segunda instancia mostró la existente;
- al salir cerró el servidor que lanzó; con un servidor ya corriendo lo usó y lo dejó vivo;
- al matar el servidor lo volvió a lanzar en 7 s.

No se probaron: el armado de `web/dist` desde la app (no se borró la página armada), los clics del menú de la bandeja, la apertura de una URL externa ni el bot real.

## Pruebas

```bash
cd server
C:\Python314\python.exe -B tests\run_checks.py
C:\Python314\python.exe -B tests\bot_checks.py
C:\Python314\python.exe -B tests\journal_checks.py
C:\Python314\python.exe -B tests\swing_checks.py
C:\Python314\python.exe -B tests\book_checks.py
C:\Python314\python.exe -B tests\book_cloud_checks.py
C:\Python314\python.exe -B tests\book_heatmap_checks.py
C:\Python314\python.exe -B tests\ladder_checks.py
C:\Python314\python.exe -B tests\book_levels_checks.py
C:\Python314\python.exe -B tests\book_defense_checks.py
C:\Python314\python.exe -B tests\book_events_checks.py
C:\Python314\python.exe -B tests\wise_smc_checks.py
C:\Python314\python.exe -B tests\scanner_checks.py
C:\Python314\python.exe -B tests\coins_checks.py
C:\Python314\python.exe -B tests\follow_checks.py
C:\Python314\python.exe -B tests\watch_map_checks.py
```

`swing_checks.py` necesita node: corre el indicador Swing de App 1 para compararlo con el servidor.

Los cálculos del dashboard del journal: `cd web` y `node tests/journalStats.test.mjs` (9). Su Excel: `node tests/journalExcel.test.mjs` (12), que arma el libro con exceljs, lo escribe y lo vuelve a leer. Lo elegido en la imagen de apertura: `node tests/openDecision.test.mjs` (5). Las cuentas del ladder: `node tests/ladder.test.mjs` (12) y `node tests/ladderplan.test.mjs` (5). Las líneas de la cinta: `node tests/tapelines.test.mjs` (6). La pestaña de las monedas del scanner: `node tests/tabchoice.test.mjs` (7). Los textos del módulo "Monedas": `node tests/coins.test.mjs` (9). Los del módulo "Seguimiento" y las cuentas de su gráfico: `node tests/follow.test.mjs` (11). La central: `node tests/central.test.mjs` (14). Lo del Bot, el Journal y los Semáforos rediseñados (29/11): `node tests/ux.test.mjs` (10), `node tests/botcabin.test.mjs` (9), `node tests/journalview.test.mjs` (7) y `node tests/centralboard.test.mjs` (13). Los mapas de la Watchlist y de los Semáforos (29/11): `node tests/watchmap.test.mjs` (13) y `node tests/semmap.test.mjs` (20 desde el 01/12, con la tira, el detalle y los colores).

`journal_checks.py` pone `SUITE_ORDERFLOW_DATA` en una carpeta temporal y reemplaza el pedido de OI a Bybit por uno falso: la lectura de la regla y las medidas nunca leen el almacén real ni salen a la red.

Para probar la página en el navegador con una copia del servidor, mejor el armado (`npx vite build` en `web/` y abrir el servidor de prueba): el Vite 8 que toma `npx vite` desde la raíz del repositorio no carga `react-gauge-chart` en desarrollo ("Calling require for prop-types"). El de la suite (`web/node_modules`, 5.4) arma bien.

Las pruebas ponen `SUITE_RECORD=0`, `SUITE_OFFICIAL=0` y `SUITE_SWING=0`: nunca escriben en el `OrderFlowData` real ni consultan Bybit desde el Swing.

En App 1, `node tests/swing.test.mjs` prueba las señales que llegan de afuera y `node tests/rectangle.test.mjs` que un rectángulo cambiado de tamaño se guarde. Una copia de prueba del servidor debe usar `SUITE_ORDERFLOW_DATA` y `SUITE_DATA_DIR` temporales.

Probado el 12/11 (segunda ronda) en una copia aislada: servidor en 13100 con un `OrderFlowData` vacío en una carpeta temporal y grabando de verdad, frontend en 13101 y un bot falso en 59998:
- formato de la pestaña principal, cinco marcos montados y panel de trading;
- grabación de 21 monedas y footprints de 1m sobre lo grabado por el PC;
- los 18 indicadores encendidos sin errores, con Interés abierto (2,880 puntos), VWAP, S&R (18 niveles) y Double Top/Bottom (22 patrones);
- dibujos: guardados en 15m pasaron a los otros marcos y a la 2.ª pestaña;
- moneda nueva (LINKUSDT) agregada y una inexistente rechazada;
- orden del panel: una sola llamada a `/api/trade/manual` con su stop y objetivo; la caja TP/SL se tomó como Limit;
- configuración: cambiar el riesgo de BTCUSDT llegó al bot falso.

Hallado en la prueba: una descarga de la nube se cortó a mitad (0.67 de 1.8 MB) y `sync_nube.py` la guardaba igual, así que el día de BTC no se podía unir. Ahora rechaza una descarga incompleta, lee el archivo entero antes de reemplazar el anterior y, si un archivo de la nube es ilegible, une el día con lo del PC y lo vuelve a bajar.

No se probó contra el bot real, con claves reales ni con el 11000 grabando a la vez.

## Alpaca: acciones de EE. UU. (19/11)

**Pedido:** datos gratuitos de un broker regulado, además de Bybit, para order flow y open interest de acciones de la NYSE. Se eligió Alpaca porque su plan gratuito trae el histórico consolidado (SIP) de trades y quotes, salvo los últimos 15 minutos, y el OI de las opciones. Por ahora está solo en el servidor (`server/alpaca_data.py`); el gráfico todavía no lo usa.

- **Claves:** `alpaca_key_id` y `alpaca_secret_key` en `config/suite.json` (que no va a git), o `SUITE_ALPACA_KEY_ID` / `SUITE_ALPACA_SECRET_KEY`. Sirven las de una cuenta paper. `alpaca_feed`: `sip` (de fábrica) o `iex`. Las claves nunca salen en una respuesta.
- **Lado del agresor:** el feed de acciones no lo trae. `lee_ready` compara cada trade con el quote anterior (sobre el medio es compra, bajo el medio es venta, en el medio se usa la regla del tick) y baja todos los quotes del día, así que es lento en acciones muy negociadas. `tick` usa solo la regla del tick y es rápido. Lo que no se puede clasificar va mitad y mitad. Las condiciones del SIP que no son una agresión (precio promedio, fuera de secuencia, contingentes, oficiales, etc.) se dejan fuera (`EXCLUDED_CONDITIONS`).
- **Guardado:** cada día UTC completo queda en `data/alpaca/trades/<SIM>/<día>_<método>.npz` y no se vuelve a bajar. El OI se guarda como foto en `data/alpaca/oi/<SIM>/<fecha del OI>_<rango>.json`. Alpaca da solo el OI del día, así que la historia y el cambio diario se arman con esas fotos.
- **Sesión:** `all` o `rth` (09:30 a 16:00 de Nueva York, con el horario de verano calculado a mano porque Windows no trae tzdata). En `rth`, las velas de 1 h y 4 h arrancan a las 09:30, y la diaria a la medianoche de Nueva York.
- **Rutas:**
  - `GET /api/alpaca/status`: claves configuradas, feed, días guardados y bajadas.
  - `GET /api/alpaca/historical/{SIM}?interval=1|5|15|60|240|D&days=`: velas, con la forma de `/api/historical`.
  - `GET /api/alpaca/footprints/{SIM}?interval&start_timestamp&end_timestamp&method&session&step&imbalance_*`: con la forma de `/api/orderflow/historical` (imbalances de App 1), más `cvd`. Baja en el momento a lo sumo 2 días; con más faltantes responde 409.
  - `POST /api/alpaca/download?symbol&start=AAAA-MM-DD&end=AAAA-MM-DD&method`: baja hasta 31 días en segundo plano; `GET /api/alpaca/download` muestra cómo va.
  - `GET /api/alpaca/options/oi/{SIM}?expiration_from&expiration_to&days`: OI de calls y puts, put/call, por strike y vencimiento, max pain y cambio contra la foto anterior. Sin `expiration_to` pide los vencimientos de los próximos `days` días (60 de fábrica, hasta 800): Alpaca solo da, si no, los que vencen antes del próximo fin de semana (194 contratos de AAPL contra 1,596 a 60 días y 2,652 a 400, el 20/11/2026). Esa ventana corre con los días: su foto se guarda como `<días>d` y se compara con la de la misma ventana del día anterior.
- **Límites del plan gratuito:** 200 pedidos por minuto (el conector usa 190, con reintento ante 429) y el SIP sin los últimos 15 minutos (el conector corta 16).

## Acciones en diferido: los datos (30/11, fase 1)

**Pedido:** el seguimiento y el trading de las acciones de Alpaca en la suite. Lo decidido el 30/11 está en
`docs/PLAN_ACCIONES_SUITE.md`: plan gratis y todo simulado, en diferido, con el SIP completo unos 17 minutos atrás, y todo
listo para los trades reales. Esta es la fase 1, los datos; nada se ve todavía en la página (fase 2).

**Cómo llegan los datos:**
- `stock_feed.py`, en la franja de 04:00 a 20:00 de Nueva York de cada día de bolsa. Cada minuto que el plan gratis deja
  pedir (16 minutos atrás) se pide al histórico, de todas las acciones en un solo pedido (`/v2/stocks/trades`, `/quotes`
  y `/bars` con `symbols=`):
  - núcleo: trades y quotes. Cada trade lleva su lado de Lee-Ready (`alpaca_tape.py` de App 1), su bolsa, sus banderas
    y el NBBO, y se suma a la cinta del día en curso (`live/tape/<ACC>/<año>/<ACC>_<día>.rec`). De la sesión regular se
    arman el almacén y el flujo del día en curso (`live/store`, `live/flow`), que leen footprint_store y of_elements
    con live;
  - todas las del registro: las velas de 1 minuto (`live/bars/<año>/<día>.jsonl`);
  - el último quote y el último precio siguen de una tanda a la siguiente (`data/stocks/feed.json`); una sesión nueva
    empieza sin ellos;
  - tandas de hasta 5 minutos en la sesión regular y de 30 fuera. Si la suite estuvo cerrada, se pone al día desde donde
    quedó o desde las 04:00.
- `stock_history.py`: cada día UTC cerrado se baja entero y queda oficial (`tape/` en formato OFS1, `store/` y `flow/`),
  y lo del día en curso se borra.
  - El núcleo va con Lee-Ready (los quotes página a página).
  - Las demás van con la regla del tick, solo si se enciende «velas» (decisión 7 del plan; apagado de fábrica).
  - El repaso nocturno mira los últimos 3 días de bolsa; la historia se pide con `POST /api/stocks/history`.
- `stocks.py`:
  - el registro (`data/stocks/registry.json`); de fábrica, el núcleo de 20 y las demás de las velas de App 1;
  - el calendario: `/v2/calendar` de Alpaca, cada 12 horas, con los feriados y los medios días.

**Las condiciones** siguen la tabla del Market Data FAQ de Alpaca, así el almacén da la vela oficial:
- M, Q y 9 y los anulados o incorrectos (campo `u`) no entran;
- las que no son agresión y las subastas suman volumen sin lado;
- el lote impar y las demás que la vela de 1 minuto no usa para el precio suman volumen sin mover el precio de la vela.

**Rutas:**
- `GET /api/stocks/status`;
- `GET` y `POST /api/stocks/registry`;
- `POST /api/stocks/feed`;
- `GET` y `POST /api/stocks/history`, `POST /api/stocks/history/stop` y `POST /api/stocks/history/velas`;
- `GET /api/stocks/bars/{ACC}?day=`.

**IMPORTANTE:**
- **Arranque:** solo si las claves de Alpaca están en `config/suite.json`. `SUITE_STOCKS=0` lo apaga, y un solo proceso
  pide por carpeta (`feed.lock`).
- **Al primer arranque**, el repaso nocturno arma los últimos 3 días de bolsa del núcleo: unos 3,900 pedidos por día con
  los quotes, cerca de 1.5 horas de descarga en segundo plano. La historia de 30 días (unas 10 horas) espera a que se
  pida.
- **Pedidos:** los días cerrados usan a lo sumo 130 por minuto; el minuto a minuto, unos 10 a 25. El conector reparte
  los 190.
- **Disco:** la cinta del día en curso ocupa 32 bytes por trade sin comprimir (unos 0.4 GB por día para el núcleo) hasta
  el repaso nocturno, que la deja en unos 4 bytes por trade.
- **Probado con datos reales** (30/11, en una carpeta temporal): 20 minutos de la apertura de AAPL, NVDA y SPY, armados
  como lo hace la suite, contra las velas de 1 minuto de Alpaca:
  - AAPL y SPY, los 20 minutos idénticos en volumen, trades, apertura, máximo, mínimo y cierre;
  - NVDA, 19 de 20: el minuto de las 09:30 tiene 19 trades menos (el 0.02 % del volumen), los anulados que la vela de
    Alpaca cuenta;
  - cinco minutos de la apertura de las tres fueron 253 mil trades y 250 mil quotes, en 52 pedidos y 21 s.
- **Pruebas:** `tests/stocks_checks.py` (85), sin conexión, con un Alpaca falso: el día armado tanda a tanda es igual al
  de una vez, Lee-Ready página a página es igual al de una vez, no se repiten minutos tras un corte, y el día oficial se
  arma bien. Pasan `alpaca_checks.py` (57), `run_checks.py` (48), `coins_checks.py` (94), `kitchen_checks.py` (45) y
  `kitchen_page_checks.py` (33), y las de App 1 que tocan los lectores (160).
- **Sin probar:** nada se ve todavía (fase 2). No se probó dentro de la suite corriendo, ni el repaso nocturno contra
  Alpaca real.

## Acciones en diferido: el gráfico (30/11, fase 2)

**Pedido:** «Sí, sigue»: la fase 2 de `docs/PLAN_ACCIONES_SUITE.md`, el reloj de acciones y el gráfico en diferido (velas,
footprints, Elementos OF, cinta, Watchlist y su mapa, selector Cripto · Acciones).

**El reloj:** 17.5 minutos atrás (`stock_candles.STOCK_LAG_MS`: los 16 del plan gratis y 90 s más, así el minuto del reloj
ya está completo y el minuto a minuto tuvo tiempo de pedirlo). Nada de lo que se entrega pasa de ahí: velas, footprints,
Elementos OF (`market_routes._live_cut` con `STOCK_CLOCK`), cinta, precio y mapa.

**Las velas** (`stock_candles.py`; `candles.klines` delega en ella con una acción, así `/api/historical` y los indicadores
del servidor sirven igual):
- días anteriores: el histórico de Alpaca (1 minuto para 1m y 5m, 15 minutos hasta 4h, la vela diaria para día, semana y
  mes), solo la sesión regular y ajustado por splits, en memoria;
- hoy: las de 1 minuto del minuto a minuto y, en el núcleo, el minuto en curso con los trades de su cinta hasta el reloj.
  Si el minuto a minuto no llegó (no corre o se está poniendo al día), el histórico de hoy, sin ajuste;
- marcos: 1, 5 y 15 minutos en UTC (las 09:30 caen en su borde); 1 y 4 horas desde la apertura de cada sesión, la
  última hasta el cierre (media hora en 1h, dos horas y media en 4h); el día a la medianoche de Nueva York; la semana
  desde el lunes y el mes desde el día 1.

**Footprints y Elementos OF:** van en las mismas velas: `footprint_store` y `of_elements` de App 1 alinean las de una
acción de 1 hora al día (`session_aligned`; ver su `CLAUDE.md`, "El gráfico de acciones en la suite"). Solo el núcleo
tiene order flow.

**VWAP:** la de la sesión regular. `vwap_calculator` de App 1 se reiniciaba a la hora 0 UTC, que las velas de una acción
nunca tocan; ahora la suite le da el día UTC (`session_of`). Sin el +15 % de las bandas, que es por la volatilidad de
cripto.

**Rutas nuevas** (`stock_routes.py`):
- `GET /api/stocks/clock`: el reloj, el atraso, la diferencia de Nueva York con UTC y el mercado a esa hora (abierta y
  cuándo cierra, antes de abrir, o cerrada y cuándo abre; `market_state`);
- `GET /api/stocks/stream?symbols=&interval=`: de cada acción (hasta 120), la vela anterior y la en curso con la forma de
  las velas del WebSocket de Bybit, el precio y su cambio contra el cierre anterior;
- `GET /api/stocks/tape/{ACC}?min_usd=&limit=`: la cinta del núcleo con la forma de `/api/book/tape`. Una orden son los
  trades del mismo lado a 1 ms o menos (un barrido ISO toca varias bolsas a la vez); el mínimo automático, el percentil 99
  de 30 minutos; lo comprado y vendido en 30 s. Cada orden con sus bolsas, ISO, subasta, lote impar y sin delta. Se arma
  de a poco: en cada pedido solo los trades nuevos (en la apertura, NVDA pasa de 300 mil trades en 30 minutos);
- `GET /api/stocks/map`: el mapa de la Watchlist: precio, cierre anterior (un pedido para todas), cambio, hueco de la
  apertura, volumen, rango y la línea de la sesión (un cierre cada 5 minutos). Con la bolsa cerrada, la última sesión;
- además: `/api/ticker/{ACC}` da el precio al reloj (`delayed`); `/api/open-interest/{ACC}` responde sin datos sin ir a
  Bybit; `/api/bot/*` rechaza las acciones (nunca van al bot de Bybit).

**La página:**
- **El gráfico** (`ChartView.jsx`): «Cripto · Acciones» antes de la moneda, por pestaña; cada mercado recuerda la última
  (`cryptoSymbol` y `stockSymbol` en `suite_chart_<n>`). Con una acción:
  - la lista: «Núcleo (con order flow)» y «Solo velas», del registro del servidor;
  - en el lugar de los puntos de estado (grabación de cripto y bot), el reloj: «Diferido 17.5 min · 11:02 NY · abierta ·
    cierra en 4 h 58 min» (`StockClockLabel`, `stockClock.js`), que avanza solo entre lecturas;
  - no se ofrecen ni se encienden el interés abierto, la confluencia OI, las liquidaciones, Hyperliquid ni el Swing (el
    Swing del servidor no vigila acciones); lo elegido para cripto queda igual;
  - sin «Mapa» (no hay libro). El panel derecho es la cinta: el panel de trading de acciones (simulado) llega con la
    fase 3 y la cocina con la 5.
- **El vivo** (`stockStream.js`): se registra en el WebSocketManager de App 1 (`setSource`). Las acciones no van a Bybit:
  la fuente pide `/api/stocks/stream` cada 3 s (15 s con la página oculta), por marco y de a 60 acciones, y entrega
  mensajes con la forma de los de Bybit (una vela que no cambió no se repite). El gráfico y la cuadrícula no cambian.
- **La Watchlist:** «Cripto · Acciones»; con acciones, «Núcleo» o «Todas».
  - El mapa: el color dice el cambio contra el cierre anterior y la línea, la sesión desde ese cierre (se ve el hueco de
    la apertura; `stockCoin` en `watchMap.js`). Núcleo en azul, solo velas en verde azulado.
  - La cuadrícula: sus gráficos, sin el Swing.
  - El panel: la elegida (`PinnedStock`) con su cierre anterior, el hueco de apertura, el volumen y el rango de la
    sesión, y lo que todavía no tienen las acciones (`StockSide`).
  - Una acción se abre en el gráfico principal. Sin scanner ni detectores (fases 4 y 6).
- **La cinta** (`TapePanel.jsx` con `source="stocks"`): junto al precio, las bolsas (D: fuera de bolsa), ISO, subasta e
  impar; las órdenes sin lado, en gris (`sideMark` de `tapeLines.js`). De paso, la cinta de cripto y la de acciones se
  pedían dos veces por vuelta cuando el efecto se rearmaba (en desarrollo, siempre): ahora cada vuelta tiene su marca.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. El minuto a minuto arranca si están las claves de Alpaca.
- **Al primer arranque con la bolsa abierta,** el minuto a minuto se pone al día desde las 04:00 de Nueva York. En la
  copia aislada, con un núcleo de 3 acciones, 7 horas en unos 9 minutos; la tanda de la apertura (5 minutos) tardó 70 s.
  Mientras tanto las velas de hoy salen del histórico y los footprints y la cinta llegan hasta donde va.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, datos en una carpeta temporal, sin bot,
  núcleo AAPL, NVDA y SPY y cinco de solo velas), con datos reales de Alpaca el 30/11 entre las 10:56 y las 11:10 de Nueva
  York (en diferido), a 1366×768, en Nítido y Oscuro:
  - el mapa de las 8 acciones y la elegida; la cuadrícula del núcleo;
  - AAPL en 1m, 5m, 15m y 1h: velas, footprints con sus celdas y su delta, Elementos OF, la tabla de la vela, la VWAP de
    la sesión (la del servidor igual a la calculada con las velas) y la cinta con sus bolsas e ISO;
  - la vela en curso de AAPL y NVDA hasta el segundo del reloj; KO (solo velas) minuto a minuto; la cinta, hasta el reloj;
  - los footprints de 1h y 4h desde las 14:30 UTC y el día a las 05:00 UTC; el día, la semana y el mes;
  - el encabezado de acciones cabe a 1366 px (antes de quitar los puntos de estado se desbordaba 112 px); cripto
    (BTCUSDT) como antes, con su panel de trading, su cocina y el botón «Mapa».
- **Pruebas:** `tests/stock_chart_checks.py` (58, sin conexión), `web/tests/stockstream.test.mjs` (7),
  `stockclock.test.mjs` (4) y una más en `watchmap.test.mjs` (14); en App 1, `test_alpaca_store.py` (11). Pasan
  `stocks_checks.py` (85), `alpaca_checks.py` (57), `run_checks.py` (48), las 18 de la página y 181 de App 1.
- **Leído en el código, sin medir:** las velas de la sesión regular van de 09:30 a 16:00, así que el cruce de cierre
  (16:00:00 y algo) queda fuera, como en el almacén (`rth_mask`) y en las velas de acciones de App 1. La vela diaria de los
  días pasados es la de Alpaca, con el volumen de todo el día.
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad, el mercado cerrado (sus textos, con las
  pruebas), el cierre de una sesión en vivo y un medio día en vivo.

## Acciones en diferido: el simulador y el journal de entrenamiento (01/12, fase 3)

**Pedido:** «Sí, sigue con la 3»: el simulador de órdenes y el journal de entrenamiento de `docs/PLAN_ACCIONES_SUITE.md`
(el panel de trading, la caja TP/SL, las imágenes y las medidas). Decidido por el usuario el 30/11: todo simulado.

**El simulador** (`server/stock_sim.py`): una orden se decide al reloj en diferido y se llena con los trades que de
verdad pasaron después de ponerla, sin proyecciones:
- a mercado, con el siguiente trade; limit (entrada u objetivo), solo cuando un trade pasa más allá de su precio, a su
  precio (tocarlo no basta, como en App 1); stop (entrada o salida), con el primer trade que lo toca o lo pasa, al precio
  de ese trade (en un salto, peor). El stop y el objetivo en el mismo minuto: el que pasó primero por su hora;
- solo los trades que mueven el precio de la vela y de la sesión regular (sin `NOPRICE` ni `EXT` de `alpaca_tape`);
- **de dónde:** el núcleo, de su cinta (el `.rec` del día o el `.tape` oficial), hasta donde llegó el minuto a minuto y
  nunca más allá del reloj; las «solo velas», y el núcleo sin cinta de ese día, con las velas de 1 minuto recorridas como
  el probador de App 1 (apertura, el extremo más cercano, el otro, cierre). Con velas solo se avanza hasta el último
  minuto cerrado. Cada trade dice de dónde (`fill_source`: cinta o velas);
- **costo:** 0.02 % por lado (`STOCK_FEE` del probador de App 1); P&L neto y R contra el stop inicial; sin el préstamo de
  un corto;
- **órdenes del día:** la entrada que no se llena vence al cierre, o a las 15:55 de Nueva York con «cerrar antes del
  cierre» (de fábrica), que además cierra la posición con el primer trade desde esa hora. Sin él, la posición pasa la
  noche y sigue en la sesión siguiente;
- **cambios:** mover el SL o el TP, quitar el TP, cerrar y cancelar valen desde la hora del reloj en que se pidieron
  (`actions`): si los datos van atrás, los trades anteriores todavía cuentan con lo de antes. El stop nunca se quita;
- una sola orden o posición por acción; acciones enteras; a mercado solo con la bolsa abierta al reloj; una limit que
  cruza el precio o un stop de entrada del lado del precio se rechazan;
- en `data/stocks/sim/orders.json` (temporal y reemplazo; uno dañado no se pisa). Avanza cada 2 s con órdenes activas y
  en cada lectura del estado. Nunca envía nada a Alpaca ni al bot de Bybit.

**Rutas** (`stock_sim.make_router`): `GET /api/stocks/sim/state?symbol=` (las activas y las de las últimas 24 h),
`POST /api/stocks/sim/order`, `POST /api/stocks/sim/{id}/cancel|close|move|image|unimage|note`,
`GET /api/stocks/sim/journal?days=` (con la forma de los trades del journal del bot: origen ENTRENAMIENTO, cuenta
«Entrenamiento», modo `sim`) y `GET /api/stocks/sim/measures/{id}` (las de `journal_measures`; se guardan cuando ya
cerraron al reloj las velas de 5 minutos del recorrido). `journal_reading.oi_series` no pide interés abierto de una
acción.

**La página:**
- **Panel de trading de acciones** (`StockTradingPanel.jsx`, en lugar de la cinta sola de la fase 2): «Panel de Trading ·
  SIMULADO», con Trading (caja TP/SL del gráfico, monto fijo o por riesgo, tipo automático, Market, Limit o Stop, SL/TP
  en %, «cerrar antes del cierre», lo elegido para el análisis y la confirmación con la nota «Por qué entro»), Posición
  (mover el SL y el TP, quitar el TP, cerrar, cancelar y las últimas de 24 h) y Cinta. Lo elegido pasa a la orden al
  ponerla (como en App 1) y sigue en la lista si se rechaza.
- **En el gráfico** (`simBook.js`): las órdenes y posiciones simuladas con las líneas de `positionLines.js` de App 1;
  la ×, y arrastrar el SL o el TP van al simulador con su confirmación. `getPositionLines` y `handlePositionAction` de
  `ChartView` eligen el bot o el simulador según la moneda.
- **Imágenes** (solo la pestaña 1): la de la decisión al poner la orden; la de apertura al llenarse y la de cierre con su
  caja, fuera de la pantalla si la acción no está a la vista. El análisis post-trade de un trade de entrenamiento guarda su
  imagen en la orden simulada.
- **Journal:** selector de fuente «Bybit · Entrenamiento (acciones)». Con el entrenamiento: Resumen, Trades (con la
  línea de tiempo, las imágenes, las notas y las medidas), Días y el dashboard de App 1; sin «Pedir cierres a Bybit», la
  regla del laboratorio (usa el interés abierto) ni el informe de ganadoras de Bybit.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. El simulador arranca con las claves de Alpaca.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, datos temporales, sin bot, núcleo AAPL, NVDA y
  SPY), a 1366×768, en Nítido y Oscuro, con el reloj de esa copia corrido hacia atrás para repetir sesiones a velocidad
  real (la bolsa ya había cerrado):
  - el 01/12 a las 10:30 de Nueva York, con velas (el minuto a minuto de la copia iba atrás): una compra de AAPL desde el
    panel con su confirmación y su nota, las líneas en el gráfico, el SL movido (aplicado al cerrar su minuto), el cierre
    a mano y el trade en el Journal con su línea de tiempo, sus tres imágenes y 64 de sus 79 medidas (las del interés
    abierto y el libro no aplican);
  - el 30/11 a las 11:05, con la cinta real: una compra y una venta a mercado, una limit de compra, un stop de entrada y
    una limit de venta, y dos cancelaciones (una con la × del gráfico). Las cinco órdenes coinciden trade a trade con un
    cálculo aparte sobre la misma cinta (precio y milisegundo del llenado y de la salida, y P&L), y las canceladas no se
    llenaron con los trades posteriores. Las imágenes de NVDA salieron fuera de la pantalla.
- **Hallado al probar y corregido:** con velas de 1 minuto el cursor avanzaba hasta el segundo del reloj y saltaba para
  siempre el minuto sin cerrar; lo máximo a favor y en contra de un trade corto se guardaba vacío antes de cerrar su vela
  de 5 minutos; el Journal mostraba un error del bot después de cambiar a la fuente del entrenamiento.
- **Pruebas:** `tests/stock_sim_checks.py` (47, sin conexión). Pasan `stock_chart_checks.py` (58), `stocks_checks.py`
  (85), `journal_checks.py` (89), `run_checks.py` (48) y las 18 de la página, y la página se arma.
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad, el cierre antes del cierre y una entrada que
  vence (con las pruebas), una posición que pasa la noche (con las pruebas), arrastrar el SL en el gráfico y las imágenes
  «10 velas después» (el entrenamiento no las toma).
- **Supuestos del simulador:** la orden no mueve el mercado ni hace cola; una limit en un hueco se llena a su precio, no
  al del hueco. Lo que sigue según el plan es la fase 4: el scanner de acciones en diferido.

## Acciones en diferido: el scanner (01/12, fase 4)

**Pedido:** «Sí, sigue»: la fase 4 de `docs/PLAN_ACCIONES_SUITE.md`, el scanner de acciones en diferido.

**El scanner** (`server/stock_scanner.py`), como el de cripto pero con el reloj de las acciones (17.5 minutos atrás) y
solo con el histórico del SIP: nada de lo que mide pasa del reloj.
- **El universo, una vez por sesión** (`build_universe`, guardado en `data/stocks/scanner/universe/<día>.json`, los
  últimos 5): las acciones activas y negociables de NYSE, Nasdaq, ARCA, BATS y AMEX de Alpaca (el 01/12, 12,848), de
  5 USD o más y con 20 M USD o más de volumen promedio de 20 sesiones, las más líquidas primero hasta 1,500; las del
  registro de la suite, siempre. De cada una, con las velas diarias anteriores a la sesión: el cierre anterior, el ATR de
  14, el máximo y el mínimo de 20 sesiones y el volumen en dólares. Con las velas de 15 minutos de las 10 sesiones
  anteriores (solo las completas): el volumen acumulado típico a cada cuarto de hora y el ATR de 15 minutos.
- **El día:** las velas de 1 minuto de todo el universo (250 acciones por pedido), solo minutos enteros hasta el reloj.
  Al arrancar se pone al día de a una hora. Antes de abrir y con la bolsa cerrada, la última sesión completa.
- **Medidas:** el cambio contra el cierre anterior, el hueco de la apertura y cuánto se cerró, el volumen relativo (el de
  hoy contra el típico a esa hora, lineal entre cuartos de hora), el recorrido y el rango en ATR diario, el lado de la
  VWAP de la sesión y si rompe las 20 sesiones.
- **Costo en R:** el spread del último quote del NBBO antes del reloj (de las que están en una lista y las del registro,
  hasta 40 cada 5 minutos del reloj) contra un stop de 1 ATR de 15 minutos. Sin quote, sin costo.
- **Listas** (cada una con su regla a la vista; los valores, en sus ajustes):
  - En juego: volumen relativo de 2 o más y 2 M USD negociados o más; ordena por el volumen relativo;
  - Hueco de apertura: abrió a 2 % o más del cierre anterior; ordena por el hueco;
  - Tendencia con fuerza: rompe el máximo o el mínimo de 20 sesiones, va 0.5 ATR diario o más desde la apertura en esa
    dirección y del mismo lado de la VWAP; ordena por el recorrido;
  - Mis acciones: las del registro.

  Una que deja de cumplir sigue 30 minutos del reloj, marcada «sale».
- **Registro:** cada entrada y salida en `data/stocks/scanner/events/<día>.jsonl` y, cada 15 minutos del reloj, la foto
  de las listas con sus medidas en `log/<día>.jsonl.gz`, para juzgar el scanner después. Al ponerse al día solo queda la
  foto del final.
- **Solo mira:** no envía nada ni graba la cinta de estas acciones. «Agregar a la suite» la suma a las «solo velas» del
  registro. `SUITE_STOCK_SCANNER=0` lo apaga; sin esa variable vale `SUITE_STOCKS`.

**Rutas:** `GET /api/stocks/scanner/status`, `/list?lista=enjuego|hueco|tendencia|mias&limit=`, `/stock/{ACC}`,
`/events?limit=` y `GET/POST /api/stocks/scanner/config` (cada campo se valida; cambiar el precio, el volumen promedio o
el tope arma otra vez el universo). `/api/stocks/map?extra=` suma al mapa las del scanner que no están en el registro, de
sus velas en memoria.

**Lo que cambió para abrir una acción del scanner:** `stock_candles.today_minutes` toma el histórico si el minuto a
minuto no tiene velas de esa acción (antes daba el día vacío); el gráfico la lista como «· del scanner», y el simulador
de la fase 3 la acepta si está en el universo del scanner.

**La página:**
- **Watchlist con acciones:** «Qué acciones» suma «Scanner», con la lista (En juego, Hueco o Tendencia): el mapa y la
  cuadrícula muestran sus primeras 20. El panel suma la pestaña «Scanner» (`StockScannerPanel.jsx`): estado, las cuatro
  listas con su regla, el porqué y el costo de cada acción, su detalle (con «Abrir en el gráfico» y «Agregar a la suite»),
  las entradas y salidas de la sesión y los ajustes. La elegida en el mapa dice si es «Del scanner (no está en la suite)».
- Las clases son las del scanner de cripto: sin CSS nuevo.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. El scanner arranca con las claves de Alpaca, 20 s después.
- **Medido en la copia aislada** con datos reales (01/12, con la bolsa ya cerrada: la sesión completa): el universo en
  unos 4 minutos (65 pedidos de velas diarias y 48 del perfil) y ponerse al día con los 390 minutos en unos 2 más; cada
  vuelta en vivo, unos 10 s con los spreads. 1,500 acciones; en la sesión, 30 en juego, 207 con hueco y 71 en tendencia.
  El universo del día ocupa 1 MB y las entradas, 60 KB.
- **Comprobado contra Alpaca:** el volumen relativo de 0.5 a 0.7 de SPY y NVDA ese día es real (SPY negoció 35.5 M de
  acciones en la sesión regular, contra 51 a 67 M las sesiones anteriores). Las velas de 15 minutos del perfil suman de
  1 a 10 % más que las de 1 minuto: el volumen relativo queda un poco bajo.
- **Visto en pantalla** a 1366×768, en Nítido y Oscuro: el panel, el mapa con «En juego», el detalle de PCVX (−23 %,
  volumen ×14.9, 0.03 R), su gráfico abierto sin estar en la suite y «Agregar a la suite».
- **Pruebas:** `tests/stock_scanner_checks.py` (39, con un Alpaca falso que comprueba que nunca se pide nada posterior
  al reloj). Pasan `stock_sim_checks.py` (47), `stock_chart_checks.py` (58), `stocks_checks.py` (85),
  `scanner_checks.py` (120), `run_checks.py` (48) y las 18 de la página, y la página se arma.
- **Sin ver en pantalla:** una sesión en vivo con la bolsa abierta (el scanner minuto a minuto y una acción que entra y
  sale de una lista mientras se mira; con las pruebas), Electron y los estilos Personalizado y Muhammad.
- Lo que sigue según el plan es la fase 5: la cocina, la central y los semáforos en diferido.

## Acciones en diferido: la cocina, la central y los semáforos (01/12, fase 5)

**Pedido:** «Sí, sigue»: la fase 5 de `docs/PLAN_ACCIONES_SUITE.md`: la cocina, la central y los semáforos en diferido, con
la semiautomática al simulador.

**El vigilante** (`kitchen_watch.py`, `check_stock`): una estrategia se arma también en una acción del registro
(`stocks` de `KitchenWatch`: si es del registro, el reloj, las velas y hasta dónde llegó el minuto a minuto).
- Se evalúa con el reloj de las acciones (17.5 minutos atrás) y sus velas cerradas (`stock_candles`: 1h y 4h desde las
  09:30). Con acciones armadas el vigilante mira cada minuto de ese reloj.
- Una noche o un fin de semana no son un hueco (`gap` falso). Lo anterior a armar no cuenta (la hora de armar se pasa a
  la del mercado).
- Cada señal lleva `market: "stocks"`; su `known_at` es la hora del mercado y su demora se mide contra ese reloj, así la
  semiautomática no la toma por tarde.
- El estado de cada fila dice `market`, y `/api/central/state` trae `stock_clock`.
- «Todas las de la suite» siguen siendo las monedas; una acción se arma sola, desde la pestaña Cocina de su gráfico.

**Lo que calcula el gráfico** (`kitchen_page.py`): con una acción, la VWAP de la sesión regular (como el gráfico desde
la fase 2) y sin el ajuste de cripto; el interés abierto, «no aplica» (sin pedirlo).

**El order flow:** con la suite, una acción del núcleo cuenta con su almacén de Alpaca (`kitchen.stock_days`, días
oficiales y del día en curso), calibrado con los días que tenga, como una moneda con solo días en vivo. En App 1 (sin
`LIVE`) las acciones siguen sin almacén. Si el minuto a minuto va atrás, la señal lleva `flow_late`. Las «solo velas» no
tienen order flow: sus bloques de order flow no cuentan y los semáforos lo dicen.

**La semiautomática** (`kitchen_auto.py`, `_to_sim`): la señal de una acción va al simulador de la fase 3, nunca al bot ni a
Alpaca: a mercado, en acciones enteras, con el stop y el objetivo de su ticket, «cerrar antes del cierre» y el origen
`CENTRAL` (en el journal de entrenamiento: «Central · <estrategia>»). Los frenos son los de siempre, con el precio del
reloj, más los del simulador (la bolsa abierta y una orden o posición por acción): lo que el simulador rechaza queda como
«solo aviso» con su motivo.

**La página:**
- **Gráfico de una acción:** las pestañas «Panel de trading» (el simulado) y «Cocina» (la misma de cripto, con las velas
  en diferido). Al armar, «solo <ACC> · diferido».
- **Semáforos:** las acciones en el mapa con su línea de la sesión (`/api/stocks/map`; desde el mismo 01/12, con la tira
  de su estrategia en lugar de la línea: ver "La tira de los Semáforos y el fucsia (01/12)"), «acción · diferido» en el
  detalle, «cierra en N min» con el reloj de las acciones, y «Si se da» en acciones enteras y USD, «(simulada)».

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- **Pruebas:** `tests/central_stock_checks.py` (19): vela a vela con las noches de por medio, las mismas señales que el
  motor de una sola vez; la hora y la demora; el simulador y no el bot; la VWAP y el OI; el almacén del núcleo. Pasan
  `kitchen_checks.py` (45), `kitchen_auto_checks.py` (48), `kitchen_page_checks.py` (33), `stock_sim_checks.py` (48),
  `stock_scanner_checks.py` (39), `stock_chart_checks.py` (58), `run_checks.py` (48), las 18 de la página y, en App 1,
  `test_kitchen.py` y `test_kitchen_store.py` (73).
- **Visto en una copia aislada** (servidor 13400, página 13401, datos temporales, sin bot), con el reloj de la copia corrido
  a la mañana del 30/11 (la bolsa ya había cerrado) y datos reales de Alpaca, a 1366×768:
- una estrategia de volumen alto armada en AAPL 1m desde la pestaña Cocina del gráfico, con su ticket y la
    semiautomática encendida;
  - los Semáforos con la acción en el mapa, su línea de la sesión, «acción · diferido», «cierra en» con el reloj de las
    acciones y «Si se da» en acciones enteras;
  - la semiautomática con la señal de largo de las 11:29 de Nueva York: al simulador, a mercado, 52 acciones con su stop y
    su objetivo y el origen CENTRAL, llenada con la cinta a 353.99; la de corto de la misma vela quedó como «solo aviso»
    (una orden por acción).
- **Hallado al probarlo y corregido:** el simulador leía mal el día oficial (`.tape`) de una acción del núcleo, el que
  arma el repaso nocturno; hasta entonces solo había leído la cinta del minuto a minuto. La semiautomática no conseguía el
  precio y la señal quedaba como «solo aviso». Ahora `stock_sim._tape_cols` lo lee bien, con su prueba. También, la nota
  de la decisión daba la hora de la vela en milisegundos: ahora en hora de Nueva York.
- **Sin ver en pantalla:** una sesión en vivo con la bolsa abierta, Electron, los estilos Personalizado y Muhammad, una
  estrategia con bloques de order flow en una acción y el aviso de Windows de una señal de acción.
- Lo que sigue según el plan es la fase 6: Swing, sabios y reglas en vivo en acciones, y el almacén de acciones para el
  probador de App 1.

## Acciones en diferido: los detectores (01/12, fase 6)

**Pedido:** «Sí, sigue»: la fase 6 de `docs/PLAN_ACCIONES_SUITE.md`, después de que el usuario decidió el núcleo, el lado
del agresor y la historia (ver el plan, «Decisiones para el usuario»).

**El núcleo (decidido el 01/12):** 20 acciones de mayor capitalización y mejor rendimiento de 3 años (NVDA, AVGO, MU, AMD,
LLY, WMT, GOOGL, PLTR, AAPL, JPM, GE, META, ABBV, AMZN, JNJ, TSLA, PANW, MSFT, CSCO y COST). Es el núcleo de fábrica de
`stocks.py`; SPY, QQQ y los demás ETF quedan entre «las demás», con velas. La historia de 30 días se baja aparte con
`server/stock_history_run.py` (ver su encabezado), y después la de 60.

**El Swing y los sabios y SMC** (`stock_detect.py`): las mismas reglas del servidor de cripto (`swing_rules.detect` y
`wise_smc_watch.detect`, las de App 1) sobre las velas cerradas de las acciones del núcleo, al reloj de las acciones.
- **Las velas no son seguidas** (una noche, un fin de semana, la última vela de 1 h y de 4 h de la sesión, que cierra a
  las 16:00): para detectar se numeran seguidas y lo detectado vuelve a su hora real. Cada señal se conoce al cierre real
  de la vela que la confirma, aunque sea en la sesión siguiente. La regla solo cuenta velas: no cambia.
- De fábrica: el Swing en 15m y los sabios y SMC en 1h (en 4h hay dos velas por sesión). Se cambian desde su tarjeta.
- Se miran cada 30 s y anotan solo lo que se supo desde que arrancó la suite, como en cripto. Un proceso por carpeta.
- Rutas `/api/stocks/swing/*` y `/api/stocks/wsmc/*` (estado, configuración y registro), con la misma forma que las de
  cripto. Datos en `data/stocks/swing` y `data/stocks/wsmc`.

**Las reglas en vivo** (`rule_watch.RuleWatch` con `stocks=True`): Impulso y FVG nuevo en 4h; B1 no, porque usa el OI.
- Las velas de 4 horas empiezan a las 09:30 de Nueva York, como las del probador; la fuente dice cuál sigue en curso, y no
  se exige que sean seguidas: `rule_tester` ya trata una noche como en el probador.
- Solo las acciones que `rule_tester` reconoce como acciones (las que tienen velas en App 1): sin ellas usaría la comisión
  de Bybit. Por eso se bajó ABBV a App 1 (`alpaca_candles.py`), y **GE queda fuera**: App 1 la dejó sin velas a propósito
  por sus spin-offs. 19 de las 20.
- Se miran cada minuto del reloj de las acciones. Rutas `/api/stocks/rules/*` y datos en `data/stocks/rules`. Siguen a
  `SUITE_STOCKS`, no a `SUITE_RULES`.

**La página:** pestaña «Detectores» del panel de acciones de la Watchlist (`StockDetectorsTab` de `WatchSide.jsx`), con las
tarjetas de cripto. En acciones dicen «acciones», los sabios no ofrecen 1D y las reglas no hablan de B1.

**Lo que no se hizo de la fase 6: el order flow de las acciones en el probador de App 1.** El probador pide 60 días de
almacén (`MIN_STORE_DAYS`) y sus fases terminan antes del almacén de acciones (la fase 3 empieza el 01/07/2025; el almacén
nuevo tiene días desde noviembre de 2026), así que hoy no le daría nada. Además, el plan dice que lo toca otra sesión.
Queda para cuando haya 60 días.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nada se envía: anotan.
- **Pruebas:** `tests/stock_detect_checks.py` (20): con noches de por medio, lo mismo que la regla con velas seguidas, en
  su hora real y conocida al cierre real; vela a vela igual que de una sola vez; reiniciada a mitad de camino sin repetir;
  las reglas, vela a vela iguales al probador desde since. Pasan `rule_checks.py` (53), `run_checks.py` (48),
  `stocks_checks.py` (85), `central_stock_checks.py` (19), `stock_sim_checks.py` (48), `wise_smc_checks.py` (40),
  `swing_checks.py` (102), las de la página, y en App 1 `test_alpaca_candles.py` y `test_stocks.py` (12).
- **Visto en una copia aislada** (servidor 13400, página 13401, datos temporales, sin bot) con datos reales de Alpaca, el
  reloj de la copia corrido al 30/11 (la bolsa ya había cerrado) y su núcleo de 3 (AAPL, NVDA y SPY), a 1366×768 en
  Nítido y Oscuro:
  - entre las 12:00 y las 12:30 de Nueva York no anotó nada, y un cálculo aparte con las velas de Alpaca tampoco da nada;
  - el cálculo aparte prevé un swing alto de SPY conocido a las 12:45 y uno bajo de AAPL a las 13:00: con el reloj en las
    12:40, la copia los anotó, a 11 y 17 s de saberse, y salieron en la pestaña «Detectores»;
  - las reglas, «REGISTRANDO» las 3 acciones sin errores (la primera vuelta baja 400 días de velas: 59 s).
- **Hallado al verlo y corregido:** las reglas de las acciones se apagaban con `SUITE_RULES` (el de cripto): ahora siguen
  a `SUITE_STOCKS`.
- **Sin ver:** una sesión en vivo con la bolsa abierta, Electron y los estilos Personalizado y Muhammad.
- Lo que sigue según el plan es la fase 7: listo para el vivo, en datos (el grabador por WebSocket, el reloj sin atraso y la
  curación al momento), apagado.

## Acciones: listo para el vivo, los datos (01/12, fase 7)

**Pedido:** «Sí, sigue»: la fase 7 de `docs/PLAN_ACCIONES_SUITE.md`, lo del vivo que se construye y se prueba ya, y queda
apagado hasta pasar al plan de pago (ver el plan, «Listo para los trades reales»).

**Cómo se enciende:** `"stocks_live": "sip"` en `config/suite.json` (o `SUITE_STOCKS_LIVE=sip`), con Algo Trader Plus.
`"iex"` solo para probar: un exchange, cerca del 4 % del volumen, y escribiría ese volumen en el día en curso. De fábrica
`""`: todo sigue como en las fases 1 a 6, en diferido. `GET /api/stocks/live` dice si está encendido y su estado.

**El grabador** (`stock_stream.py`):
- Una conexión al WebSocket de Alpaca (`wss://stream.data.alpaca.markets/v2/<feed>`): la clave, y la suscripción a los
  trades y los quotes del núcleo, las velas de 1 minuto de todo el registro, y los estados (halts) y los LULD del núcleo.
  Alpaca suma sola las correcciones y las anulaciones de trades. Si se corta, vuelve a conectar (1 a 30 s) y anota el corte.
- **Las ráfagas se juntan por minuto** y cada minuto se escribe al terminar, con 2 s de gracia, en los mismos archivos y
  con el mismo código del minuto a minuto (`classify` con Lee-Ready seguido y `LiveDays.add`): la cinta, el almacén y el
  flujo del día en curso, y las velas de 1 minuto. Lo que ya lee el día en curso no cambia.
- **La curación al momento:** un minuto sale del WebSocket solo si la conexión estuvo arriba todo el minuto; si no (al
  arrancar, tras un corte), se pide al histórico del mismo feed, de a 5 minutos. Al arrancar se pone al día desde lo que
  el día ya tenía, o desde el inicio de la sesión.
- **Anulaciones y correcciones:** sacan o reemplazan el trade si su minuto todavía no se escribió; las de lo ya escrito
  quedan contadas y las arregla el repaso nocturno.
- **El minuto a minuto sigue de respaldo:** `LiveDays` no repite minutos (y ahora tiene un candado: lo escriben dos
  hilos), así que lo que el grabador ya escribió no se suma dos veces, y si el grabador se cae él lo completa con su atraso.
- Halts y LULD en `data/stocks/stream/halts.jsonl` y en el estado. Un solo proceso por carpeta (`stream.lock`).

**El reloj sin atraso:** con el vivo encendido, `stock_candles.lag_ms` es 0, la etiqueta del encabezado dice «En vivo» y
todo lo que lee `.cursor` del día en curso (velas, simulador, central y la ruta del reloj) lee `FrontierView`: lo más
adelantado entre el minuto a minuto y el grabador. La vela en curso de un minuto aparece al terminar el minuto (hasta
62 s).

**IMPORTANTE:**
- Apagado de fábrica: con `stocks_live` vacío nada de esto corre. La suite se reinicia sola al abrirla.
- **Pruebas:** `tests/stock_stream_checks.py` (16): el protocolo con un WebSocket falso (clave, suscripción, corte y
  reconexión); con minutos del WebSocket y del histórico mezclados (antes de suscribirse y un corte), la cinta queda
  idéntica byte a byte a armarla de una vez, y el almacén y el flujo iguales; lo que llega dentro de la gracia, las
  anulaciones y correcciones, el respaldo sin repetir, apagado de fábrica y, con `stocks_live`, el reloj sin atraso.
  Pasan `stocks_checks.py` (85), `stock_chart_checks.py` (58), `stock_sim_checks.py` (48), `stock_scanner_checks.py` (39),
  `central_stock_checks.py` (19), `stock_detect_checks.py` (20), `run_checks.py` (48) y `stockclock.test.mjs` (5).
- **Con el WebSocket real de IEX de Alpaca** (tus claves, solo leyendo, con la bolsa cerrada): aceptó la clave y la
  suscripción completa, también los estados y los LULD, y agregó por su cuenta las correcciones y las anulaciones.
  Sin la bolsa abierta no hubo flujo que ver.
- **Con un tramo real reproducido** (`replay_f7.py` del scratchpad de la sesión del 01/12): los 10 últimos minutos del
  30/11 de NVDA, TSLA, AAPL, AMD y PLTR, con el cierre (476,546 trades, 428,440 quotes y 55 velas: unos 1,500 mensajes por
  segundo), por un WebSocket falso con los mensajes reales y el grabador conectado:
  - a velocidad real: 608 s para 600 s de datos, 5 % de un núcleo (con el servidor falso), la escritura de cada minuto en
    0.48 s de mediana (1.2 s como mucho), el cursor nunca más de 63 s detrás;
  - a 5 veces (unos 7,500 mensajes por segundo): 126 s para 120 s de datos, 14 % de un núcleo, la escritura en 0.50 s;
  - en los dos, la cinta de las cinco idéntica byte a byte a armarla de una vez.
  Con las 20 del núcleo serían unas 4 veces esos mensajes: la escritura de un minuto rondaría 2 s, dentro del minuto.
- **Sin ver:** el flujo real con la bolsa abierta (IEX o SIP), el pre y el post en vivo, un halt real, una noche entera
  con el grabador, Electron y la página con «En vivo».
- Lo que sigue según el plan es la fase 8 (el bot con Alpaca), que otra sesión ya empezó el 30/11.

## Acciones: el ejecutor de las órdenes, el simulador o el bot con Alpaca (01/12)

**Pedido:** tras unir a main la fase 8 (el bot con Alpaca, PR #101), «Sí, empieza» con el cambio de ejecutor del plan:
que las órdenes de acciones puedan ir al bot con Alpaca en vez del simulador, apagado de fábrica.

**`stock_exec.py`:** una sola puerta para el panel de trading de acciones, las posiciones del gráfico y la semiautomática.
- `"stocks_executor": ""` (de fábrica): el simulador, como en las fases 3 a 5.
- `"stocks_executor": "bot"`: el bot con Alpaca, en su cuenta de Alpaca activa (paper o live). **Solo con los datos en
  vivo** (`stocks_live`): con el reloj 17.5 minutos atrás la señal llegaría vieja y su precio no sería el del mercado (el
  bot la frenaría igual). Sin el vivo sigue con el simulador, lo escribe al arrancar y la ruta lo dice en `note`.
- **La misma orden:** el ejecutor «bot» traduce la de la suite a `/api/stocks/order` del bot con `ENVIAR_ORDEN_REAL`:
  long/short a Buy/Sell, mercado o Limit con su precio, acciones enteras, stop, objetivo, «cerrar antes del cierre» con su
  vigencia (day o gtc), el precio de la señal y, desde la semiautomática, CENTRAL, el patrón, la clave de la señal (sin
  duplicar) y su hora. Sin entrada stop: el bracket de Alpaca no la tiene. Un rechazo del bot vuelve con su motivo.
- **Su estado con la forma del simulador:** las posiciones (`pos:<acción>:<lado>`) y las entradas pendientes
  (`ord:<acción>:<id>`), sin las patas; cerrar, cancelar y mover van a las rutas del bot con `CERRAR_POSICION`,
  `CANCELAR_ORDEN` y `MOVER_STOP`. El stop no se quita.
- Rutas `/api/stocks/exec/state`, `/order` y `/{id}/{acción}`. Las de `/api/stocks/sim/*` siguen (imágenes, notas,
  journal y medidas del entrenamiento).

**La página:** `simBook.js` lee `/api/stocks/exec/state`. Con el bot, el panel dice «Panel de Trading · ALPACA PAPER» (o
LIVE), la confirmación «en ALPACA PAPER (papel)» o «(DINERO REAL)», el botón «Enviar al bot», y una entrada stop queda
frenada. Las imágenes de apertura y cierre del gráfico y el P&L del Journal de entrenamiento no toman las de Alpaca.

**IMPORTANTE:**
- Apagado de fábrica. Para usarlo: el bot con su cuenta de Alpaca activa (paper), `"stocks_live": "sip"` (plan de pago)
  y `"stocks_executor": "bot"`. Los orígenes automáticos de acciones vienen bloqueados en el bot: la semiautomática con
  acciones necesita además CENTRAL permitido para Alpaca.
- **Pruebas:** `tests/stock_exec_checks.py` (18), con un simulador y un bot falsos: de fábrica el simulador; el «bot» sin
  el vivo; la traducción de cada orden y de cada acción; el estado; la semiautomática por el ejecutor. Pasan
  `kitchen_auto_checks.py` (48), `central_stock_checks.py` (22), `stock_sim_checks.py` (48), `stock_stream_checks.py`
  (16), `run_checks.py` (49), `bot_checks.py` (66) y las de la página, y la página se arma.
- **Visto en una copia aislada** con el ejecutor de fábrica: el panel y la orden de AAPL en el gráfico por la ruta nueva,
  como antes.
- **Sin probar con el bot real ni con Alpaca paper:** pedir órdenes en tu cuenta paper es algo que se pregunta antes.
- **Falta:** la decisión (imagen y lo elegido) de una orden de Alpaca en un journal, y la Cabina del Bot con las
  posiciones de Alpaca.

## Activos, la decisión de Alpaca en el Journal y Alpaca en la Cabina (02/12)

**Pedido:** lo que quedaba del plan de acciones que no espera al plan de pago: «Monedas» pasa a «Activos», la decisión de
una orden de Alpaca en un journal y las posiciones de Alpaca en la Cabina. Además, la historia de 60 días del núcleo.

- **Activos** (el módulo «Monedas», con su mismo `modulo=monedas`): arriba, «Cripto» (lo de siempre) o «Acciones»
  (`StockAssets.jsx`, guardado por pestaña en `suite_activos_<n>`). Por acción del registro:
  - grupo (núcleo con order flow completo, o solo velas) y cómo se sabe el lado del agresor (Lee-Ready con el NBBO, o la
    regla del tick);
  - días oficiales (con su cinta entre paréntesis), desde y hasta, días en curso grabados, velas de App 1, lo que ocupa
    (oficial, en curso y velas) y lo que espera en la cola de la historia;
  - «Al núcleo…» y «Sacar del núcleo…», con confirmación y la palabra `CAMBIAR_NUCLEO`: cambia lo que baja el minuto a
    minuto. El núcleo no queda vacío;
  - «Bajar 30 días…», «Bajar 60 días…» y «Detener» de la historia del núcleo (las rutas de siempre).
  - Servidor: `stock_assets.py`, `GET /api/stocks/assets` (mide el disco, se guarda 60 s) y `POST /api/stocks/assets/{ACC}`.
- **La decisión de una orden de Alpaca:** con el ejecutor «bot», `BotStockExec.place` guarda la decisión del panel
  (imagen, lo elegido, la orden y la nota) en el journal de la suite (`journal_store`, como la de Bybit) con el número de
  la orden de Alpaca, y `merge` la une al trade que esa orden abrió (`open_order_id` del journal de Alpaca del bot). Si
  falla, la orden ya quedó y solo se pierde la decisión. La semiautomática no lleva decisión.
- **Journal › fuente «Alpaca (acciones)»:** `GET /api/stocks/exec/journal?days=` (el journal de Alpaca del bot, con la
  decisión unida) y `POST /api/stocks/exec/journal/sync`. Se ve aunque el ejecutor sea el simulador. Las notas van al bot
  (su ruta ya acepta los trades `alpaca:`). Sin las 58 medidas (son de las velas de cripto), sin la regla del laboratorio
  y sin P&L abierto en la lista (está en la Cabina).
- **La Cabina** (`AlpacaCabin.jsx`, bajo «Posiciones y órdenes»): si el bot tiene una cuenta de Alpaca activa, sus
  posiciones (entrada, ahora, SL, TP y P&L) y sus entradas pendientes, con «Mover SL», «TP», «Cerrar…» y «Cancelar…»
  (confirmación propia con la cuenta, paper o LIVE, y las palabras de siempre). `GET /api/stocks/exec/alpaca` y
  `POST /api/stocks/exec/alpaca/{id}/{acción}`, también con el simulador de ejecutor: lo que haya en la cuenta se ve y
  se maneja igual. El stop no se quita.
- **La historia de 60 días** se pidió a la suite del usuario el 02/12: 600 días nuevos del núcleo, unas 17 horas.
- **Pruebas:** `stock_exec_checks.py` suma 13 (31): la decisión guardada y unida, el journal y la Cabina con el simulador
  de ejecutor, cerrar con su palabra, y Activos (días, MB, cola, pasar al núcleo con su palabra). Pasan `run_checks.py`
  (49), `bot_checks.py` (66), `journal_checks.py` (89), `coins_checks.py` (94), `kitchen_auto_checks.py` (48),
  `stocks_checks.py` (85) y las de la página, y la página se arma.
- **Visto en una copia aislada** (servidor 13400, página 13401, bot falso en 13499): Activos › Acciones con KO pasada al
  núcleo y devuelta; la Cabina con una posición de AAPL y una Limit de NVDA, y «Cerrar…» que llegó al bot falso una vez
  con `CERRAR_POSICION`; el Journal con la fuente Alpaca. A 800×600 en Nítido.
- **Sin ver:** una decisión unida en pantalla (solo con las pruebas), Electron, los estilos oscuros, y nada contra el bot
  real ni Alpaca paper.
- **El order flow de las acciones en el probador de App 1:** hecho después, el mismo día (sección siguiente).

## El periodo largo para el probador, y practicar en vivo con Alpaca paper (02/12)

**Pedido del usuario:** «para el probador podríamos manejar inicialmente sólo 3 acciones, pueden ser Apple, nvidia y
google. Bajaríamos de ellas los días completos desde 2023-25. De las otras las dejamos como están [...] Que tengamos la
opción de escoger otras acciones», y «haz lo que falta para que podamos pasar a hacer trades simulados pero en vivo, para
poder empezar a practicar en demo».

### El periodo largo

- **Cola** (`stock_history.enqueue_range`, `kind: "rango"`): los días de bolsa de un periodo de unas acciones, siempre con
  Lee-Ready (también una acción fuera del núcleo: es lo que usa el núcleo en vivo). Van del más nuevo al más viejo, después
  del repaso nocturno y de la historia reciente (`_next_job` toma el día más nuevo). Los días que ya están no se repiten.
  `stop_range(acción)` y `range_status()`. La cola guarda hasta 30,000 trabajos en espera (antes 5,000).
- **Calendario de años viejos** (`MarketCalendar.extend`): el de siempre cubre 400 días; el periodo pide a Alpaca el de
  sus fechas y lo guarda aparte (`data/stocks/calendar_extra.json`), así un feriado no gasta pedidos y los cierres a las
  13:00 quedan bien. El de siempre no lo pisa. Sin red, esos días quedan como días hábiles.
- **Rutas:** `POST /api/stocks/history/range` (`symbols` del registro, hasta 10; `from` y `to` desde 2016 y a lo sumo 6
  años; palabra `BAJAR_HISTORIA`) y `POST /api/stocks/history/range/stop` (`symbol` o todas). `/api/stocks/history` trae
  `range` por acción.
- **Activos › Acciones:** la sección «Historia para el probador de App 1» con las fechas (2023-01-01 a 2025-12-31 de
  fábrica), «Bajar AAPL, NVDA y GOOGL…», «Detener el periodo», y «Periodo…» o «Detener periodo…» en cada fila. La columna
  «Probador (fases 1 · 2 · 3)» dice los días de su almacén en cada fase (cortes 2024-01-01 y 2025-07-01). La confirmación
  dice cuántos días, lo que ocuparían (con lo que ocupan sus días bajados) y unas 30 por hora.
- **Medido** (los días de octubre y noviembre de 2026 en la suite del usuario): un día ocupa 3.9 MB en AAPL, 15.2 en NVDA y
  4.6 en GOOGL (el texto de antes, «50 a 150 MB», era una estimación equivocada). Con 3 trabajadores, un día de estas
  acciones tarda unos 500 s y 266 pedidos: los ~2,250 días de 2023 a 2025 son unas 18 GB y unas 75 horas con la suite
  abierta (2023 tenía menos trades: algo menos).
- **En el probador de App 1:** ver `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, «Acciones en el probador», «El
  order flow de las acciones (02/12)».

### Practicar en vivo con Alpaca paper

Lo que faltaba de programar para el «paso a real», con lo de la fase 8 del bot ya en main:

- **Bot › Configuración › Acciones (Alpaca)** (`AlpacaConfig.jsx`), en tres pasos con su LISTO o FALTA:
  1. **la cuenta de Alpaca del bot:** las de Alpaca con su modo (PAPER o LIVE), patrimonio, poder de compra y posiciones;
     «Agregar la paper con las claves de la suite…» (las de datos de `config/suite.json`, del servidor al bot: la página
     no las ve), agregar otra con sus claves y su modo, «Usar esta…» y «Apagar Alpaca…»;
  2. **los datos de las acciones** (`stocks_live`): apagado (diferido 17.5 minutos), IEX (en vivo y gratis, un solo
     exchange) o SIP (plan de pago). Dice cuál corre y cuál vale al reiniciar;
  3. **el ejecutor** (`stocks_executor`): el simulador o el bot con Alpaca.

  Abajo, los ajustes de las acciones del bot (riesgo de fábrica, órdenes automáticas por día, valor máximo, minutos antes
  del cierre, spread y cuánto se aleja el precio), los orígenes automáticos de acciones (CENTRAL y los demás, bloqueados
  de fábrica) y «Cuentas LIVE» (`live_allowed`).
- **Servidor:**
  - `bot_routes`: `GET /api/bot/accounts?broker=alpaca|all`; `POST /api/bot/accounts` acepta `broker: "alpaca"` y
    `mode`; `POST /api/bot/accounts/alpaca-from-suite`; `GET/POST /api/bot/stocks/settings` (solo los ajustes conocidos;
    encender `live_allowed` pide además `"live": "PERMITIR_LIVE"`); `GET /api/bot/stocks/status` y
    `POST /api/bot/stocks/account/deactivate` (`CAMBIAR_CUENTA`).
  - `main.py`: `GET /api/stocks/exec/config` (lo guardado, lo que corre y si una variable `SUITE_*` lo tapa) y
    `POST /api/stocks/exec/config` (`live` y `executor`, con `CAMBIAR_CONFIG`; el ejecutor «bot» pide además
    `"orders": "ENVIAR_ORDEN_REAL"`). `settings.save_keys` cambia solo esas claves de `config/suite.json`, con temporal y
    reemplazo. **Vale al reiniciar la suite:** el grabador y el ejecutor arrancan con ella.
- **Con IEX:** el precio va en vivo, pero el volumen, los footprints y el order flow del día salen de un solo exchange (del
  2 al 4 % del volumen) hasta que el repaso de la noche baja el día completo del SIP: el minuto a minuto diferido no
  vuelve a escribir los minutos que ya grabó el vivo. Para practicar entradas y salidas sirve; para leer order flow, no.
- **Para practicar** (lo que hace el usuario): reiniciar el bot (el que corría el 02/12 era de antes de la fase 8, sin
  las rutas de acciones); en la suite, agregar la paper con las claves de la suite y activarla, elegir IEX y el ejecutor
  «bot», y reiniciar la suite. El panel de acciones manda entonces las órdenes a Alpaca paper, la Cabina muestra la
  cuenta y el Journal la fuente Alpaca. La semiautomática de los Semáforos manda al bot solo si además se permite CENTRAL.
- **Pruebas:** `stock_exec_checks.py` suma 22 (53): el calendario viejo (el feriado, guardado, sin pisarlo), la cola del
  periodo (días, Lee-Ready, sin repetir, orden, detener y guardado), sus rutas, las cuentas de Alpaca, la paper con las
  claves de la suite (sin que la respuesta las traiga), `PERMITIR_LIVE`, los orígenes, apagar Alpaca, y el vivo y el
  ejecutor guardados en un `suite.json` de prueba sin tocar sus otras claves. Pasan `stocks_checks.py` (85),
  `run_checks.py` (49), `bot_checks.py` (66), `coins_checks.py` (94), `kitchen_auto_checks.py` (48),
  `central_stock_checks.py` (22), `stock_sim_checks.py` (48) y las de la página, y la página se arma.
- **Visto en una copia aislada** (servidor 13400 con una copia de `suite.json`, página 13401, bot falso en 13499, a
  1366×768): la paper agregada con las claves de la suite y activada, IEX y el ejecutor «bot» guardados; al reiniciar la
  copia, los dos «CORRIENDO» con el WebSocket de IEX conectado (con la bolsa abierta, solo lectura) y los tres pasos en
  LISTO; CENTRAL permitido en el bot falso; Activos con la sección del periodo y la columna de las fases.
- **Sin ver:** una orden real a Alpaca paper (pide el visto bueno del usuario), el bot real con esta sección, el periodo
  bajando de verdad, Electron y los estilos oscuros.

## La regla del laboratorio y las medidas en dibujos (04/12)

Pedido del usuario: las pestañas «Regla del laboratorio» y «Medidas» de la ficha del trade eran texto. Prototipo en un
lienzo de claude.ai y después en la ficha, con el rojo en pastel.

- **`web/src/JournalVisual.jsx`:** `ReadingVisual({ data, symbol })` recibe lo de `/api/journal/reading/<id>` tal cual
  (`rows`, `conditions`, `coverage`, `reading.oi.blocks`, `reading.vpa.frames`); `MeasuresVisual({ catalog, values,
  closeValues, empty, compare })` recibe las medidas de un momento (las de `momentValues`). `JournalParts.jsx` conserva
  los avisos y el selector de momentos; «Comparar» (antes «Los tres») parte cada celda en decidir | cerrar.
- **Dirección de una medida (`isDirectional`):** su nombre dice «a favor», o es `ctx_`/`vol_bias_`; no cuentan
  `value_pos`, `smc_place`, `smc_ob`, `w_of_` ni el libro salvo el desequilibrio. El catálogo de App 1 (`measures.py`,
  cuarto campo) dice qué se voltea en un corto, que no es lo mismo: `poc_dist` se voltea pero no es «a favor».
- **Fuerza:** `|valor| / scaleOf` hasta 1; menos de 0.15 es «sin inclinarse»; las de −1/0/1 llegan como máximo a 0.8
  para no tapar a las continuas en «Lo que más empuja». Fuera de lo normal (ámbar): «veces» o «contra sus últimas» ≥ 1.5.
- **Mapa por marco:** un grupo va a mapa si tiene medidas de dos marcos o más que llevan el marco en su nombre
  (` 15m`, ` 1h`, ` 4h`); el resto va a fichas. Así el OI («en 1 hora») y el delta de 4 horas quedan en fichas.
- **Colores:** clases `jv-*` en `ux.css` con `color-mix` sobre `--ux-*` (Chromium 111+). Rojo: `--jv-down` (42% de
  `--ux-down` con la tarjeta) y celdas de 9 a 30%; verde de 14 a 54%.
- **Guía:** `docs/guias/GUIA_REGLA_Y_MEDIDAS.pdf`, se rehace como dice `docs/guias/regla-y-medidas/LEEME.md`.
## Instalada en otro PC (04/12/2026)

`server/settings.py`: `orderflow_data` de fábrica es `ORDERFLOW_DATA` (o la ruta de siempre); con `ALTAGRACIA_HOME` o
`<raíz>/instalacion.json` (instalador de la carpeta 16), `config/suite.json` (con Alpaca) es `<home>/config/suite.json`,
los datos `<home>/suite` y el almacén `<home>/OrderFlowData`. `SUITE_CONFIG` y las demás `SUITE_*` siguen mandando.

## El servidor ya no deja de escuchar (04/12)

`server/accept_guard.py`, instalado en `main.py` antes de `uvicorn.run`: en Windows, `BaseProactorEventLoop._start_serving`
cierra el socket que escucha ante cualquier `OSError` del accept. Con WinError 64 (el cliente se fue a mitad del accept)
el proceso seguía vivo y grabando, pero el 13000 no aceptaba a nadie. El bucle de reemplazo descarta esa conexión con
64, 1236, 10053 y 10054 y sigue; el resto, igual que Python. Si una versión nueva de Python cambia `_start_serving`,
revisar que la copia siga igual a la suya.

## Avisos de posiciones abiertas por Telegram y correo (04/12)

Pedido para la app 15: avisar cada posición que se abre (manual, semiautomática o automática), a Telegram con la orden y
la imagen del journal, y al correo con la información del trade.

- **`server/trade_notify.py`** (`TradeNotifier`): cada 5 s lee `/api/journal/trades?days=3` del bot (solo lee). Un
  `trade_id` nuevo, no `pre_existing` y abierto hace menos de 15 min (`FRESH_MS`) dispara el aviso. La primera vuelta es
  línea de base; los vistos quedan en `data/notify/seen.json` (al reiniciar avisa lo abierto en los últimos 15 min).
  Corre siempre, aparte del vigilante del celular (que solo corre con la puerta móvil); `SUITE_NOTIFY=0` lo apaga.
- **Grupo:** `MANUAL` → manual; `CENTRAL` → `central.order_reading(...)["action"]["via"]`: `auto` automática, si no
  semiautomática (ticket); lo demás (Watchlist, Analizador, Order Flow, externa) → otras. Cada grupo con su interruptor.
- **Imagen:** une el trade con `JournalStore.merge` cada 5 s hasta 75 s (`IMAGE_WAIT_S`) esperando la `open` (la toma la
  página, también fuera de pantalla con `OffscreenCapture`, hasta ~35 s); sin ella usa la de la `decision`. En esa espera
  también llega el SL del método secuencial.
- **Telegram:** `sendPhoto` (o `sendDocument` si pasa de 10 MB) con pie en HTML de hasta 1024 caracteres; sin imagen,
  `sendMessage`. Por el `httpx` del servidor. Los errores no muestran el token.
- **Correo:** `smtplib` en un hilo (STARTTLS, SSL o nada), texto y HTML con la tabla del trade (`summary()`), la imagen
  adjunta. Cada canal se reintenta una vez a los 10 s y uno que falla no frena al otro.
- **Ajustes:** `data/notify/config.json` (token y clave en claro en este PC; `GET /api/notify` solo dice si están).
  `POST /api/notify/config` (`GUARDAR_AVISOS`; un secreto vacío deja el guardado) y `POST /api/notify/test`
  (`ENVIAR_AVISO_PRUEBA`, con un trade de ejemplo). Lo enviado, en `data/notify/sent.jsonl` (últimos 20 en la página).
- **Cierres (04/12, pedido del usuario):** `status == "closed"` nuevo (y `closed_at` de menos de 15 min) da `("close", id)`; espera la imagen `close` y manda `close_summary` (P&L neto y R del bot, salida, «salida por» comparando la salida con el SL y el TP a 0.15 %, duración). Si abrió y cerró entre dos lecturas, el cierre espera el aviso de apertura. `seen.json` pasa a `{"open", "closed"}`; el de antes toma los cierres como base. Interruptores `events.open` y `events.close`.
- **Página:** Bot › Configuración › «Avisos (Telegram y correo)» (`web/src/NotifyConfig.jsx`).
- **Pruebas:** `tests/notify_checks.py` (26): base, grupos, imagen, sin imagen, canal caído, secretos, Telegram falso
  (`httpx.MockTransport`) y SMTP falso. `run_checks.py` corre con `SUITE_NOTIFY=0`. La sección se vio en el navegador con
  una suite aislada (puerto 13700, datos temporales, bot falso): guardar y encender sin errores. **Sin probar** contra
  Telegram ni un correo reales (faltan el token y la cuenta del usuario).

## El cuadro de confirmar orden, en el body (04/12)

- `.backtesting-sidebar` (CSS de App 1) lleva `transform: translateX(0)` para su animación, y un `transform` hace que un `position: fixed` de adentro se mida contra la barra y no contra la ventana. El cuadro de confirmar de `TradingPanel.jsx` y `StockTradingPanel.jsx` quedaba encerrado en los 340 px del panel, cortado por los lados.
- Los dos se dibujan ahora con `createPortal(..., document.body)`, como el cuadro emergente de la cocina. Un cuadro fijo nuevo dentro de la barra lateral necesita lo mismo.
- Fuera de la barra se vio que la tabla salía del cuadro: `.bot-table` no parte el texto y «Pierde / gana» pasa de 360 px. `.suite-confirm .bot-table td:last-child` lo parte (`suite.css`); en la barra no se notaba porque la recortaba.



## Trades de prueba apartados del journal (04/12)

Pedido del usuario: en el debug se abren trades solo para probar la app; elegirlos para que no cuenten en los análisis, archivarlos o borrarlos.

- **Dónde vive la marca:** `data/journal/marks.json` (`JournalStore.marks`, `set_marks`, `apply_marks`), `{trade_id: {state, at}}`, escrito entero con `.tmp` y `replace`. `state`: `excluded` (sigue en la lista, no cuenta), `archived` (fuera de la lista salvo con su filtro, no cuenta) o `deleted` (fuera de todo). Sirve para Bybit, Alpaca (`alpaca:…`) y el entrenamiento (`sim-…`).
- **Por qué no se borra en el bot:** su `trades.jsonl` solo se agrega y su sincronización con Bybit (`journal_sync`, 7 días) traería el cierre de vuelta como trade sin apertura. Un borrado no vuelve desde la página (`set_marks` lo ignora al devolver); quitar su línea del archivo sí.
- **`POST /api/journal/marks`** `{trade_ids: [...hasta 1000], state: "excluded"|"archived"|"deleted"|""}` → `{changed}`.
- **Filtro en las rutas** (`apply_marks(trades, keep)`):
  - `/api/bot/journal`, `/api/stocks/exec/journal` y `/api/stocks/sim/journal`: sin `marked`, `keep="open"`: sin los apartados, salvo los abiertos (son posiciones de verdad: la cabina y las imágenes de cierre de `ChartView` necesitan su origen y su SL). Con `marked=1` (solo la página del Journal), `keep="listed"`: todos menos los borrados, con `mark`.
  - `journal_routes.trades(days, keep="none")`: informe, tabla de medidas y todo el seguimiento (`journal_insights`) sin ningún apartado. `trade_by_id` usa `"listed"` (la ficha de un excluido sigue con medidas, regla y radiografía) y la radiografía en vivo `"open"`.
- **Página:** `JournalView` separa `listed` (con marcas, para la lista) de `all` (sin ellas: Resumen, Días, Informes, filtros de cifras). `JournalTrades`: «Seleccionar» con su barra (Excluir, Archivar, Devolver, Borrar… con confirmación), filtros «Excluidos» y «Archivados» si hay alguno, filas atenuadas con «FUERA»/«ARCHIVADO», y «Devolver a los análisis» en la ficha. `listGroups` suma el día sin los apartados (`total.apart`).
- **Rápido aunque el servidor esté ocupado** (04/12, «el proceso de borrado o de selección es muy lento»). El log mostraba al servidor entero parado a ratos (`/api/suite/status` de 10 a 20 s, junto al seguimiento de 365 días y las velas del gráfico); el bot responde en 0.01 s. Por eso:
  - `markTrades` cambia `data` al instante y guarda detrás (`markChain`, de a una, sin `busy`); al terminar vuelve a leer. `markGen` descarta una lectura empezada antes de la última marca. Si el POST falla, avisa y la lectura deja la lista como está en el servidor.
  - `TradeRow` y `TradeSheet` van con `React.memo` y funciones estables (`latest`, `onRow`): un clic redibuja solo su fila. Medido con 300 trades y la ficha abierta: de 32 ms a 3 ms por clic.
  - Probado con un servidor aislado que tarda 6 s en cada pedido del journal: la lista cambia en el mismo clic y el servidor queda igual 15 s después.
- **En firme o de prueba al enviar** (04/12, «Podemos dejar una opción de los tickets para que se pueda escoger si son trades de prueba o en firmes?»):
  - **Ticket** (`clean_ticket`, campo `test`) y **automática** (`set_automatic`, `test` en su item, también al leer `auto.json`): `KitchenAuto.on_signal` pone `test` en la acción enviada y llama `on_test(order_id, order_link_id)`; `main.py` lo conecta a `JOURNAL.note_test_order`, que agrega una línea a `data/journal/test_orders.jsonl`. Vale para las acciones (el número de la orden del simulador o de Alpaca).
  - **Panel de trading** (`TradingPanel.jsx`): fila «Trade» con «En firme / De prueba» en el cuadro de confirmar, recordada en `localStorage` (`suite_trade_test`); `ChartView.handleDecision` manda `test: true` en la decisión, y `clean_context` la guarda.
  - **Journal:** `JournalStore.is_test` (la decisión con `test`, o `open_order_id`, `open_order_link_id` o `trade_id` en el registro) pone `test` en el trade, y `apply_marks` lo trata como `excluded` salvo una marca explícita. `counted` (estado nuevo, solo guardado) es un trade de prueba devuelto: cuenta. La página manda `counted` al devolver uno de prueba, muestra «PRUEBA» y el filtro «De prueba», y en la ficha «Sacarlo otra vez».
  - Sin la opción: el panel de acciones (`StockTradingPanel.jsx`).
  - Pruebas: 3 nuevas en `journal_checks.py` (117) y 4 en `kitchen_auto_checks.py` (101). Probado en el navegador con el bot falso: el cuadro de confirmar con «Trade», la decisión guardada con `test`, el filtro, «Devolver» (queda `counted`) y borrar todos los de prueba.
- **Sin tocar:** la puerta móvil (`mobile_gate.py`), los avisos (`trade_notify.py`) y `mobile_events.py` leen el journal del bot directo y siguen viendo todos los trades.
- **Pruebas:** `tests/journal_checks.py` (8 nuevas, 114 de 114). Probado en el navegador con un servidor aislado y un bot falso: excluir, archivar, borrar y devolver; Resumen y la barra «Hoy» sin los apartados.

## El servidor ya no se para con el trabajo de fondo (04/12)

En `15.AltagraciaUnificada/data/registros/suite.log` había muchos «pedido lento» de rutas livianas: `/api/suite/status` de 10 a 20 s, y `/api/bot/overview`, `/api/bot/positions` y `/api/ticker` de 7 a 18 s (algunos con 504). Pasaba sobre todo con los Informes del Journal de 365 días y las velas del gráfico, pero el bot directo respondía en 0.01 s.

**Cómo se midió** (copia aislada: `SUITE_DATA_DIR` con una copia de `data/`, `SUITE_ORDERFLOW_DATA` temporal, `SUITE_CONFIG` vacío, `SUITE_NOTIFY=0` y un bot falso que solo lee; los grabadores escriben en la carpeta temporal). Un vigilante en otro hilo vuelca la pila del bucle cada vez que se atrasa más de 0.25 s:
- **El servidor real** (`/api/suite/cpu` y `psutil` por hilo) usa ~1 núcleo. La mayor parte está en hilos de fondo: `dx_watch.check_symbol` → `of_elements.detect`, `coin_history.scan` y los Elementos OF. El hilo principal usa ~0.25 de núcleo.
- **En la copia, sin carga de fondo:** el bot responde en 0.03 s y no hay paradas.
- **Con un hilo de Python ocupado** (simula lo de arriba) **y los grabadores:** el bucle se atrasa hasta 9.6 s (y hasta 20 s con dos hilos), casi siempre leyendo SSL o descomprimiendo los WebSocket del libro, y los pedidos al bot pasan de 60 s.
- **Causa:** el GIL. Python corre un hilo a la vez. El bucle suelta el turno en cada lectura de red y, con otro hilo ocupado, esperaba 5 ms (el intervalo de fábrica) para recuperarlo. Con cientos de mensajes del libro por segundo, el bucle se atrasaba sin fin y todo lo que atiende esperaba detrás.

**Arreglos:**
1. **`main.py`: `sys.setswitchinterval(0.0005)`** (`SUITE_SWITCH_INTERVAL` lo cambia): el bucle recupera el turno en 0.5 ms. En la misma prueba con un hilo ocupado, el bot pasa a 0.05 s de mediana y el bucle no se para más de 0.3 s.
2. **`/api/suite/status`:** con el 11000 apagado, Windows tarda 2 s en negar la conexión, y el estado esperaba eso en cada pedido (en el servidor real respondía en 2.04 s aun en reposo). Ahora pregunta con 0.5 s de conexión y guarda la respuesta 30 s (`_STORE_INFO["tape"]`). En reposo responde en 0.05 s.
3. **Dos filas para Bybit (`candles.py`):** `bybit_turn` tiene la fila de fondo (scanner, fotos del libro, Swing, informes) y la de la página (`PAGE_LANE`, un `ContextVar`). El middleware `_local_only` lo pone en todos los pedidos HTTP menos `/api/journal/…`. Cada fila tiene su límite de `BYBIT_PER_SECOND`: entre las dos son a lo sumo 20 por segundo, lejos de los 600 cada 5 s que permite Bybit por IP en los datos públicos. Las tareas que nacen dentro de un pedido de la página heredan su fila.
4. **`journal_insights.py`:**
   - `simulated` corre una a la vez (`sim_lock`): los cuatro informes que simulan señales (señales, vivo contra backtest, bloques y régimen) pedían a la vez las velas de las mismas 12 señales.
   - Lo de una señal aún abierta se guarda `SIM_MEMO_S` (120 s).
   - Las velas de los informes (`bg_klines`, `bg_candles`) tienen a lo sumo `BACKGROUND_BYBIT` (2) pedidos en la fila.
   - `trade_regime.block_labels` del régimen de 4h corre en otro hilo (paraba el bucle unas décimas).

**Medido después** (copia aislada, un hilo ocupado todo el tiempo y los grabadores, peor que el servidor real; los informes de 365 días y las cinco velas del gráfico a la vez, dos rondas):
- `/api/suite/status`: 0.20 s de mediana y 0.82 s en el p90 durante la carga (máximo 4 s); 0.05 s al terminar.
- El bot: 0.05 s. La parada más larga del bucle: 0.98 s.
- Las velas del gráfico siguen en 4-6 s con la carga. Sin carga, en esa copia, ya tardaban 2.5-3.8 s: es lo que tarda Bybit en mandarlas.
- El régimen de 365 días, la primera vez, tarda más (71 s; antes 46 s), porque baja de a 2 pedidos las velas de 4h de cada moneda. Después responde en 0.3 s: lo guarda 30 minutos.

**Lo que queda:** el trabajo de fondo sigue gastando ~1 núcleo (DX al cierre de cada 30 min y sus reintentos, la vuelta de `coin_history` cada 20 s). Si las paradas vuelven, hay que bajar ese gasto o pasarlo a otro proceso. `/api/suite/cpu` lo mide, pero cuenta como «ocupado» al hilo que espera el GIL: para el uso real de cada hilo, `psutil.Process(pid).threads()`.

**Pruebas:** `tests/swing_checks.py` tiene una nueva: el pedido de la página no espera la fila de fondo.
