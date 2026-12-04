# Instalar la app 15 (Altagracia unificada) en otro PC: concepto

04/12/2026. Pedido: «poder tener todo para instalar la app 15 en otro pc… hay que tener en cuenta lo que hacemos en Northflank, la bajada de la info, etc.». Concepto, sin código todavía.

## Lo medido en el PC de hoy

| Qué | Dónde | Tamaño | ¿Hace falta en el otro PC? |
|---|---|---|---|
| El código de las tres apps y la 15 | el repositorio (en OneDrive) | — | Sí, con `git clone` |
| Almacén de order flow (footprints, Elementos OF) | `OrderFlowData/store` y `flow` | 5.3 GB | Sí, para App 1 y la suite |
| Trades crudos de Bybit (de donde sale el almacén) | `OrderFlowData/tape` | 21.8 GB | No: solo para rearmar el almacén |
| Días recientes (nube y PC) y libro | `OrderFlowData/live` | 5.6 GB | Se baja solo de Northflank (últimos 7 días del libro) |
| Acciones de Alpaca | `OrderFlowData/alpaca` | 4.3 GB | Solo si se usan acciones |
| Liquidaciones, OI, funding, velas, on-chain | `OrderFlowData/liquidations`, `oi`, `funding`, `candles`, `onchain` | 3 GB | Sí (o se bajan otra vez: Coinalyze solo da unos 20 días finos) |
| Estudios y pruebas | `OrderFlowData/research`, `scanner_history` | 8.7 GB | No |
| Observador de App 1 y estrategias de la cocina | `OrderFlowData/observer`, `strategies` | 0.5 GB | Sí: son tus registros |
| Velas del backtester de App 1 | `…/backend/backtesting_cache` | 0.4 GB | Viene con el repositorio |
| Journal, central y ajustes de la suite | `12.AltagraciaTradingSuite/data` | — | Sí, si el otro PC va a operar |
| **Claves** | `3.TradingBot_Python/config/credentials.json` y `accounts.json` (Bybit), `12…/config/suite.json` (Alpaca), la de Coinalyze | — | A mano, nunca por git |

Programas: Python 3.14 (`C:\Python314`), Node 22, Git. Entornos de Python: el de App 1 (`backend/.venv`) y el del bot (`backend/.venv`), cada uno con su `requirements.txt`; la suite usa el Python del sistema. Tarea de Windows: «App1 Liquidaciones» (todos los días a las 7:30).

## Tres cosas que deciden el diseño

1. **Un solo bot por cuenta de Bybit.** Dos bots, o dos suites con la semiautomática o la automática encendidas sobre la misma cuenta, abren cada orden dos veces. El otro PC necesita un **papel**:
   - **Principal:** el bot, la central y la grabación. Uno solo.
   - **Estación:** el Backtester, mirar la suite y armar estrategias. Sin bot, sin la semiautomática ni la automática.
   Pasar el papel de un PC a otro tiene que ser un acto explícito (detener en uno, lanzar en el otro), con la app avisando si ve el bot corriendo en otro lado.
2. **Las rutas están fijas en tu usuario.** 98 archivos del backend de App 1 (y unos pocos de la suite y del panel) tienen escrito `C:\Users\inven\OrderFlowData`. En un PC con otro usuario no encuentran los datos. Hay que llevar esa ruta a un solo lugar (una variable `ORDERFLOW_DATA` con tu ruta de hoy como valor de fábrica), un cambio mecánico, sin tocar lo que hace cada archivo.
3. **El repositorio está en OneDrive.** Si el otro PC usa la misma cuenta de OneDrive, la carpeta del código se sincroniza sola, pero también `12.AltagraciaTradingSuite/data`, la configuración con claves y los registros. Dos PC escribiendo a la vez esos archivos crean copias en conflicto. El otro PC debería tener **su propio clon fuera de OneDrive** (por ejemplo `C:\Altagracia`), y los datos que se quieren compartir, sincronizados a propósito (abajo).

## Northflank y la bajada de datos

