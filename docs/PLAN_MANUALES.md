# Plan de los manuales y tutoriales de App 1 y la Suite

**Fecha:** 03/12/2026
**Prototipos:** lienzo https://claude.ai/artifact/1eBQmXra59vbHnxdKuTo13 (concepto y los seis formatos A a F)
**Estado:** plan, sin código. Decisiones del usuario en la sección 10.

---

## 1. Lo decidido por el usuario

- **Para quién:** por ahora, solo para uso interno («para nosotros»).
- **Idioma:** solo español.
- **Dónde:** dentro de la app y en PDF. Sin web pública.
- **Formatos:** los seis del lienzo (A centro de ayuda, B referencia, C tutorial, D diagnóstico, E ficha, F tour).
- **Sin Claude para usarlos:** todo funciona sin conexión y sin IA. Claude solo escribe y actualiza el contenido.

---

## 2. Una sola fuente, sin repetir

Se escriben **tres** cosas. Las otras tres se arman con ellas:

| Formato | Responde a | Origen |
|---|---|---|
| **B · Referencia** | ¿Qué es cada cosa de esta pantalla? | Se escribe: es la fuente principal |
| **C · Tutorial** | ¿Cómo hago X? | Se escribe; enlaza a B y no repite sus explicaciones |
| **D · Diagnóstico** | Algo falla: ¿por qué? | Se escribe: síntomas, preguntas y soluciones |
| **A · Centro de ayuda** | ¿Dónde está? | Índice y buscador sobre B, C y D |
| **E · Ficha A4** | Lo esencial, impreso | Los bloques `ficha` de las páginas B |
| **F · Tour** | ¿Qué es esto? (la primera vez) | Una frase por marca, tomada de B |

Regla: si un texto aparece en dos lugares, uno de los dos lo enlaza en lugar de copiarlo.

---

## 3. Dónde vive el contenido

Todo en el repositorio, fuera del código de las apps:

```
docs/manual/
  app1/                 páginas de App 1 (.md)
  suite/                páginas de la Suite (.md)
  comun/                lo que comparten: la cocina, el order flow, los indicadores, el panel de trading
  diagnostico/          los síntomas de cada app (app1.json, suite.json)
  tour/                 un archivo por módulo (.json)
  img/                  capturas (.png), sus marcas (.marks.json) y LISTA.json
  herramientas/         capturar.cjs: toma las capturas y el lugar de cada número
  pdf/                  los PDF armados
  LEEME.md              cómo se escribe y cómo se arma
```

`comun/` existe porque la Suite usa piezas de App 1 (la cocina, `MiniChart`, los indicadores, sus modales): esas páginas se escriben una vez y salen en las dos apps.

### 3.1 Una página de referencia (B)

Markdown con un encabezado corto:

```markdown
---
id: suite.trading
app: suite                 # app1 | suite | comun
pantalla: suite:chart/trading
tipo: referencia
titulo: El panel de trading
actualizado: 2026-12-03
captura: suite-trading.png
---

Toma la caja TP/SL que dibujaste, calcula el tamaño por el riesgo y manda la orden al bot.

[marcas]
1. **Cuenta activa.** DEMO en verde, REAL en rojo.
2. **Caja TP/SL.** La que tocaste por última vez.

> [dinero] Con REAL activa, la orden va a Bybit con tu dinero.
> [cuidado] Si la respuesta se pierde, no reenvíes.

[ficha]
- Auto usa Market a 0.1 % o menos del precio.
```

- `[marcas]`: la lista numerada que acompaña a la captura. Los números se dibujan sobre la imagen con las posiciones de `suite-trading.marks.json`, en el mismo estilo que los números del Observador.
- Avisos: `[dinero]` (rojo), `[cuidado]` (ámbar), `[nota]` (azul). Son tres y nada más.
- `[ficha]`: las líneas que van a la ficha A4.
- `pantalla`: la clave de la pantalla en la app (la usa el botón «?», punto 4.2).

### 3.2 Un tutorial (C)

La misma forma, con `tipo: tutorial`, una `duracion` y un `## Paso` por paso. Cada paso lleva su captura con un recuadro y tres bloques fijos: `Deberías ver`, `Si no lo ves` (enlaza a D) y `Por qué importa`.

### 3.3 Un síntoma del diagnóstico (D)

Un archivo por app (`diagnostico/app1.json`, `diagnostico/suite.json`), con la lista de sus síntomas:

```json
[
  {
    "id": "app1.footprints",
    "app": "app1",
    "sintoma": "No veo los footprints",
    "preguntas": [
      { "pregunta": "¿Está encendido «Order Flow» en Indicadores?", "pista": "...",
        "malo": "no", "causa": "El indicador está apagado.", "hacer": "Enciéndelo." }
    ]
  }
]
```

