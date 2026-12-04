# Guía: reglas nuevas para la cocina, con Sonnet (04/12/2026)

`docs/guias/GUIA_REGLAS_CON_SONNET.pdf` explica, con capturas, cómo armar estrategias de la cocina con Sonnet (el kit,
el chat, pegar la respuesta, los avisos) y el bloque por fórmula. El texto está en `guia.html`; las capturas, en `img/`.

## Rehacerla

1. Una copia aislada del backend de App 1 en el 9100, con `ORDERFLOW_STRATEGIES` en una carpeta temporal (así no ve ni
   cambia las estrategias del usuario) y CORS para el 5180.
2. La página de App 1 en el 5180 con Vite, con `config.js` cambiado a `http://localhost:9100` y la caché de Vite fuera
   del repositorio. Sin `node_modules` propio, un enlace (junction) a los de App 1, que se quita después.
3. Con el Electron de la suite (`12.AltagraciaTradingSuite/desktop/node_modules/electron/dist/electron.exe`):
   `capturar.cjs` (las 9 capturas, a 2x) y después `pdf.cjs` (el PDF).
4. Apagar la copia, quitar el enlace y devolver `backend/backtesting_cache/BTCUSDT_backtesting_data.json.gz` si la copia
   lo puso al día (`git checkout`).

Las capturas abren el backtesting global de BTCUSDT y pegan dos estrategias de ejemplo; no guardan nada.
