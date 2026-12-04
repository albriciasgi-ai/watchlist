# Notas técnicas - Altagracia unificada

## Primera versión (03/12/2026)

**Pedido:** tras la evaluación de fusionar App 1, la suite y el bot («dificultad media», con la propuesta de una sola
ventana y tres procesos), el usuario pidió «arranquemos con la implementación. Que sea una nueva app en otra carpeta y
hazlo completamente autónomo y ve haciendo pruebas en cada etapa del proceso».

**Por qué así y no los módulos de App 1 dentro de la página de la suite:**
- la suite reemplaza el `config.js` de App 1 por el suyo para todo lo que importa, así que los módulos de App 1 dentro
  de ella llamarían al servidor de la suite;
- las dos páginas guardan ajustes con las mismas claves;
- cada una sigue cambiando todos los días en su carpeta.

Con dos vistas en una ventana, cada una conserva su origen, sus ajustes y sus ventanas, y nada de las tres apps cambia.
Juntarlas en una sola página queda para después, si hace falta.

### Archivos

- `main.cjs`: la ventana (`BaseWindow` con cuatro `WebContentsView`: barra, estado, suite y App 1), el menú, la
  bandeja, las ventanas que abren las páginas y la salida.
- `lib/config.cjs`: puertos y rutas. Variables `UNI_*`, `config/unificada.json` y, para la suite, sus propias
  `SUITE_*` y su `config/suite.json`.
- `lib/procs.cjs`: un proceso con su prueba de salud, su arranque, su relanzamiento y su cierre. Sin Electron.
- `lib/services.cjs`: los tres procesos.
- `lib/build.cjs`: armar las dos páginas si su código es más nuevo.
- `lib/app1web.cjs`: sirve `app1-web/dist` y pasa `/api` al backend de App 1, sin el `Origin`. Rechaza otro `Host`.
- `build_app1.mjs` y `app1Config.js`: la página de App 1 con `API_BASE_URL = ""`. Usa el vite y el plugin de React
  de `1.Altagracia_Crypto_Backtester/Backtester/frontend/node_modules`. Unos 17 s.
- `shell/`: la barra y la página de estado (la que se ve mientras un módulo no está listo, con «Lanzar» y «Registro»).
- `preload.cjs`: el puente de esas dos páginas. Las de la suite y App 1 no lo tienen.

### Ventanas

- Las pestañas 2 a 5 de la suite (`?pestana=N`) van en su ventana propia, como en su app de escritorio.
- Lo demás del mismo origen se abre como ventana de Electron: el 2.º gráfico de App 1, el probador, el Observador
  aparte y las ventanas en blanco que las páginas llenan con un portal.
- Lo externo va al navegador del sistema.

### Decisiones mías, por confirmar

- **Un módulo ya cargado sigue a la vista si su proceso se cae un momento.** La de App 1 no se recarga cuando vuelve,
  para no perder una simulación en curso. La de la suite sí, como en su app de escritorio.
- **El bot ajeno que deja de responder solo se marca** y la barra ofrece «Lanzar». Si lo lanzó esta app, se relanza.
- **La página de App 1 en 9002:** el puerto alternativo de su frontend.

### Probado (03/12, con la app real del usuario abierta y sin tocarla)

- `run_checks.cjs`: 19 de 19.
- **Integración real** (`integracion.cjs`): la suite y App 1 del worktree arrancaron en 6.4 s. Respondieron `/api/status`
  de App 1 por la página, la página de la suite y su estado.
- **En Electron, fuera de la pantalla, con capturas:**
  - la barra;
  - la suite con BTC 15m en vivo;
  - App 1 con su menú y el Backtesting global de BTC 15m: velas, tabla de la vela, delta y Elementos OF por el puente.
- **Ventanas abiertas desde las páginas:** el 2.º gráfico, una ventana en blanco con contenido y la pestaña 2 de la
  suite en su ventana propia. Un enlace externo no se abrió dentro de la app.
- **Relevo de procesos:**
  - el backend de App 1 cerrado a la fuerza volvió en unos 10 s;
  - con la suite y App 1 ya corriendo, la app los usó sin tocarlos. Al cerrarlos, los relanzó; el bot ajeno quedó
    marcado, sin relanzar.