- **El collector de Northflank no cambia:** graba trades, footprints, el libro y Hyperliquid de las 20 monedas y los guarda 7 días. Varios PC pueden bajar de él a la vez: solo leen.
- **Cada PC se mantiene al día solo** con lo que ya existe:
  - la suite baja los días oficiales que faltan (archivos de Bybit) y arma el almacén;
  - baja de Northflank cada 10–15 minutos los días recientes y el libro;
  - graba en vivo con su `local_tape` (un PC graba, el otro puede también: van a carpetas distintas);
  - App 1 pone al día velas, OI y funding al arrancar (`market_update.py`);
  - las liquidaciones, con la tarea diaria (hay que crearla en el otro PC, con la clave de Coinalyze).
- **Lo que no se recupera bajando:** el libro de más de 7 días, los detalles de Coinalyze de más de ~20 días, tu Observador y tus estrategias. Eso se copia una vez.

## Cómo sería la instalación

**A. Preparar el repositorio (una vez, aquí):**
1. `ORDERFLOW_DATA` en un solo lugar para App 1, la suite y el panel (el cambio de rutas).
2. En la app 15, el papel del PC (`config/unificada.json`: `"papel": "principal"` o `"estacion"`). En estación no lanza el bot y la suite arranca con la semiautomática y la automática bloqueadas; la barra lo dice.
3. `15.AltagraciaUnificada/INSTALAR.bat`, que en el PC nuevo:
   - comprueba Python 3.14, Node y Git (y dice de dónde bajarlos si faltan);
   - crea los entornos de App 1 y del bot con sus `requirements.txt`;
   - instala los paquetes de las páginas (`npm install` en la 15, la suite y App 1);
   - copia las configuraciones de ejemplo y pide las claves (o las toma de un archivo que traes en un USB);
   - crea la tarea «App1 Liquidaciones», el acceso directo y, si se quiere, el arranque con Windows;
   - deja la app abierta para que arme sus páginas.
4. `EXPORTAR_DATOS.bat` aquí: arma un paquete con lo que no se baja solo (almacén, observador, estrategias, liquidaciones, OI, velas nuevas y, si el otro PC va a ser principal, el journal y la central de la suite), unos 12 GB, a un disco externo. Sin `tape` ni `research`.

**B. En el PC nuevo:**
1. Instalar Python 3.14, Node 22 y Git.
2. `git clone` del repositorio fuera de OneDrive.
3. Copiar el paquete de datos del disco externo a su `OrderFlowData`.
4. Doble clic en `INSTALAR.bat`. Elegir el papel.
5. Abrir la app 15: baja lo que falta de los últimos días (oficial y Northflank) y queda al día sola.

## Después, para tener los dos al día

- **Código:** `git pull` en cada uno (la app 15 podría hacerlo con un botón «Poner al día»).
- **Tus registros** (Observador, estrategias de la cocina, sesiones de App 1, journal): hoy viven en cada PC. Opciones, de menos a más trabajo:
  1. solo el principal los escribe; la estación trae una copia cuando la pidas (un botón que la baja del principal por la red local);
  2. una carpeta sincronizada para esos archivos (no el repositorio entero);
  3. el servidor 24/7 (la app 14 del plan): los datos y el bot viven en un servidor, y cada PC solo abre las páginas.

## Lo que propongo hacer primero

1. El cambio de rutas a `ORDERFLOW_DATA` (sin él, nada funciona con otro usuario).
2. El papel del PC en la app 15 (sin él, hay riesgo de órdenes dobles).
3. `INSTALAR.bat` y `EXPORTAR_DATOS.bat`, probados en una carpeta aparte de este mismo PC con otro `ORDERFLOW_DATA`, como si fuera el otro.

## Por decidir

- ¿El otro PC sería principal alguna vez, o siempre estación?
- ¿Misma cuenta de Windows y de OneDrive?
- ¿Las acciones de Alpaca también allá (4.3 GB más)?
- Para los registros compartidos: ¿la opción 1, 2 o 3?
