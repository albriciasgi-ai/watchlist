# CLAUDE.md - Altagracia unificada (carpeta 15)

Comunicarse siempre en español con el usuario.

## Qué es

Una sola app de Electron con la suite en tiempo real (12), el Backtester (App 1) y el bot (3). Pedida el 03/12/2026 tras
evaluar la fusión: «que sea una nueva app en otra carpeta». **No copia ni cambia ninguna de las tres:** las usa como están.

- **Una ventana con una barra arriba:**
  - «Tiempo real» (Ctrl+1) muestra la página de la suite, la de su servidor;
  - «Backtester» (Ctrl+2) muestra la de App 1, con la Simulación manual y el Backtesting global;
  - a la derecha, el estado de los tres procesos (verde, ámbar, rojo o gris; ↻ si corre con código viejo). Un clic abre
    su menú: lanzar, reiniciar, detener, su registro dentro de la app y «Al salir de la app»;
  - las pestañas 2 a 5 de la suite llevan la misma barra.
- **Cada página en su propio origen y su propio proceso:** sus ajustes guardados no se mezclan (las dos usan claves como
  `ui_theme`). Son orígenes nuevos: los ajustes que App 1 tenía en el navegador (localhost:9001) no pasan solos.
- **Procesos** (`lib/services.cjs`, `lib/control.cjs`): todo se maneja desde aquí, pero cada uno es su propio proceso.
  - Cada uno se usa si ya responde o se lanza **suelto** (`lib/lanzador.cjs`): sin padre vivo, fuera del grupo de la
    app, con una consola oculta (los crea WMI: `cmd /c` con su entorno y su salida al registro). Si la app se
    traba, se cae o se cierra con «Finalizar tarea», la suite, App 1 y el bot siguen; sus auxiliares no abren ventanas.
  - Su salida va a `data/registros/<nombre>.log`. La app recuerda los pid que lanzó (`data/ajustes.json`), así los
    reconoce como suyos aunque se reinicie.
  - Los lanzados por otro (la app vieja, un `.bat`) se manejan igual: se encuentran por su puerto (`lib/sysproc.cjs`) y
    solo se cierran si se reconocen (un Python con su script). Lo que no se reconoce no se toca.
  - Uno propio que se cae se relanza (hasta 5 veces en 10 minutos). La suite y App 1 ajenos también; el bot ajeno no.
  - **Detener** pide confirmación. La del bot dice sus posiciones, órdenes y cuáles no tienen stop; con alguna sin stop, o
    sin poder leerlas, pide una segunda. Uno detenido a mano queda así, también al reabrir la app, hasta «Lanzar».
  - **Al salir:** de fábrica, la suite y el bot siguen y App 1 se cierra. «Cerrarlo» vale solo para lo que lanzó esta app;
    el del bot pregunta antes.
  - Al abrir la app, un servidor de la suite con código viejo se reinicia solo, como en su app de escritorio. El bot con
    código viejo solo se marca (↻).
- **Sin el freno de las pestañas en segundo plano**, con bandeja: cerrar la ventana la oculta. «Salir» cierra de verdad.

## Reglas

1. No copiar ni cambiar la suite, App 1 ni el bot desde aquí. Lo nuevo de ellos se hace en su carpeta y llega solo.
2. La página de App 1 se arma con `build_app1.mjs`, con su código y sus paquetes. Su `config.js` se reemplaza por
   `app1Config.js` (`API_BASE_URL = ""`): llama a `/api` en su mismo origen y `lib/app1web.cjs` lo pasa al backend.
3. Las pruebas usan puertos y datos aparte: nunca los procesos del usuario.

## Puertos

| Proceso | Puerto | De dónde |
|---|---|---|
| Servidor de la suite | 13000 | `12.AltagraciaTradingSuite/config/suite.json` |
| Backend de App 1 | 9000 | `config/unificada.json` (`app1.port`) |
| Página de App 1 | 9002 | `app1.web_port`; solo escucha en 127.0.0.1 |
| Bot | 5000 | fijo en el bot; `bot.url` |

## Arranque

`INICIAR.bat` (instala Electron la primera vez). Arma lo que falte: la página de la suite (`npm run build` en su `web/`)
y la de App 1 (`app1-web/dist`), cada una solo si su código es más nuevo que lo armado. Abrirla otra vez con código
nuevo la reinicia.

## Pruebas

- `node tests/run_checks.cjs` (30): configuración, procesos (lanzar, usar uno que ya corre, puerto ocupado, relanzar,
  suelto), el control (detener, lanzar, reiniciar uno ajeno, no tocar lo desconocido, al salir, reconocer lo propio
  tras reiniciar, la confirmación del bot, la consola oculta) y la página de App 1. Puertos 15901 a 15923.
- `node tests/integracion.cjs [--quedarse]`: la suite y App 1 reales en 13500 y 9450/9452, con un bot falso en 5450.
  La suite va con datos temporales y todo lo de fondo apagado.
- `node tests/prueba_electron.cjs`: la app con perfil propio, fuera de la pantalla, con depuración en 9560
  (`UNI_CDP_PORT` para otro). `node tests/cdp.mjs lista | eval | foto` la maneja. Con `UNI_TEST_CONFIRM=si|no` las
  confirmaciones se responden solas y `uni.actionTest(nombre, acción)` actúa sin el menú. **El puerto de depuración lo
  heredan los procesos sueltos:** tras cerrar la app a la fuerza queda tomado hasta cerrarlos; usar otro.

## Notas técnicas

El detalle (cómo se probó y lo que queda) está en `NOTAS_TECNICAS.md`.

## Instalada en otro PC y registros (04/12)

- Con `instalacion.json` en la carpeta de arriba (la deja el instalador de `16.AltagraciaInstalador`) o `ALTAGRACIA_HOME`,
  la configuración, los registros y los datos van a esa carpeta y los tres procesos usan el Python del programa
  (`lib/config.cjs`). Sin ella, nada cambia.
- Menú Altagracia: «Exportar mis registros…» e «Importar registros de otro PC…» (`lib/registros.py`; pruebas:
  `tests/registros_checks.py` con el Python de App 1, 9). Las estrategias se suman sin repetir; el Observador, el
  journal, la central y los trades del bot entran aparte en `OrderFlowData/del_otro_pc/`; las sesiones de App 1 se suman
  en su página (con la del Backtester abierta) con «(del otro PC: …)» en el nombre.