- **Arranque con error:** con un Python de App 1 que no existe, la página de estado lo dijo y ofreció «Lanzar» y «Registro».
- **Salida:** al salir se cerraron la suite y App 1 propias. No quedó nada en los puertos.

### Sin probar

- La app con los procesos reales del usuario (13000, 9000, 5000).
- Lanzar el bot de verdad: en las pruebas, `UNI_BOT_LAUNCH=0` y un bot falso.
- La bandeja y el menú con el mouse, y abrir la app otra vez con código nuevo.
- La Simulación manual de App 1 reproduciendo, los estilos oscuros y la ventana del Observador aparte.

### Visto al probar

- En la primera prueba la app se cerró sola a los 40 s, sin un motivo en el registro (¿«Salir» desde su ícono en la
  bandeja?). No se repitió en cuatro pruebas más. Se suma el registro de `window-all-closed`, `session-end` y `SIGTERM`,
  y con `UNI_DEBUG=1` la pila de la salida.
- La prueba del enlace externo abrió example.com en el navegador del usuario.

## La barra también en las pestañas de la suite (03/12)

**Pedido:** al probarla, el usuario abrió las pestañas 2 a 4 desde el menú «Pestañas» de la suite y no tenía cómo pasar al Backtester: esas ventanas iban sin la barra.

**Cambio** (`main.cjs`, `shell/barra.js`):
- cada pestaña es una ventana con la misma barra, que dice «Tiempo real · pestaña N»;
- su «Backtester», y Ctrl+1 o Ctrl+2 en cualquier ventana, traen la ventana principal con ese módulo.

**Probado** en la copia aislada: la pestaña 2 con su barra, y su «Backtester» dejó la principal en App 1.

**Visto en su registro, sin cambiar:** con la app de escritorio de la suite abierta a la vez, las dos relanzan el servidor de la suite cuando cambia el código. La que llega segunda se cierra («código 1»), porque el puerto ya está tomado.

## Todo se maneja desde la app, con los procesos sueltos (03/12)

**Pedido:** «que todo se controle desde la app 15 (los servidores y el bot) aunque sean independientes». Después: «hagámoslo así, con el servidor de la suite desprendido, con todas las medidas de seguridad necesarias y que todo quede centralizado en la app 15».

**Cambios:**
- `lib/lanzador.cjs`: la app lanza un lanzador intermedio que lanza el proceso y termina. El proceso queda sin padre vivo.
  - «Desprendido» a secas no alcanzaba: protegía de la caída de la app, pero en Windows 11 «Finalizar tarea» cierra todo el grupo de la app, y el proceso estaba dentro.
  - Así van la suite, App 1 y el bot.
- `lib/sysproc.cjs`: quién escucha en un puerto y sus padres, en una sola consulta de PowerShell (unos 5 s; casi todo es `Get-NetTCPConnection`).
  - Solo se cierra un Python con su script (la suite y el bot, `main.py`; App 1, `uvicorn main:app` o su hijo de `--reload`).
  - Se cierra desde su ancestro reconocido más alto, con su árbol.
- `lib/control.cjs`: lanzar, detener, reiniciar, «Al salir» y reconocer lo propio por su pid. Guarda en `data/ajustes.json`.
- `lib/confirm.cjs`: el texto de cada confirmación. La del bot lee `/api/positions?all=true` y `/api/orders/open`.
- `main.cjs`:
  - el menú de cada proceso;
  - el visor del registro (`shell/registro.html`: los últimos 400 KB, al día cada 2 s, con filtro);
  - la suite con código viejo se reinicia al abrir la app;
  - la salida según «Al salir».
- Detenido a mano (`held`): ni el arranque ni la vigilancia lo lanzan. Si otro lo lanza por fuera, se usa y deja de estar detenido.
- El bot en línea pide ahora `status: "online"` y App 1 `status: "ok"`.

**Decisiones mías, por confirmar:**
- **De fábrica al salir:** la suite sigue, para que la central no se detenga; App 1 se cierra; el bot sigue.
- **«Cerrarlo al salir» no cierra lo ajeno:** un App 1 abierto con su `.bat` se detiene a mano desde su menú.
- **Al abrir, la suite con código viejo se reinicia sin preguntar,** como su app de escritorio. Un bot con código viejo no: solo se marca.

