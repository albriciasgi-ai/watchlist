# CLAUDE.md - Instalador de Altagracia (carpeta 16)

Comunicarse siempre en español con el usuario.

## Qué es

El instalador de Altagracia (la app 15: la suite, App 1 y el bot en una ventana) para otro PC, como un programa
profesional (04/12/2026). Pedido: otro PC con otra cuenta de Windows, sin OneDrive, con otra cuenta Bybit Demo y otra
de Alpaca paper, principal de su propia cuenta. **No cambia la app 15 ni las apps:** empaqueta su código tal como está.

- `ARMAR.bat` (o `node armar.mjs`) arma `build/dist/Altagracia-Setup-<versión>.exe`: Python 3.14 con todos los paquetes
  (`requirements.txt`), las páginas ya armadas (la de la suite y la de App 1), Electron y el código. NSIS con desinstalador.
- `EXPORTAR_DATOS.bat E:\Altagracia` arma `datos\` en un disco externo (unos 12 GB) y copia ahí el Setup.
  Con monedas (`EXPORTAR_DATOS.bat F:\Altagracia BTCUSDT ETHUSDT`) copia solo el almacén de esas, más lo liviano y sin
  las acciones (unos 5 GB con BTC y ETH): para una USB y por tandas, corriendo el mismo Setup otra vez en el otro PC.
- En el PC nuevo: doble clic en el Setup.exe del disco. El asistente pide la carpeta del programa y la de datos,
  «Copiar la historia de mercado del disco», las claves (Bybit Demo, Alpaca paper, Coinalyze opcional) y las opciones
  (acceso directo, menú Inicio, abrir con Windows, tarea «App1 Liquidaciones»).
- **Actualizar = correr un Setup nuevo:** reemplaza el programa y conserva los datos, las claves y los registros.

## Cómo encuentra cada app sus datos

El instalador deja `resources\instalacion.json` (`{"home": "<carpeta de datos>"}`) en la raíz del programa. Con él (o
con la variable `ALTAGRACIA_HOME`):

| Qué | Dónde (instalado) | En este PC (sin instalación) |
|---|---|---|
| Datos de mercado (`ORDERFLOW_DATA`) | `<home>\OrderFlowData` | `C:\Users\inven\OrderFlowData` |
| Config de la suite (Alpaca) | `<home>\config\suite.json` | `12…\config\suite.json` |
| Datos de la suite (journal, central) | `<home>\suite` | `12…\data` |
| Claves y config del bot | `<home>\bot\config`, `journal`, `logs` | `3…\config`, `journal`, `backend\logs` |
| Velas, dibujos y capturas de App 1 | `<home>\app1` | junto a su backend |
| Clave de Coinalyze | `<home>\OrderFlowData\liquidations\coinalyze_key.txt` | igual en su OrderFlowData |
| App 15 (registros, ajustes) | `<home>\unificada` | `15…\data` |

Las variables de siempre (`ORDERFLOW_STORE`, `SUITE_CONFIG`, `BOT_CONFIG_DIR`…) siguen mandando.

## Reglas

1. Nada de claves en git ni en el Setup: el armador salta `credentials.json`, `accounts.json`, `suite.json` y la clave
   de Coinalyze; las claves pasan del asistente a `instalar.py` por un `.ini` temporal que se borra.
2. Las pruebas instalan en otra carpeta, con otra carpeta de datos y puertos aparte; nunca los procesos del usuario
   (13000, 9000, 5000) ni su tarea «App1 Liquidaciones» (las pruebas usan `/TAREA=` con otro nombre).
3. Un Setup nuevo cada vez que cambie el código: el programa instalado no se arma solo.

## Notas técnicas

El detalle (qué hace cada pieza, cómo se probó y lo que queda) está en `NOTAS_TECNICAS.md`.
