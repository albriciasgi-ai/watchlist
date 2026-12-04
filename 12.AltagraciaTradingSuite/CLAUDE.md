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

## Puertos

| Proceso | Puerto | Arranque |
|---|---|---|
| Servidor de la suite | 13000 | `C:\Python314\python.exe -B server\main.py` (o `INICIAR.bat`) |
| Frontend en desarrollo | 13001 | `cd web` y `npx vite` |
| Bot | 5000 | el de siempre |
| Backend de Order Flow (graba trades) | 11000 | el de siempre |

---

## Notas técnicas

El detalle de esta carpeta (antes en este archivo) está en `NOTAS_TECNICAS.md`, sin cambios. No se carga solo:
leer con Grep la sección que haga falta. Una referencia a «CLAUDE.md sección X» de esta carpeta está ahí.
Lo nuevo se documenta en `NOTAS_TECNICAS.md`; aquí solo lo esencial.

Secciones:

- Qué es
- Reglas de diseño (fijadas con el usuario)
- Estructura
- Puertos
- Servidor
- Servidor más liviano (01/12)
- Gráfico en vivo
- Correcciones tras la primera prueba del usuario (12/11)
- Correcciones tras la prueba del journal (12/11)
- Panel de trading
- Posiciones en el gráfico
- Configuración del bot
- Cuentas de Bybit
- Journal
- Módulo del bot
- Swing del servidor (paso 5)
- Watchlist (paso 5, parte C)
- Pedidos tras probar la Watchlist (13/11)
- Nube contra el archivo oficial (13/11)
- Libro completo (13/11)
- Mapa de liquidez (13/11)
- Price ladder en la pestaña "Mapa" (14/11)
- Footprints: franjas con zoom, mínimo relativo y perfil de delta (14/11)
- Niveles de liquidez sostenida (14/11)
- Mapa con compra y venta por separado (14/11)
- Retiro cerca y defensa de zona (14/11)
- Menú "Capas", filtro, zonas automáticas y absorción y barrido del libro (14/11)
- Ladder para ejecutar (14/11)
- Stop y objetivo desde el ladder, y cinta de operaciones grandes (14/11)
- Órdenes de la cinta como líneas en el gráfico (14/11)
- Marcos de 1 día, 1 semana y 1 mes (16/11)
- Sabios de Williams y estructura SMC (20/11)
- Puerta móvil (21/11): fase 1 de la app Android
- Hyperliquid (21/11)
- Reglas en vivo (24/11)
- DX en vivo (22/11)
- Scanner (22/11)
- Monedas (23/11): un solo registro de lo que se guarda de cada moneda
- Seguimiento del scanner (24/11)
- Central de estrategias en vivo (28/11)
- Bot, Journal y Semáforos (29/11)
- Watchlist y Semáforos como mapa (29/11)
- Actividad del Bot hasta todo el historial, y el clic del mapa (29/11)
- La tira de los Semáforos y el fucsia (01/12)
- Escritorio (Electron)
- Pruebas
- Alpaca: acciones de EE. UU. (19/11)
- Acciones en diferido: los datos (30/11, fase 1)
- Acciones en diferido: el gráfico (30/11, fase 2)
- Acciones en diferido: el simulador y el journal de entrenamiento (01/12, fase 3)
- Acciones en diferido: el scanner (01/12, fase 4)
- Acciones en diferido: la cocina, la central y los semáforos (01/12, fase 5)
- Acciones en diferido: los detectores (01/12, fase 6)
- Acciones: listo para el vivo, los datos (01/12, fase 7)
- Acciones: el ejecutor de las órdenes, el simulador o el bot con Alpaca (01/12)
- Activos, la decisión de Alpaca en el Journal y Alpaca en la Cabina (02/12)
- El periodo largo para el probador, y practicar en vivo con Alpaca paper (02/12)
- La regla del laboratorio y las medidas en dibujos (04/12)
- Trades de prueba apartados del journal (04/12)
- El servidor ya no se para con el trabajo de fondo (04/12)
