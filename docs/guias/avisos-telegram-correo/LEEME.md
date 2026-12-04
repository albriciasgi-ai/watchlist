# Guía: avisos por Telegram y correo (04/12/2026)

`docs/guias/GUIA_AVISOS_TELEGRAM_CORREO.pdf` (11 hojas) explica cómo dejar listos los avisos de apertura y cierre de
la suite y la app 15 (Telegram con @BotFather, correo con Brevo o Gmail), cómo probarlos y qué hacer cuando algo no
llega. El texto está en `guia.html`; las capturas, en `img/`.

## Rehacerla

1. `C:\Python314\python.exe -B docs\guias\avisos-telegram-correo\ejemplos.py`: arma `ejemplos/*.html` (el mensaje de
   Telegram y el correo, al abrir y al cerrar) con las funciones de `trade_notify.py`. El trade es de ejemplo; la
   imagen, `ejemplos/grafico.jpg`, es una del journal de un Long de SOLUSDT en Demo.
2. Una suite aislada en el 13700: `SUITE_PORT=13700`, `SUITE_DATA_DIR` en una carpeta temporal, todo lo de fondo apagado
   (`SUITE_RECORD=0`, `SUITE_SWING=0`… como `15.AltagraciaUnificada/tests/integracion.cjs`) y un bot falso que solo lee
   (`main._bot` reemplazado). En `data/notify/` de esa carpeta, un `config.json` y un `sent.jsonl` de ejemplo (correos
   `tu-correo@gmail.com`, chat id `123456789`): nada del usuario. La página de `web/dist` armada.
3. Con el Electron de la suite (`12.AltagraciaTradingSuite/desktop/node_modules/electron/dist/electron.exe`):
   `capturar.cjs` (9 capturas a 2x, ventana de 980 px) y después `pdf.cjs` (el PDF).
4. Apagar la suite aislada.
