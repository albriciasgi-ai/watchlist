# CLAUDE.md - Altagracia unificada (carpeta 15)

Comunicarse siempre en español con el usuario.

## Qué es

Una sola app de Electron con la suite en tiempo real (12), el Backtester (App 1) y el bot (3). Pedida el 03/12/2026 tras
evaluar la fusión: «que sea una nueva app en otra carpeta». **No copia ni cambia ninguna de las tres:** las usa como están.

- **Una ventana con una barra arriba:**
  - «Tiempo real» (Ctrl+1) muestra la página de la suite, la de su servidor;
  - «Backtester» (Ctrl+2) muestra la de App 1, con la Simulación manual y el Backtesting global;
  - a la derecha, el estado de los tres procesos (verde, ámbar, rojo o gris). Un clic en uno caído lo intenta otra vez;
    en uno en línea abre su registro.
- **Cada página en su propio origen y su propio proceso:** sus ajustes guardados no se mezclan (las dos usan claves como
  `ui_theme`). Son orígenes nuevos: los ajustes que App 1 tenía en el navegador (localhost:9001) no pasan solos.
- **Procesos** (`lib/services.cjs`): cada uno se usa si ya responde o se lanza sin ventana, con su salida en
  `data/registros/<nombre>.log`.
  - Uno propio que se cae se relanza, hasta 5 veces en 10 minutos.
  - La suite y App 1 se relanzan también si los tenía otro y se cerraron (por ejemplo, la app de escritorio de la suite).
  - El bot ajeno no: pudo cerrarlo el usuario a propósito.
  - Al salir se cierran la suite y App 1 si los lanzó esta app. **El bot nunca:** se lanza desprendido y sigue
    protegiendo las posiciones.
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

- `node tests/run_checks.cjs`: configuración, procesos (lanzar, usar uno que ya corre, puerto ocupado, relanzar,
  desprendido) y la página de App 1 (archivos, `/api`, Host, 502). Puertos 15901 a 15911.
- `node tests/integracion.cjs [--quedarse]`: la suite y App 1 reales en 13500 y 9450/9452, con un bot falso en 5450.
  La suite va con datos temporales y todo lo de fondo apagado.
- `node tests/prueba_electron.cjs`: la app con perfil propio, fuera de la pantalla, con depuración en 9560.
  `node tests/cdp.mjs lista | eval | foto` la maneja.

## Notas técnicas

El detalle (cómo se probó y lo que queda) está en `NOTAS_TECNICAS.md`.
