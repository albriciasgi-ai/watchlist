# Guía: la regla del laboratorio y las medidas (04/12/2026)

`docs/guias/GUIA_REGLA_Y_MEDIDAS.pdf` explica, con capturas, las pestañas «Regla del laboratorio» y «Medidas» de la
ficha del trade del journal de la suite (y la app 15). El texto está en `guia.html`; las capturas, en `img/`.

## Rehacerla

1. **Datos de muestra:** `12.AltagraciaTradingSuite/web/src/muestraDatos.json` con
   `{ "catalog": <measures de /api/journal/catalog>, "lpt": { "reading", "measures", "symbol" }, "inj": { ... } }`.
   `reading` y `measures` son los archivos de `12.AltagraciaTradingSuite/data/journal/readings/` y `measures/` de dos
   trades cerrados (en la guía: `LPTUSDT-Buy-1796332848436` y `INJUSDT-Sell-1796358069642`). No va al repositorio.
2. Copiar `muestra/muestra-ficha.html` a `12.AltagraciaTradingSuite/web/` y `muestra/muestraFicha.jsx` a `web/src/`.
3. Arrancar Vite en el 13051: `npx --prefix 12.AltagraciaTradingSuite/web vite 12.AltagraciaTradingSuite/web --port 13051`.
4. Con el Electron de la suite (`12.AltagraciaTradingSuite/desktop/node_modules/electron/dist/electron.exe`):
   `capturar.cjs` (las 36 capturas, a 2x) y después `pdf.cjs` (el PDF).
5. Borrar las tres copias del paso 1 y 2.

Las capturas no tocan el bot ni la cuenta: la página de muestra solo dibuja la ficha con los datos guardados.