**Probado:**
- `run_checks.cjs`: 28 de 28, con procesos de verdad. Detener, lanzar y reiniciar uno ajeno se probaron por su puerto con `taskkill`.
- En Electron, con capturas, en puertos aparte:
  - la suite y App 1 lanzadas sin padre;
  - cerrada la app con «Finalizar árbol» (`taskkill /T /F`), las dos siguieron respondiendo;
  - al reabrirla, las usó;
  - detuvo la suite ajena, con su confirmación;
  - no tocó el bot falso (un Node que no se reconoce como bot) y lo dijo;
  - la confirmación del bot listó una posición sin stop y una orden;
  - la suite quedó detenida tras reabrir, y «Lanzar» la levantó suelta;
  - el visor del registro;
  - con su código más nuevo, la suite se reinició sola al abrir.
- Al salir: App 1 se cerró y la suite siguió.

**Sin probar:**
- Con los procesos reales del usuario; el bot real (detener o reiniciar).
- El menú nativo con el mouse: se probó por un gancho de prueba que llama a lo mismo.

## Sin ventanas negras: consola oculta para los procesos sueltos (03/12)

**Pedido:** «se están abriendo con cierta frecuencia ventanas de terminal sin ningún mensaje, todo en negro».

**Causa:** la primera versión lanzaba los procesos sueltos desprendidos (`DETACHED_PROCESS`), sin consola. La suite lanza auxiliares de consola (la bajada de la nube cada minuto, el grabador...) y, sin consola propia, Windows le abría una nueva y visible a cada uno. Con la app de escritorio de la suite no pasaba: la suite tenía una consola oculta y sus auxiliares la heredaban.

**Cambio** (`lib/lanzador.cjs`):
- los procesos sueltos los crea WMI (`Win32_Process.Create` con `ShowWindow = 0`) como `cmd /d /s /c "set … & "python" … >> "registro" 2>&1"`;
- quedan sin padre vivo, fuera del grupo de la app, y con una consola oculta que heredan sus auxiliares;
- el entorno de un proceso de WMI es el del usuario, así que se pasan con `set` las variables del proceso, `PYTHON*` y `SUITE_*`. Una con `" % & | < > ^` no se pasa, y se anota;
- el pid guardado es el del `cmd` que lo envuelve: `adopt` reconoce el proceso si ese pid es él o su padre.

**Probado:**
- `tests/consola.py` comparó las dos formas. Desprendido: el proceso sin consola y su auxiliar con una **visible** (las ventanas negras). Con WMI: los dos con consola oculta. Esta prueba abrió una ventana negra unos segundos en la pantalla del usuario.
- `run_checks.cjs`: 30 de 30.
- La app de prueba: la suite arrancó en su puerto de prueba con su configuración, pasada con `set`. Al salir no quedó ningún `cmd`.

## Lo lanzado sin consola por la versión anterior se reinicia solo (03/12)

**Pedido:** «siguen abriéndose ventanas negras», tras subir la consola oculta.

**Causa:** en su PC, la suite que corría era la que había lanzado la versión anterior, a las 21:51, sin consola. El usuario usó «Reiniciar» de la bandeja, que reinicia solo la ventana: los servidores siguen a propósito. App 1 y el bot sí estaban ya con la forma nueva (WMI, 22:13 y 22:16).

**Cambio:**
- `sysproc.resolveTarget` da también el padre vivo del proceso reconocido;
- `control.adopt` marca `legacy` a uno propio (su pid guardado) cuyo padre no es el `cmd` del lanzador;
- al abrir la app, la suite y App 1 `legacy` se reinician solos, con un aviso en la bandeja. El bot no: se marca (↻) y su menú lo dice;
- en la bandeja y el menú, «Reiniciar» pasa a «Reiniciar la ventana (los servidores siguen)».

**Probado:**
- `run_checks.cjs`: 31 de 31, con una prueba que lanza un proceso como la versión anterior y lo reconoce;
- en la app de prueba, una suite lanzada a la manera vieja, con su pid guardado: al abrir la app se reinició sola y quedó colgando del `cmd` del lanzador.

## Un segundo arranque mientras el primero arranca (03/12)

