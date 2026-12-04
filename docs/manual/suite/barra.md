---
id: suite.barra
app: suite
pantalla: suite:inicio/barra
tipo: referencia
titulo: El escritorio y la barra común
capitulo: 02 · Escritorio y barra común
orden: 1
actualizado: 2026-12-04
captura: suite-barra.png
archivos:
  - 12.AltagraciaTradingSuite/desktop/main.cjs
  - 12.AltagraciaTradingSuite/web/src/SuiteShell.jsx
  - 12.AltagraciaTradingSuite/web/src/ux.js
  - 12.AltagraciaTradingSuite/INICIAR_DESKTOP.bat
---

La Suite corre como app de escritorio (Electron) que vive en la bandeja de Windows. Arriba de la Watchlist, el Bot, el Journal y los Semáforos va siempre la misma barra: módulos, cuenta, P&L, salud y pausa.

[marcas]
1. **Módulos:** Gráfico, Watchlist, Semáforos, Journal y Bot. El que está a la vista va marcado.
2. **Más:** Mapa de liquidez, Activos y Seguimiento del scanner.
3. **La cuenta del bot:** DEMO en ámbar, REAL en rojo, con su nombre. Un clic abre Bot › Configuración › Cuentas de Bybit.
4. **Abierto:** el P&L sin realizar de las posiciones abiertas (el de Bybit, a precio marca).
5. **Hoy:** lo realizado hoy, en día de Colombia.
6. **Bot, Bybit y Datos:** tres puntos de salud. Al pasar el mouse dicen el porqué.
7. **Pausar / Reanudar:** el trading de todo el bot.
8. **Pestañas, Estilo y Ayuda:** abrir otra pestaña, los colores y el «?» de esta pantalla.

## Abrir la Suite

1. Doble clic en `INICIAR_DESKTOP.bat` (carpeta `12.AltagraciaTradingSuite`). La primera vez instala Electron.
2. Sale la ventana de carga con lo que va haciendo: «Buscando el servidor en …», «Lanzando el servidor (…)», «Servidor listo.».
3. Si el código de la página cambió, la arma antes: «Armando la pagina con los cambios nuevos (npm run build en web/)...». Puede tardar unos minutos.
4. Se abre la ventana principal (la pestaña 1).

> [nota] Para operar, el bot (puerto 5000) tiene que estar abierto. Para los footprints recientes, el backend de Order Flow (11000) o la grabación propia de la Suite.

## Cerrar, reiniciar y ver el registro

La X de la ventana **no cierra**: la oculta en la bandeja. La primera vez lo avisa: «La suite sigue en la bandeja. "Salir" la cierra de verdad.»
Así el gráfico, las grabaciones y los avisos siguen al día.

El menú del icono de la bandeja (clic derecho):

- **Mostrar:** trae la ventana principal. Un clic simple en el icono hace lo mismo.
- **Nueva ventana:** abre la primera pestaña libre de la 2 a la 5, con su último módulo. Con todas abiertas, trae la 5.
- **Reiniciar:** cierra todo y vuelve a abrir con el código nuevo.
- **Registro del servidor:** abre `data/servidor_desktop.log`, lo que escribe el servidor (que corre sin ventana).
- **Salir:** cierra de verdad. Si esta app lanzó el servidor, lo cierra también; si ya estaba corriendo, lo deja.

El menú **Suite** de la ventana tiene lo mismo (Nueva ventana con Ctrl+N, Salir con Ctrl+Q) y «Ocultar en la bandeja». El menú **Ver** tiene Recargar, Recargar sin cache, el zoom y la pantalla completa.

> [cuidado] Abrir otra vez `INICIAR_DESKTOP.bat` con la Suite en la bandeja no abre otra: si el código cambió desde que arrancó, la reinicia con la versión nueva; si no, solo la muestra. Ver [La Suite sigue con la versión de antes](diagnostico:suite.version-vieja).

## Pausar todo el trading

1. Pulsa **Pausar** (7). La confirmación dice la cuenta y «Operando → En pausa».
2. Lee lo que cambia: «No se abren operaciones nuevas: ni las alertas, ni la semiautomática, ni el panel de trading.» y «Las posiciones abiertas siguen en Bybit con su stop y su objetivo.»
3. Confirma. Sale «Trading en pausa.» y el botón pasa a **Reanudar**.

Con la pausa, cerrar una posición, mover su SL o su TP y cancelar una orden siguen funcionando.
El botón queda gris si «El bot no responde» o si «El bot no dice si está en pausa».

> [dinero] La pausa es del bot, no de la Suite: vale para la cuenta activa, sea DEMO o REAL. No cierra lo que ya está abierto.

## Los tres puntos de salud

- **Bot:** verde «El bot responde y opera»; ámbar «El bot responde, con el trading en pausa»; rojo «El bot no responde: …».
- **Bybit:** verde «Cuenta en Bybit al día por el WebSocket privado»; ámbar «El WebSocket privado del bot no corre: las posiciones se leen por REST»; rojo «El WebSocket privado del bot no está conectado».
- **Datos:** verde «Grabando trades: esta app (N monedas)» o «el backend 11000»; rojo «La grabación de trades está apagada: los footprints y el order flow en vivo no avanzan».

Gris: todavía sin dato. Ver [El bot no responde o la barra lo muestra en rojo](diagnostico:suite.bot-no-responde).

## Errores comunes

- **Cerrar con la X y creer que la Suite se apagó:** sigue en la bandeja. Para apagarla, bandeja › Salir.
- **Leer «Sin cuenta» o «Bot sin respuesta» en la cuenta:** el bot no está abierto o no tiene cuenta activa. Nada se puede operar hasta que responda.
- **Confundir «Hoy» con el día UTC:** «Hoy» empieza a la medianoche de Colombia.

## Cómo funciona por dentro

- La ventana muestra la página que sirve el servidor de la Suite (`http://127.0.0.1:13000/`). Electron la muestra sin el freno que el navegador pone a las pestañas ocultas.
- Al arrancar: si el servidor ya responde en `/api/suite/status`, lo usa sin tocarlo; si no, lo lanza sin ventana con el Python de `config/suite.json` (o `C:\Python314\python.exe`) y espera hasta 120 s.
- Si el puerto está ocupado por otra cosa: «El puerto 13000 esta ocupado por algo que no es el servidor de la suite…».
- Si el servidor que lanzó se cae, lo vuelve a lanzar solo, hasta 5 veces en 10 minutos. Avisa con un globo: «El servidor se cerro (codigo N); se vuelve a lanzar.» y «Servidor de nuevo en linea.». A la sexta: «El servidor se cayo 5 veces en 10 minutos y no se relanza.»
- Si la página de una ventana se cae, se recarga sola a los 1.5 s.
- El registro del servidor pasa a `.1` cuando supera 20 MB al lanzarlo. Lo de la app de escritorio va a `data/desktop.log`.
- La barra lee el pulso del bot solo con su módulo a la vista. El reloj de la franja se pone al día cada 15 s.
- La pausa va a `/api/bot/pause` con la palabra `CAMBIAR_PAUSA`.

[ficha]
- Abrir: `INICIAR_DESKTOP.bat`. Cerrar de verdad: bandeja › Salir.
- La X oculta; «Reiniciar» y «Registro del servidor» en la bandeja.
- Cuenta: DEMO ámbar, REAL rojo; un clic, sus cuentas.
- Pausar: nada nuevo se abre; lo abierto sigue con su stop.
- Puntos Bot, Bybit y Datos: el porqué al pasar el mouse.