(Al construirlo, el 03/12, pasó de un archivo por síntoma a uno por app: veinte archivos sueltos eran más difíciles de revisar.)

Se recorre como en el prototipo D: la primera respuesta «mala» da la causa. Si ninguna lo es, dice qué juntar para pedir ayuda.

### 3.4 El tour (F)

Un archivo por módulo: `[{ "objetivo": "suite.barra.cuenta", "pagina": "suite.trading", "marca": 1 }]`. El texto sale de la marca de la página B, así que no se escribe otra vez. `objetivo` es un `data-help="…"` puesto en el elemento de la app.

---

## 4. Dentro de la app

### 4.1 Una pieza para las dos apps

Una pieza nueva en App 1, `frontend/src/components/help/`, como la cocina:

- `HelpPanel.jsx`: el panel lateral con una página.
- `HelpCenter.jsx`: el centro de ayuda (A) con el buscador.
- `HelpDiagnose.jsx` y `HelpTutorial.jsx`: los recorridos D y C.
- `HelpTour.jsx`: los globos de F.
- `helpContent.js`: lee `docs/manual/**` con `import.meta.glob` (texto plano, al armar la página) y arma el índice y el buscador.
- `helpMarkdown.js`: un lector propio de Markdown, solo para lo que usa el manual (títulos, listas, negrita, enlaces, imágenes, los tres avisos y los bloques). Sin paquete nuevo y sin HTML suelto: lo que no reconoce sale como texto.

La Suite la importa con `@app1`, como ya hace con la cocina. Su Vite ya deja leer la carpeta del repositorio (`fs.allow`), así que `docs/manual` se lee igual. App 1 necesita sumar esa carpeta a su `fs.allow`.

**Sin servidor:** el contenido se arma con la página. No pide nada al backend ni a internet. Funciona aunque el 9000 o el 13000 estén caídos, que es justo cuando más se usa el diagnóstico.

### 4.2 Por dónde se entra

| Entrada | App 1 | Suite |
|---|---|---|
| Botón «?» | Arriba a la derecha: encabezado de la simulación manual y barra del backtesting global | Arriba a la derecha: barra común y encabezado del gráfico |
| Qué abre | La página B de la pantalla y la pestaña a la vista (`pantalla`) | Igual, según el módulo y su pestaña |
| Centro de ayuda | Tercera tarjeta del menú de inicio: «Ayuda» | Menú «Pestañas» › «Ayuda» (otra pestaña, como el Mapa) |
| Diagnóstico | Desde el centro y desde cada «Si no lo ves» | Igual, y desde los avisos de error de la barra común |
| Tour | Al abrir una pantalla nueva por primera vez, y «Ver el tour» en el panel | Igual |

Las claves de `pantalla` salen de lo que ya existe:
- **Suite:** los módulos de `SuiteApp.jsx` (`chart`, `watchlist`, `bot`, `journal`, `central`, `mapa`, `monedas` y `seguimiento`) con sus pestañas (`BOT_TABS`, las de Journal y Semáforos).
- **App 1:** el modo (`manual` o `global`); en el global, los cuatro lugares de `mesa.js` (Armar, Informe, Explorar y Archivo) y sus vistas.

### 4.3 Aspecto

- El panel y el centro toman los colores del estilo elegido (`useUiTheme`, `THEME`): Nítido, Oscuro, Personalizado, Muhammad o Clásico. No se agrega CSS a las hojas existentes: los estilos van en las piezas, como en la ficha del journal.
- Se ve como el lienzo: números azules, avisos de colores, capturas a ancho completo con zoom.
- El panel se abre a la derecha sobre lo que haya y se cierra con Esc o con la ×. No cambia la disposición de la app.

---

## 5. Los PDF

- **Cómo:** con la misma página de ayuda impresa por Electron (`printToPDF`), desde el escritorio de la Suite (`12.AltagraciaTradingSuite/desktop`). El PDF queda igual que lo que se ve en la app, sin un segundo diseño. Se arma con un comando: `npm run manual:pdf`.
- **Qué PDF:**
  - `Manual_App1.pdf` y `Manual_Suite.pdf`: portada, índice, todas las páginas B en orden y los tutoriales C;
  - `Ficha_App1.pdf` y `Ficha_Suite.pdf`: una hoja A4 cada una (E);
  - `Diagnostico.pdf`: cada síntoma como una tabla de pregunta, causa y solución.
- **Dónde:** `docs/manual/pdf/`, con la fecha de la versión en la portada.
- **Las guías que ya existen** (`GUIA_VPA.pdf`, las cinco guías de elementos, el consolidado) no se rehacen: el centro de ayuda y el manual las enlazan como lectura de fondo.

---

## 6. Las capturas

