# Notas técnicas - Instalador de Altagracia (carpeta 16)

## 04/12/2026: primera versión

### Piezas

| Archivo | Qué hace |
|---|---|
| `armar.mjs` / `ARMAR.bat` | Arma `build/stage` y llama a electron-builder. `--sin-paginas`, `--sin-python`, `--sin-setup` saltan pasos. |
| `electron-builder.json` | NSIS por usuario (sin administrador), carpeta elegible, `asar: false`, `extraResources` = `build/stage/res`. |
| `instalador/instalador.nsh` | Páginas propias (Datos, Claves, Opciones), `customInstall` y `customUnInstall`. |
| `instalador/instalar.py` | Último paso: `instalacion.json`, carpetas y archivos de fábrica, claves, copia de `datos\`, tarea. |
| `EXPORTAR_DATOS.bat` | Arma `datos\` en un disco externo con robocopy (`/XO`: solo lo nuevo). |
| `requirements.txt` | Un solo Python para las tres apps (las versiones fijas de App 1). |

### Forma del programa instalado

```
<programa>\Altagracia.exe                 Electron 33
<programa>\resources\app\                 el código de la app 15 y app1-web\dist
<programa>\resources\1.Altagracia_Crypto_Backtester\Backtester\backend\   (sin pruebas)
<programa>\resources\12.AltagraciaTradingSuite\server, web\dist, config\suite.example.json
<programa>\resources\3.TradingBot_Python\backend, config (los 3 de fábrica que están en git)
<programa>\resources\python\               copia de C:\Python314 sin sus paquetes + requirements.txt
<programa>\resources\semillas\             velas del backtester de App 1 (42) y OrderFlowData\tools
<programa>\resources\instalacion.json      {"home": "<carpeta de datos>"}
```

La app 15 calcula la raíz como la carpeta de arriba de la suya: en el programa instalado es `resources`, con la misma forma
que el repositorio, así que no cambia nada de cómo encuentra la suite, App 1 y el bot. Con `instalacion.json` usa el Python
del programa para los tres, no arma páginas (no hay código fuente: `newest()` da 0) y lanza App 1 sin `--reload`.

### Python portátil

Copia de `C:\Python314` (3.14.0, la del PC; una instalación de CPython en Windows es relocalizable) sin `site-packages`,
`Doc`, `tcl`, `test`, `idlelib`, `tkinter`, `ensurepip` ni `Scripts`, y los paquetes con `pip install --target`. No hubo
que descargar Python. pip baja los paquetes de PyPI (con `--retries 10`: la primera vez se cortó la conexión).
Se comprueba al final: importa fastapi 0.115.0, uvicorn, numpy 2.5.5, httpx, slowapi, pydantic_settings y websockets.

### Asistente (NSIS)

- Después de la carpeta del programa: **Datos** (carpeta de datos, de fábrica `%USERPROFILE%\AltagraciaDatos` o la de la
  instalación anterior, leída de `HKCU\Software\Altagracia\Home`; «Copiar la historia de mercado del disco», marcada si
  hay `datos\OrderFlowData` junto al Setup), **Claves** y **Opciones**.
- Las claves van a un `.ini` en `$PLUGINSDIR` y `instalar.py` lo borra apenas lo lee. Bybit siempre en Demo
  (`credentials.json` y una cuenta «Bybit Demo (instalador)» en `accounts.json`); Alpaca en paper (cuenta del bot y
  `config\suite.json`); Coinalyze en `OrderFlowData\liquidations\coinalyze_key.txt`. Vacías: no se toca nada.
- La tarea «App1 Liquidaciones» se crea con `Register-ScheduledTask` (diaria 7:30, «iniciar cuando se pueda»):
  `schtasks /TR` no admite más de 261 caracteres y con la ruta de la prueba se pasaba.
- Abrir con Windows: `HKCU\...\Run\Altagracia = "<exe>" --oculta`, el mismo valor que usa la app desde su menú
  (`LOGIN_ARGS` sin la carpeta de la app cuando está empaquetada).
- El desinstalador quita los accesos, el inicio con Windows (solo si apunta a esta carpeta) y la tarea (por el nombre
  guardado en el registro), y **nunca** la carpeta de datos. Al actualizar (otro Setup encima) no quita nada.
- Sin ventanas, para pruebas: `Setup.exe /S /HOME=… /DATOS=… /CLAVES=archivo.ini /OPCIONES=EMIT /TAREA=nombre /D=…`.
  En silencio, las opciones van apagadas salvo las de `/OPCIONES`, y la carpeta de datos sale del registro si no se da.

### Exportar los datos

Carpetas de `ORDERFLOW_DATA`: store, flow, observer, strategies, liquidations, oi, funding, candles, onchain, alpaca,
tools y manifest (estas dos no estaban en la lista del pedido: `tools` hace falta para que la suite baje y arme los días
oficiales, y `manifest` es su registro de lo bajado). Sin tape, live, research ni scanner_history. Medido el 04/12:
store 5.3 GB + flow, alpaca 4.3 GB, liquidaciones/OI/funding/velas/on-chain 3 GB, observer 0.5 GB. Sin `alpaca` son
unos 8 GB. Nunca copia `coinalyze_key.txt` ni `*.lock`.

### Cómo se probó (04/12, en este PC)

- **Rutas:** las pruebas de App 1 (pytest) antes y después: 1206 pasan, las mismas 13 fallan y el mismo error de
  recogida (`test_search_kitchen.py` no encuentra `test_rule_search`), ya estaban antes. La suite: los 36 archivos de
  `server/tests` dan lo mismo. La app 15: `run_checks.cjs` 32 de 32 y `registros_checks.py` 9 de 9.
- **EXPORTAR_DATOS.bat** con una copia pequeña de OrderFlowData (BTCUSDT, 0.9 GB): copia todo, salta la clave de Coinalyze.
- **Setup en silencio** en una carpeta del scratchpad, con otra carpeta de datos, claves falsas y la tarea con otro nombre:
  169 s; el `.ini` borrado; `liq_auto.py --revisar`, App 1, la suite y el bot instalados leen todo de la carpeta de datos.
- **La app instalada** con puertos aparte (suite 13600, App 1 9650/9652, bot 5650, lo de fondo de la suite apagado y
  `SUITE_BOT_URL` aparte): la suite y App 1 en línea, las dos páginas cargan, 54 estrategias de la copia, el almacén de
  BTCUSDT; las sesiones de App 1 se leen y escriben en su IndexedDB.
- **El bot instalado** en 5650 (uvicorn a mano: el bot escucha siempre en 5000): modo Demo, «Bybit Demo (instalador)» y
  Alpaca paper, con las claves falsas. Ninguna orden.
- **Exportar e importar** registros con el Python instalado.
- **Actualizar** (otro Setup encima, en silencio): programa nuevo, las mismas claves, un archivo de marca conservado.
- **Desinstalar:** programa borrado, datos intactos, la tarea de prueba quitada; la «App1 Liquidaciones» del usuario
  sigue. Se borró después la clave `HKCU\Software\Altagracia` que dejó la prueba.

### Lo que no se pudo o queda

- **Otro usuario de Windows:** no se probó (crear una cuenta de Windows es un cambio del sistema que no hice sin
  permiso). La prueba fue con otra carpeta de programa y de datos en el mismo usuario. Nada usa la ruta del usuario
  salvo los valores de fábrica que solo valen sin instalación.
- **El asistente con ventanas** no se recorrió a mano: se probó en silencio, que usa los mismos `customInstall` e
  `instalar.py`. Falta verlo con ventanas (las tres páginas) en el PC nuevo.
- **Firma:** el Setup no está firmado; Windows SmartScreen avisa «editor desconocido» (Más información → Ejecutar).
- **El papel del PC** (principal o estación) del plan no se hizo: el otro PC es principal de su propia cuenta.
- El Setup pesa 602 MB (Electron, Python con numpy y las velas del backtester).
- Las páginas de la app 15 del Setup son las del momento del armado: un cambio de código pide un Setup nuevo.

## 04/12/2026: exportar por monedas (para una USB)

`EXPORTAR_DATOS.bat <destino> [MONEDA ...]`. Con monedas copia `store\<MONEDA>` y `flow\<MONEDA>` de esas (en mayúsculas
aunque se escriban en minúsculas; una moneda sin almacén detiene todo con un aviso), más lo liviano (observer,
strategies, liquidations, oi, funding, candles, onchain, tools, manifest) y las velas del backtester; **no** copia
`alpaca`. Sin monedas, todo como antes. Medido: BTCUSDT 0.8 GB y ETHUSDT 0.9 GB (store + flow).

Por tandas: en el otro PC, correr el mismo Setup otra vez con «Copiar la historia de mercado del disco»; `instalar.py`
copia con robocopy `/XO` (lo que falta o es más nuevo), así que suma las monedas nuevas sin tocar lo demás. La suite
pone al día sola (`official.py`) solo las monedas que ya tienen almacén: desde que una moneda llega, baja sus días
oficiales que falten. Las que no tienen almacén solo tienen los 7 días de Northflank y lo grabado en vivo.

Probado con la copia de prueba (con ETH y SOL falsos): `btcusdt ETHUSDT` copia solo esas dos y nada de alpaca ni la
clave de Coinalyze; una segunda tanda `SOLUSDT` en la misma USB la suma; `XYZUSDT` sale con error 1; sin monedas copia
todo, con alpaca.
