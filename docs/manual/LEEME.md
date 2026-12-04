# El manual de App 1 y de la Suite

Plan: `docs/PLAN_MANUALES.md`. Lo que hay aquí lo leen las dos apps al armar su página (botón «?» arriba a la derecha y el
centro de ayuda) y, desde la fase 4, los PDF. No hace falta internet ni Claude para usarlo.

## Carpetas

| Carpeta | Qué va |
|---|---|
| `app1/` | Páginas de App 1 (`.md`) |
| `suite/` | Páginas de la Suite |
| `comun/` | Lo que comparten: la cocina, el order flow, los indicadores |
| `diagnostico/` | `app1.json` y `suite.json`: los síntomas con sus preguntas |
| `img/` | Las capturas (`.png`), sus marcas (`.marks.json`) y la lista para repetirlas (`LISTA.json`) |
| `herramientas/` | `capturar.cjs`, que toma las capturas |
| `pdf/` | Los PDF armados (fase 4) |

## Una página

```markdown
---
id: suite.trading            # único; los enlaces lo usan
app: suite                   # app1, suite o comun
pantalla: suite:chart        # la pantalla donde la abre el «?»
tipo: referencia             # referencia o tutorial
titulo: El panel de trading
capitulo: 05 · Panel de trading
orden: 1                     # orden dentro del capítulo
inicio: si                   # solo en la página general de la app
actualizado: 2026-12-03
captura: suite-panel-trading.png
archivos:                    # el código de esa pantalla, para revisar.py
  - 12.AltagraciaTradingSuite/web/src/TradingPanel.jsx
---

Una frase de qué es y para qué sirve.

[marcas]
1. **Cuenta activa.** DEMO en verde, REAL en rojo.

> [dinero] Con REAL activa, la orden va a Bybit con tu dinero.

[ficha]
- Lo que va a la ficha rápida.
```

- **Pantallas:** `app1:inicio`, `app1:manual`, `app1:global/armar`, `app1:global/informe`, `app1:global/explorar`,
  `app1:global/archivo`; en la Suite, `suite:<módulo>` y `suite:<módulo>/<pestaña>` (`suite:bot/cabina`,
  `suite:central/tablero`, `suite:journal/informes`…). El «?» de una pantalla muestra sus páginas y las de sus partes.
- **Avisos:** `> [dinero]` (rojo, lo que toca dinero real), `> [cuidado]` (ámbar) y `> [nota]` (azul). Solo esos tres.
- **Enlaces:** `[texto](pagina:<id>)`, `[texto](diagnostico:<id>)`, `[texto](centro)` o una dirección `https://`.
- **Marcas:** la lista numerada bajo `[marcas]` va con la captura de `captura:`. El lugar de cada número está en
  `img/<captura>.marks.json`, que arma `capturar.cjs`.
- **Más capturas en la página** (04/12/2026): `[marcas otra.png]` pone otra captura con sus números donde va el bloque,
  con su lista debajo. Cada una necesita su entrada en `img/LISTA.json`. Una imagen sin números: `![texto](foto.png)`.
- Lo que el lector no reconoce sale como texto: no se escribe HTML.

## Un tutorial

Como una página, con `tipo: tutorial`, `duracion: 10 minutos` y un `## Paso N · …` por paso. Cada paso lleva su captura
(`[marcas archivo.png]`, que puede usar solo algunos números de una captura de otra página) y tres líneas fijas:
`**Deberías ver:**`, `**Si no lo ves:**` (con su enlace al diagnóstico) y `**Por qué importa:**`. Van en el capítulo
«12 · Tutoriales» de su app.

## El tour

Sale solo la primera vez que se abre una pantalla, y con «Ver el tour» en el panel de ayuda. No se escribe aparte: son
los números de las capturas de esa pantalla (las de su `pantalla` exacta que no piden clics en `LISTA.json`), cada uno
con su texto de la lista `[marcas]`, sobre el mismo elemento donde `capturar.cjs` pone el número. Si una pantalla cambia
y un elemento ya no se encuentra, ese paso sale centrado; volver a tomar la captura lo pone al día.

## Cómo se escribe

- En español, con frases cortas. Una idea por línea.
- Responde «qué es» y «para qué», y remite a la tarea con un enlace en lugar de repetirla.
- Dice lo que no está validado contra el azar y lo que toca dinero real.
- Nada de lo personal del usuario: ni cuentas, ni claves, ni sus resultados.

## Un síntoma

```json
{ "id": "app1.footprints", "app": "app1", "sintoma": "No veo los footprints",
  "preguntas": [ { "pregunta": "¿…?", "pista": "Dónde mirarlo", "malo": "no", "causa": "…", "hacer": "…" } ] }
```

`malo` es la respuesta (`si` o `no`) que da la causa. Si ninguna lo es, la app dice qué juntar para pedir ayuda.

## Las capturas

Se toman de una copia aislada de cada app (nunca de la cuenta ni del bot del usuario), a 1366×768 y con el estilo Nítido:

```powershell
node docs/manual/herramientas/capturar.cjs
```

Lee `img/LISTA.json`: por captura, la dirección, lo que se hace antes (clics) y qué elemento de la página lleva cada
número. Con eso guarda el `.png` y su `.marks.json`. Corre con el Electron de la Suite y un perfil temporal.

## Al día

```powershell
python docs/manual/revisar.py
```

Dice qué páginas tienen su código cambiado después de su fecha `actualizado`. La regla 6 de `CLAUDE.md` pide ponerlas al
día con cada cambio de pantalla. Las pruebas del manual (`frontend/tests/help.test.mjs` de App 1) comprueban enlaces,
marcas, capturas y síntomas.

## Los PDF

```powershell
node docs/manual/herramientas/pdf.cjs
```

(o `npm run manual:pdf` en `12.AltagraciaTradingSuite/desktop`). Arma en `pdf/` los dos manuales (portada, índice y todas
las páginas con sus capturas numeradas), las dos fichas rápidas y el diagnóstico, con el mismo lector de la app. Se
vuelven a armar después de cambiar páginas o capturas.

