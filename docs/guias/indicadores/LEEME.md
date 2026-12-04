# Guías de indicadores en PDF

Una guía por familia de indicadores del gráfico de App 1: el mismo gráfico que la app 15 muestra en «Backtester» y la
suite en «Tiempo real». Pedidas el 04/12/2026, «similar a las de VPA y elementos de order flow, con imágenes y
explicaciones claras y profundas». Cada guía cuenta qué mide el indicador, cómo lo calcula la app (sacado del código, no
de los libros), cómo leerlo con casos reales elegidos por un script, los ajustes, dónde más se usa y lo medido.

| # | Carpeta | PDF | Estado |
|---|---|---|---|
| 1 | `volumen-perfil` | `pdf/GUIA_VOLUMEN_PERFIL.pdf` | **hecha, 04/12/2026** |
| 2 | `niveles` | `pdf/GUIA_NIVELES.pdf` (sin el VWAP) | **hecha, 04/12/2026** |
| 2b | `vwap` | `pdf/GUIA_VWAP.pdf` (el VWAP salió aparte, pedido así) | **hecha, 04/12/2026** |
| 3 | `patrones` | `pdf/GUIA_PATRONES.pdf` | **hecha, 04/12/2026** |
| 4 | `williams` | `pdf/GUIA_WILLIAMS.pdf` | **hecha, 04/12/2026** |
| 5 | `smc` | `pdf/GUIA_ESTRUCTURA_SMC.pdf` | **hecha, 04/12/2026** |
| 6 | `vpa` | `pdf/GUIA_VPA_INDICADORES.pdf` | **hecha, 04/12/2026** |
| 7 | `interes-abierto` | `pdf/GUIA_INTERES_ABIERTO.pdf` | **hecha (piloto), 04/12/2026** |
| 8 | `liquidaciones` | `pdf/GUIA_LIQUIDACIONES.pdf` | **hecha, 04/12/2026** |
| 9 | `order-flow` | `pdf/GUIA_ORDER_FLOW.pdf` | **hecha, 04/12/2026** |
| 10 | `libro` | `pdf/GUIA_EL_LIBRO.pdf` (solo la suite) | **hecha, 04/12/2026** |
| 11 | `contexto-oi` | `pdf/GUIA_CONTEXTO_OI.pdf` (indicador nuevo del 04/12) | **hecha, 04/12/2026** |

## Una guía

```
docs/guias/indicadores/<carpeta>/
  guia.md          el texto
  img/LISTA.json   las capturas (las arma herramientas/capturas_<x>.py)
  img/*.png        las capturas y sus números (*.marks.json)
  esquemas/*.svg   los dibujos (los arma herramientas/esquemas_<x>.py)
```

`guia.md` empieza con un encabezado (`titulo`, `subtitulo`, `cubre`, `archivo`, `actualizado`) y sigue en Markdown:

- `# Título`: un capítulo; empieza en página nueva y entra al índice. `##`, `###` y `####` dentro del capítulo.
- `[captura x.png]`, con opciones: `recorte=x,y,ancho,alto` (en píxeles de la captura) para mostrar solo una parte,
  `ancho=60%` para achicarla y `pie=«texto»`. Los números de su `.marks.json` que caen en el recorte se dibujan encima.
- `[marcas]` y debajo una lista `1. …`: lo que explica cada número de la captura de arriba.
- `[esquema x.svg pie=«…»]`: un dibujo de `esquemas/`, dentro del PDF tal cual.
- `> [nota]`, `> [cuidado]`, `> [clave]`, `> [medido]` y `> [trampa]`: avisos de colores.
- Tablas, listas, `**negrita**`, `*cursiva*` y `` `código` ``. `[salto]` fuerza una página nueva.

## Cómo se arma

1. **Copia aislada de App 1** (nunca la del usuario): el backend en 9350 con el Python de su `backend/.venv`, sin la
   actualización automática y con el observador y las estrategias en una carpeta aparte:
   ```
   cd 1.Altagracia_Crypto_Backtester/Backtester/backend
   set TESTER_AUTO_UPDATE=0
   set ORDERFLOW_OBSERVER=<carpeta temporal>\observer
   set ORDERFLOW_STRATEGIES=<carpeta temporal>\strategies
   <carpeta principal>\1.Altagracia_Crypto_Backtester\Backtester\backend\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 9350
   ```
   y la página en 9351: `node docs/guias/indicadores/herramientas/servir_app1.mjs` (cambia al vuelo el `config.js` de App 1
   por el de la app 15, así llama a `/api` de su origen). En un worktree, `frontend/node_modules` es un enlace a los de la
   carpeta principal.
   - El backend aislado **reescribe** `backend/backtesting_cache/BTCUSDT_backtesting_data.json.gz`, que está en git:
     restaurarlo con `git checkout --` antes del commit.
   - **La suite aislada** (guía 10): `SUITE_PORT=13400`, `SUITE_DATA_DIR=<carpeta vacía>`, `SUITE_BOT_URL=http://127.0.0.1:5999`,
     `SUITE_RECORD=0 SUITE_SWING=0 SUITE_OFFICIAL=0 SUITE_STOCKS=0 SUITE_MOBILE=0 SUITE_SCANNER=0` y `python -B main.py` en
     `12.AltagraciaTradingSuite/server`; la página con `SUITE_SERVER=http://127.0.0.1:13400 npx vite --port 13401` en su `web/`.
     Lee el libro grabado sin escribir en él.
   - Para el zoom de los footprints, `capturas_of.py` manda eventos de rueda al lienzo (cada uno, ×1.1).
   - Las alertas de Rejection Patterns a `localhost:5000` (el bot) solo salen con «alertsEnabled» y **fuera** de la simulación: las capturas, que usan la simulación, no las mandan.
2. **Casos y medición:** `python -B herramientas/casos_<x>.py datos/casos_<x>.json`.
3. **Esquemas:** `python -B herramientas/esquemas_<x>.py`.
4. **Capturas:** `python -B herramientas/capturas_<x>.py` y, una por una (juntas a veces no carga la segunda):
   `set CAPTURAS_DIR=docs/guias/indicadores/<carpeta>/img` y `node docs/manual/herramientas/capturar.cjs <archivo.png>`.
   Cada captura inicia una simulación en la fecha del caso: la primera vez tarda (baja velas), después 1-2 minutos.
5. **PDF:** `node docs/guias/indicadores/herramientas/guia.cjs <carpeta>` (con `--html` deja también el HTML para revisar).
   Para mirarlo página por página: pypdfium2 a PNG.

## Al cambiar un indicador

Si cambia el cálculo o el dibujo de un indicador, rehacer su guía con estas herramientas en lugar de editar el PDF, y poner
la fecha en `actualizado`.