- Se toman de una **copia aislada** de cada app (como en las pruebas: servidores aparte, un bot falso que solo lee, velas reales de Bybit). Nunca de la cuenta, el bot ni los datos del usuario.
- Siempre a **1366×768**, con el estilo **Nítido**: es la pantalla del usuario.
- Las marcas no se pintan en la imagen: van en el `.marks.json` (número, x, y, y un recuadro opcional). Así una captura nueva solo pide mover números, no rehacer el dibujo.
- `docs/manual/img/LISTA.json` dice, por captura, la dirección, los pasos (esperar, clic, escribir) y qué elemento lleva cada número. `node docs/manual/herramientas/capturar.cjs [archivo.png]` las toma con Electron, en una ventana oculta de 1366×768 sin perfil, y escribe la imagen y su `.marks.json`. Una a la vez: juntas, la segunda a veces no carga.
- Vite no vigila `docs/manual`: tras una captura nueva hay que reiniciar el servidor de la página (al armarla no hace falta).

---

## 7. Mantenimiento

- Cada página dice su `pantalla` y su fecha (`actualizado`).
- `docs/manual/revisar.py` compara esa fecha con el último commit de los archivos de esa pantalla y da la lista de **páginas por revisar**. Corre en segundos y no toca nada.
- Regla para el trabajo de cada día: un cambio que toca una pantalla pone al día su página (o la deja en la lista). Se agregaría a `CLAUDE.md`, en «Reglas del proyecto».
- Las pruebas de la página comprueban que cada `pantalla` y cada `objetivo` del tour existan en la app, que no haya enlaces rotos y que toda captura tenga sus marcas.

---

## 8. El contenido

### 8.1 Referencia (B)

**App 1** (unas 28 páginas):

| Capítulo | Páginas |
|---|---|
| 01 Instalar y abrir | Arranque (9000, 5173), menú de inicio |
| 02 Simulación manual | Encabezado y reproducción · fecha oculta y precio como índice · 2.º gráfico |
| 03 Órdenes y dibujo | Barra de dibujo · caja TP/SL · panel de trading · historial |
| 04 Indicadores | Lista e indicadores por familia (volumen y perfil, VWAP y niveles, patrones, Williams y SMC, VPA, liquidaciones, interés abierto) |
| 05 Order flow | Footprints · Elementos OF y tabla de la vela · setups |
| 06 Estilos | Estilo y colores |
| 07 Observador y journal | Lectura de la orden · informe · imágenes y marcas |
| 08 La cocina | Capas, bloques y versiones · armar en la simulación · cuentas, foco y «Comparar» |
| 09 Backtesting global | La mesa y las fases · Armar · Informe · Explorar (Patrones, Todas, Estrategias) · Archivo |
| 10 Barrido, búsqueda y régimen | Barrido · búsqueda genética · régimen · revisión a mano |
| 11 Datos | Panel Order Flow (descargas y almacén) · liquidaciones · acciones de Alpaca |

**Suite** (unas 26 páginas):

| Capítulo | Páginas |
|---|---|
| 01 Instalar y abrir | Escritorio, bandeja y reinicio · la barra común |
| 02 Gráfico en vivo | Gráfico y marcos · pestañas 1 a 5 · Mapa de liquidez, ladder y cinta |
| 03 Watchlist y scanner | Mapa · gráficos · scanner · Seguimiento |
| 04 Activos | Cripto · acciones |
| 05 Bot | Cabina · Actividad · Configuración · cuentas Demo y Real |
| 06 Panel de trading | (de `comun/`) · posiciones en el gráfico |
| 07 Journal | Resumen · Trades y su ficha (radiografía) · Informes |
| 08 Semáforos | Tablero · mapa · estrategias · ticket, semiautomática y automática · Demo o Real |
| 09 Acciones | Diferido, simulador y Alpaca |
| 10 App Android | Emparejar y qué muestra |

### 8.2 Tutoriales (C)

Ocho, por las tareas más importantes:

1. Tu primera simulación manual, con una orden por riesgo (App 1, prototipo C).
2. Armar una estrategia en la cocina a partir de lo que ves en el gráfico (App 1).
3. Probar una estrategia en las tres fases sin engañarte (App 1).
4. Un barrido o una búsqueda desde una estrategia de la cocina (App 1).
5. Descargar una moneda y armar su almacén de order flow (Panel Order Flow).
6. Armar una estrategia en vivo con un ticket, primero en Demo (Suite).
7. Revisar un trade cerrado en el Journal: radiografía y lecciones (Suite).
8. Pasar de Demo a Real y volver (Suite), con todo lo que hay que revisar antes.

### 8.3 Diagnóstico (D)

Unos 20 síntomas para empezar, todos ya vividos:

