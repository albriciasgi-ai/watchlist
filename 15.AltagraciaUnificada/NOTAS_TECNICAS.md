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