**Visto en su PC:** «error · EBUSY: resource busy or locked, open …suite.log» en la página de estado.

**Causa:** la app empezó a reiniciar la suite (la de la versión anterior) y, 3 s después, se reinició la ventana desde el menú. La ventana nueva no vio responder a la suite que arrancaba, intentó lanzar otra y encontró el registro abierto por el `cmd` de la primera (`>>` lo abre sin dejar escribir a otros). 17 s después la primera respondió y la app la usó.

**Cambio** (`lib/procs.cjs`, `lib/control.cjs`):
- antes de lanzar suelto se prueba abrir el registro; si está ocupado (`EBUSY`), hay otro arranque en curso y se espera a que responda (`waitOther`) en lugar de lanzar otro;
- el pid se guarda al lanzar (`spawned`), no al responder; uno que responde tras la espera se reconoce (`adopt`).

**Probado:** `run_checks.cjs`, 32 de 32. La prueba nueva lanza un segundo arranque 1.5 s después del primero, que tarda 4 s: espera, no lanza otro, y el pid queda guardado.

## Una sola fila arriba (03/12)

**Pedido:** subir la barra de la app (los módulos y los tres procesos) a la fila de los menús «Altagracia» y «Ver», para agrandar el gráfico.

**Cambio:**
- la fila de menús de Windows se esconde (`setMenuBarVisibility(false)`, también en las pestañas). Alt la muestra y los atajos siguen;
- «Altagracia» y «Ver» son botones al inicio de la barra que abren esos mismos menús bajo el botón (`uni:appmenu`);
- la barra pasa de 40 a 36 px.

**Probado:** a 1366×768, la página pasa de 663 a 693 px de alto. Los dos botones abren su menú.

## Sin barra de título: una fila de 32 px plegada en un menú (04/12)

**Pedido:** que la fila de la barra (y la de título de Windows) «se colapse y se muestre como un drop down menú», y más alto el gráfico.

**Cambio:**
- las ventanas van sin barra de título (`titleBarStyle: 'hidden'`, `titleBarOverlay`). Windows dibuja sus botones encima de la barra, que se arrastra para mover la ventana (`-webkit-app-region: drag`);
- la barra es una fila de 32 px: **☰ Altagracia ▾** (un menú con Tiempo real, Backtester, Procesos ▸ con el menú de cada uno, Altagracia ▸ y Ver ▸), el nombre del módulo a la vista y los tres puntos de estado (un clic abre el menú de cada proceso).

**Probado** a 1366×768: la página de la suite pasa de 693 a 736 px de alto.

## 04/12: instalada en otro PC, y exportar e importar registros

- `lib/config.cjs`: `installHome()` lee `ALTAGRACIA_HOME` o `<raíz>/instalacion.json`; con ella `dataDir` es
  `<home>/unificada`, `config/unificada.json` y `suite.json` salen de `<home>/config`, el Python de los tres es
  `<raíz>/python/python.exe`, App 1 va sin `--reload` y la variable pasa a los procesos lanzados. `cfg.registros` dice
  dónde están los registros. `main.cjs`: empaquetada, «Abrir con Windows» y el acceso directo apuntan al .exe sin la
  carpeta de la app.
- Registros: las sesiones de App 1 se leen y escriben con `executeJavaScript` en la vista de App 1 (IndexedDB
  `backtestingSessions`, con el mismo esquema de `SessionManager.js` por si la base no existe). Ojo al probar: abrir la
  base sin ese esquema la crea vacía en versión 1 y `SessionManager` ya no crea su almacén.
- Probado: `registros_checks.py` 9 de 9; `run_checks.cjs` 32 de 32; en la app instalada, las sesiones en su página y
  exportar e importar con el Python del programa. Los cuadros de exportar e importar no se recorrieron con clics.

## Arranque más rápido con código nuevo, y el servidor vivo que no responde (04/12)

**Pedido:** «el inicio de la app funcionaba bien pero en algunas ocasiones se está demorando». Diagnóstico en su `app.log`:
- **Esperas de 2 minutos** (04/12, 03:21 y 03:25): el servidor de la suite seguía vivo y grabando, pero ya no escuchaba
  (WinError 64, corregido en la suite con `accept_guard.py`). Su `cmd` tenía abierto `suite.log`, la app creía que
  «otro arranque está en curso» y lo esperaba hasta el tope.