| App 1 | Suite |
|---|---|
| No veo los footprints | La semiautomática o la automática no envió la orden |
| Algo nuevo no aparece (dos backends en el 9000) | El bot no responde |
| Se queda en «Cargando datos…» | Una posición aparece «SIN STOP» |
| La ventana del Observador no se abre | La respuesta de una orden se perdió |
| Un indicador no muestra nada (fuera de su cobertura, como Liquidaciones) | Faltan velas o footprints recientes (nube y PC) |
| El 2.º gráfico avanza a saltos | La moneda no la opera el bot (no está configurada) |
| Una fase no se deja correr (la 3 sin la 2, «sin gasto») | El scanner no muestra monedas |
| La estrategia guardada no aparece en «Armar» | Las acciones no se mueven (bolsa cerrada o diferido) |
| «PermissionError» al correr una fase | La app de escritorio sigue con la versión vieja |
| La cocina dice «enciende VWAP» | La app Android no se conecta |

---

## 9. Fases

| Fase | Qué | Resultado |
|---|---|---|
| **1. Base y diagnóstico** | El formato, el lector, el panel «?» y el centro en las dos apps, el recorrido D, los 20 síntomas y 3 páginas B de muestra (panel de trading, encabezado de la simulación, mapa de los Semáforos) | Se puede usar la ayuda de verdad, y lo que más falta hace (el diagnóstico) ya está |
| **2. Referencia** | Las ~54 páginas B con sus capturas y marcas | El manual completo de cada pantalla |
| **3. Tutoriales** | Los 8 tutoriales C | Las tareas clave paso a paso |
| **4. PDF y fichas** | El comando de PDF, los dos manuales, las dos fichas y el diagnóstico | Los PDF en `docs/manual/pdf/` |
| **5. Tour** | Las marcas `data-help` y los globos | El tour de cada módulo la primera vez, y «Ver el tour» en el panel |

Cada fase se prueba en una copia aislada a 1366×768 y queda en main como las demás. `revisar.py` y las pruebas del contenido entran en la fase 1.

---

## 10. Decidido el 03/12

1. **El botón «?»:** arriba a la derecha, en las dos apps. En App 1, en el extremo derecho del encabezado de la simulación manual y de la barra del backtesting global; en la Suite, en el extremo derecho de la barra común y del encabezado del gráfico. Reemplaza lo dicho en el punto 4.2.
2. **Los PDF:** se guardan en git, en `docs/manual/pdf/`.
3. **El tour:** se hace. La fase 5 deja de ser opcional.
4. **La regla de mantenimiento:** agregada a `CLAUDE.md`, en «Reglas del proyecto».

**Fase 1:** pedida («Sí, fase 1») y hecha el mismo día (sección 11).

---

## 11. Fase 1, hecha (03/12)

- **El lector** (`1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/help/`): `helpMarkdown.js` (el Markdown propio, sin HTML), `helpIndex.js` (índice, búsqueda, páginas de una pantalla, diagnóstico, comprobaciones), `helpContent.js` (lee `docs/manual` al armar la página) y `HelpUI.jsx` (botón, panel y centro). La Suite lo importa con `@app1`.
- **Las entradas:** «Ayuda» en el encabezado de la simulación manual y en la pantalla de inicio de App 1, «?» en la barra del backtesting global; en la Suite, en el encabezado del gráfico y en la barra común, y «Ayuda · Abrir aquí» en «Pestañas», que abre el centro encima (el 04/12 dejó de ser un módulo: quedaba guardado como el de la pestaña y la Suite volvía a abrirlo sin salida clara).
- **El contenido:** dos páginas de inicio, tres de referencia con su captura y sus números, y 20 síntomas (10 por app).
- **Las pruebas:** `frontend/tests/help.test.mjs` (el lector y el manual real: sin problemas, cada pantalla existe, cada archivo existe, cada captura tiene sus números) y `docs/manual/revisar.py`.
- **Visto** en copias aisladas a 1366×768, en Nítido y en Oscuro (la Suite).

---

## 12. Fases 2 a 5, hechas (04/12)

- **Fase 2:** 62 páginas de referencia (las de la Suite del día a día primero, después el resto de App 1 y la Suite), cada una con varias capturas numeradas (`[marcas otra.png]`) y tablas.
- **Fase 3:** los 8 tutoriales de la sección 8.2.
- **Fase 4:** `docs/manual/herramientas/pdf.cjs` y los cinco PDF en `docs/manual/pdf/`.
- **Fase 5:** el tour sale de las marcas de las capturas (sección 3.4 cambiada: no hay `data-help` ni archivos de tour; así no se toca ninguna pantalla).
- Detalle en la entrada del 04/12 de `docs/HISTORIAL_CAMBIOS.md`.