- **De 20 a 50 s** cada vez que entraba a main código de la suite o de App 1: se esperaba el armado de la página de la
  suite (15-20 s) y después el reinicio del servidor con código viejo (8 s); el backend de App 1 no se lanzaba hasta
  armar su página (17-40 s). Sin código nuevo, la app abría en 3-4 s.

**Cambios:**
- `lib/build.cjs`: `pageState` (rápido, solo horas de archivos); con `staged`, la página se arma aparte
  (`data/armando/<suite|app1>`) y `publish` la pasa a `dist` sin vaciarla: primero los archivos, `index.html` al final
  con la hora en que empezó el armado. Se conservan los archivos de la versión anterior (la página abierta puede pedir
  uno tarde); los de hace dos versiones se borran (`.uni-publicado.json`).
- `main.cjs`: `preparePage` muestra la página que ya estaba armada y deja la nueva en fila (`buildPendingPages`, una
  tras otra, después del arranque). Al terminar, la suite y sus pestañas se recargan solas; App 1 solo si el usuario
  no la ha usado todavía (`app1Touched`, por tecla o clic o por entrar a ella); si no, un aviso en la bandeja.
  Solo la primera vez (sin página armada) se espera el armado.
- `main.cjs`: el backend de App 1 se lanza a la vez que se prepara su página.
- `lib/sysproc.cjs`: `logHolders(registro)`: los `cmd` del lanzador que tienen abierto ese registro (menos de 1 s).
- `lib/procs.cjs`: `waitOther` mira a los 3 s quién tiene el registro. Si arrancó hace más de 90 s (`deafAfterMs`) y no
  responde, no es un arranque en curso: la suite y App 1 (`deafRestart`) lo cierran y se lanzan de nuevo; el bot se
  marca en rojo («sigue vivo desde las HH:MM pero no responde: «Reiniciar» lo cierra y lo lanza de nuevo») y queda
  reconocido como propio para que «Reiniciar» lo cierre.
- `lib/procs.cjs`: en la revisión cada 10 s, uno propio vivo que no responde pasa a «caído» tras 3 vueltas; antes seguía
  en verde. No se cierra solo (puede estar ocupado).

**Probado:** `run_checks.cjs` 36 de 36 (cuatro nuevas: el sordo de la suite y App 1 relanzado en segundos, el del bot
dicho sin cerrarlo y resuelto con «Reiniciar», la marca tras 3 vueltas y el paso de la página sin vaciarla).

**En la app de prueba** (Electron, puertos 13500/9450/9452), tras armar las dos páginas una vez y marcar como nuevos el
código de la suite (web y servidor) y el de App 1: la suite a la vista a los **2 s** y App 1 a los **3.5 s** (antes, de
20 a 50 s). El servidor de la suite con código viejo se reinició detrás de su página. Las páginas nuevas quedaron por
detrás en 16 s (suite) y 18 s (App 1), la suite respondió 200 todo el tiempo y las dos se recargaron solas (App 1 no se
había tocado).

**Sin probar:** con los procesos reales del usuario; el aviso de la bandeja cuando el Backtester ya se usó; el sordo de
verdad en Electron (solo en `run_checks`, con un falso que no escucha).

## Errores de la página en el registro (04/12)

Una pantalla en blanco en el Backtester (al abrir una estrategia de la cocina) no dejaba rastro: es un error de
JavaScript de la página, y la app no lo anotaba. `main.cjs` escucha `console-message` de cada página y anota en
`data/registros/app.log` los de nivel error («error de la pagina <url>: <mensaje> (<archivo>:<línea>)»), a lo sumo 200
por página. Electron 33 pasa el nivel como número (3 = error); las versiones nuevas, como texto en el evento: sirven las dos.

La pila (función, línea y columna) la escribe la propia página: en `dom-ready`, `main.cjs` le agrega un oyente de
`error` y de `unhandledrejection` que la manda a la consola con «[pila]». Con ella se encontró el `null.length` de la
cocina de App 1 (columna de la página armada → `settingsDifferences` en `KitchenPanel.jsx`).
