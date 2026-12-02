# APP 10: TRADING BOT DESKTOP (Electron)

**Ubicacion:** `10.TradingBotDesktop/`

Version de escritorio del Trading Bot (App 3) empaquetada con Electron. Resuelve el problema de throttling del navegador que causa pausas en el monitoreo de alertas.

## Estructura

```
10.TradingBotDesktop/
├── electron/
│   ├── main.js              # Proceso principal (anti-throttling, tray, power blocker)
│   └── preload.js           # Bridge seguro renderer<->main
│
├── src/
│   ├── components/
│   │   ├── CredentialsPanel.jsx    # Config credenciales Bybit
│   │   ├── ConfigManager.jsx       # Gestion de simbolos
│   │   ├── DirectionManager.jsx    # Filtros LONG/SHORT
│   │   ├── AlertPanel.jsx          # Historial de alertas
│   │   ├── PositionsPanel.jsx      # Posiciones abiertas
│   │   ├── OrdersPanel.jsx         # Historial de ordenes
│   │   └── LogsPanel.jsx           # Logs del sistema
│   ├── utils/
│   │   └── robustness.js           # Validacion y health checks
│   ├── config.js                   # API_BASE_URL = localhost:5000
│   └── main.jsx
│
├── assets/
│   └── README.txt                  # Instrucciones para icon.ico
│
├── package.json                    # Scripts y config electron-builder
├── vite.config.js                  # Puerto 5001, proxy a backend
├── 1.START_ALL.bat                 # Inicio coordinado backend + Electron
├── 1_START.bat                     # Inicio con verificacion de backend
└── start_fast.bat                  # Inicio rapido
```

## Puertos

| Servicio | Puerto |
|----------|--------|
| Backend (TradingBot) | 5000 |
| Frontend Electron (dev) | 5001 |

## Comandos

```bash
# Inicio recomendado (backend + frontend)
1.START_ALL.bat

# Desarrollo manual
npm run dev:electron

# Build instalador Windows
npm run build:electron
```

## Configuracion Anti-Throttling

```javascript
// electron/main.js - ANTES de app.whenReady()
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// BrowserWindow
webPreferences: { backgroundThrottling: false }
```

## Funcionalidades

- **Ejecucion de ordenes**: Market orders con SL/TP integrado
- **Dos metodos de ejecucion**: Sequential (3 calls) o Integrated (1 call)
- **Auto-precision**: Fetch automatico de step_size/tick_size desde Bybit
- **Rate limiting**: Token Bucket para respetar limites de API
- **21 simbolos** preconfigurados
- **Filtros de direccion**: LONG/SHORT/BOTH/DISABLED por simbolo
- **System Tray**: Minimiza a bandeja, corre en background
- **PowerSaveBlocker**: Previene suspension del sistema

## Diferencias con App 3 (Browser)

| Caracteristica | App 3 (Browser) | App 10 (Electron) |
|----------------|-----------------|-------------------|
| Throttling | Si (alertas retrasadas) | No (monitoreo continuo) |
| System Tray | No | Si |
| Power Blocker | No | Si |
| Puerto frontend | 3000 | 5001 (dev) |

## Dependencias

- **Backend:** Usa el mismo backend de App 3 en puerto 5000
- **Bybit API:** Requiere credenciales configuradas

## Correcciones de la auditoria (7 Noviembre 2026)

Informe original: `C:\Users\inven\AppData\Roaming\Claude\side-session-notes\local_7c0bdf13-3308-48ee-9ca5-eda27effc221\informe_bot_app10.md`

### Backend (`3.TradingBot_Python/backend/`)

1. **Configuracion por alerta:** `get_coin_config()` devuelve una copia. El SL/TP o el precio de una alerta ya no pasa a las siguientes. A `trading_config.json` solo van los campos de `CONFIG_FIELDS`, y al cargar se descartan los restos de alertas viejas
2. **Respuesta perdida:** `order/create` no se reenvia a ciegas (`retry_unsafe=False`). Si hay timeout, una respuesta ilegible o un `orderLinkId` duplicado, se busca la orden en `order/realtime` y `order/history` y se mira la posicion. Si no aparece, la operacion queda `unknown` y hay aviso critico
3. **Limit duplicados:** antes de operar se revisan las ordenes de entrada pendientes (`get_open_orders`). Un Limit automatico que ya cruza el mercado se rechaza
4. **Tamano:** a mercado se usa el ultimo precio de Bybit y no el de la alerta. El riesgo incluye la comision taker de entrada y de salida (`taker_fee_rate` en `bot_settings.json`, 0.00055). Si el minimo de Bybit arriesga mas que lo configurado, la orden se rechaza en vez de redondear hacia arriba. Con SL absoluto, si el precio se alejo y la distancia supera 2 veces la de la alerta, se rechaza
5. **Proteccion:** el metodo secuencial confirma el precio de llenado del lado operado y pone TP/SL de posicion con `/v5/position/trading-stop`. El integrado verifica que la posicion tenga SL y lo pone si falta. Si el SL no queda puesto, o el precio ya lo cruzo, la posicion se cierra a mercado (`closed_unprotected`) con aviso critico
6. **Precision real:** `OrderManager` usa qtyStep, tickSize y minimo de `instruments-info` (cache de 6 h) en vez de la tabla fija. Los precios se redondean al tick hacia el lado que no aumenta el riesgo. Al arrancar se sincroniza `trading_config.json`
7. **Modo de posicion:** nunca se llama a `switch-mode`. El modo se aprende del `positionIdx` que devuelve `position/list`. Solo el error "position idx not match" prueba el otro indice
8. **Apalancamiento:** se fija el `leverage` de la configuracion una vez por simbolo y sesion (`set-leverage`). El modo de margen de la cuenta no se toca
9. **Riesgo diario:** se reserva bajo un candado global antes de ejecutar y se devuelve si la orden no se envio. Aplica a `/api/watchlist-alert`, `/api/alert` y `/api/trade/manual`
10. **Alertas:** se descartan las que llegan con `sent_at` de hace mas de 120 s y las repetidas (por timestamp de la senal, 24 h). `/api/alert` usa el mismo flujo y el metodo elegido
11. **API:** escucha solo en `127.0.0.1`. CORS y `Origin` solo aceptan apps locales (cualquier puerto, `null`, `file://`) y el Host se verifica. El campo `origin` sigue siendo un filtro, no una autenticacion
12. **Pausa:** `GET/POST /api/settings/trading-paused` detiene todo el trading. Se guarda en `bot_settings.json`
13. **Credenciales:** se validan con `/v5/user/query-api` (privado, solo lectura) y la respuesta trae `validated`
14. **Historial:** guarda el precio de llenado, el SL y el TP como precios reales y el estado real (`success`, `pending`, `closed_unprotected`, `unprotected`, `unknown`)

### Interfaz

- `App.jsx`: notificacion del sistema para `critical_alert`, `daily_limit_reached` y `trading_paused`. Al reconectar recupera `/api/logs`
- `PositionsPanel.jsx`: muestra los dos lados en hedge y el SL/TP de cada posicion. Sin SL muestra "SIN STOP LOSS"
- `OrdersPanel.jsx`: `pending` en azul y los estados de falla en rojo. Los precios chicos se muestran con mas decimales
- `AlertPanel.jsx`: Manual Trade manda `current_price`, el lado por defecto es Buy y los errores se leen de `detail`
- `CredentialsPanel.jsx`: el badge dice DEMO o REAL y avisa si Bybit rechazo las claves
- `AlertOriginsPanel.jsx`: casilla "Pausar todo el trading"
- `electron/main.js`: la bandeja tiene "Pausar / reanudar bot" y "Cerrar interfaz (el bot sigue operando)"

### Otras apps

- **Analizador (App 4):** distancias y SL/TP de zonas sin `round(x, 2)`, `sent_at` en todas las alertas al bot, y el envio por lotes solo manda zonas `OPEN`
- **OrderFlow (App 5):** precio de las alertas sin `round(x, 2)` y `sent_at`
- **App 8 y App 9:** `OrderForm.jsx` lee `step_size`, que es lo que entrega el bot

**IMPORTANTE:** reiniciar el backend del bot (puerto 5000) y los de App 4 y App 5 para aplicar los cambios.

## Broker Alpaca: acciones de EE. UU. (30 Noviembre 2026)

Fase 8 del plan de acciones de la suite (`docs/PLAN_ACCIONES_SUITE.md`, «El bot con Alpaca»): el bot también opera acciones con Alpaca. Decidido por el usuario el 30/11: todo listo para los trades reales. Se construye y se prueba ahora, queda **apagado para las estrategias** y se usa al pasar al plan de pago (Algo Trader Plus). Mientras tanto, las acciones de la suite van a su simulador.

- **Capa de broker** (`trading/brokers.py`):
  - cada broker tiene su `BrokerSlot`: cliente, gestor de órdenes, cuenta en vivo, cuenta activa, si está cambiando de cuenta y su riesgo diario (`DailyRisk`);
  - lo de Bybit quedó detrás de la capa sin cambiar su comportamiento: `state.bybit_client`, `order_manager`, `stream`, `active_account`, `account_switching`, `risk_lock` y `daily_risk_*` son propiedades sobre su slot;
  - **ruteo:** lo que termina en USDT (o USDC / PERP) es de Bybit; lo demás es una acción y va siempre a Alpaca. Las rutas de Bybit rechazan una acción (400, o `REJECTED_STOCK` en las alertas) sin llamar a Bybit; las de acciones rechazan un perpetuo;
  - una orden de acciones en curso no frena el cambio de la cuenta de Bybit, ni al revés.
- **Cuentas** (`config/accounts.json`):
  - cada cuenta dice su `broker` (`bybit` o `alpaca`) y su modo: Demo o Real en Bybit; Paper o Live en Alpaca. Una guardada antes, sin broker, es de Bybit;
  - una activa por broker: `active` sigue siendo la de Bybit (la que leen App 10 y la suite) y `active_by_broker` tiene la de cada uno;
  - `POST /api/accounts` acepta `broker` y `mode` (Alpaca lo pide). Valida en Alpaca con `/v2/account`, en paper o en live según el modo;
  - `GET /api/accounts` sigue dando las de Bybit; `?broker=alpaca` o `?broker=all`;
  - activar una cuenta de Alpaca no toca la de Bybit. **Una cuenta Live de Alpaca solo se activa con `live_allowed` encendido** en sus ajustes (de fábrica, apagado);
  - `GET /api/accounts/{id}/summary` de una de Alpaca: patrimonio, efectivo, poder de compra y posiciones.
- **Riesgo diario por broker y una sola pausa:** `/api/settings/daily-risk-limit` y `daily-risk-reset` aceptan `broker` (sin él, Bybit, como siempre). `/api/settings` suma `daily_risk_by_broker` y `allowed_origins_by_broker`. La pausa vale para los dos.
- **Entrada** (`POST /api/stocks/order`, `trading/alpaca_broker.py`):
  - orden **bracket**: Market o Limit, con el stop (orden stop) y el objetivo (limit) colgados. Vigencia `day` o `gtc`; nada en horario extendido ni fraccionarias;
  - **tamaño en acciones enteras por riesgo:** `risk_amount` (o el de los ajustes, 10 USD), con la distancia al stop más las tasas de la venta. Si 1 acción arriesga más que lo fijado, la orden no sale. También acepta `quantity` (acciones enteras);
  - **`client_order_id`** sale de la `client_key` de la señal y la cuenta (`atb-e-…`): un reintento no duplica. El bot busca primero esa orden en Alpaca y, si ya existe, devuelve la misma (`status: "duplicate"`). Sin `client_key`, uno nuevo;
  - **respuesta perdida:** la orden nunca se reenvía a ciegas. Se busca por su `client_order_id`; si no aparece, queda `unknown` con aviso crítico y el riesgo sigue reservado;
  - una por acción: sin posición ni orden abierta en ella;
  - a mercado espera el llenado hasta 4 s. Llena, sus patas deben estar vivas; si falta el stop, lo pone (o cierra). Una Limit queda `pending`.
- **Frenos**, en orden (cada uno responde con su `reason`):
  - pausa (423), origen (403), señal vieja (`signal_at`, 120 s);
  - mercado abierto según `/v2/clock`; el cierre del día cerca si la posición se cierra antes del cierre;
  - cuenta activa y sin bloqueos; la acción se opera; un corto pide cortos en la cuenta y una acción `shortable` y `easy_to_borrow`;
  - cotización al día: sin bid y ask de los últimos 60 s puede estar en halt (Alpaca no da el halt por REST). La suite también puede mandar `halted: true`;
  - precio de la señal: el último no puede haberse alejado más de 0.5 R de `current_price`, ni haber pasado el stop;
  - spread de una orden a mercado: hasta 0.10 R y 0.5% del precio;
  - una Limit que ya cruza el mercado no sale;
  - valor máximo (0 = sin tope), poder de compra, órdenes automáticas por día (5) y riesgo diario de Alpaca.
- **Protección** (cada 10 s):
  - una posición que se queda sin su stop por 20 s recibe uno nuevo en el precio que tenía (GTC). Si el precio ya lo pasó, o no se puede poner, se cierra con el mercado abierto y se avisa; con el mercado cerrado, avisa una vez y reintenta;
  - **entrada a medias:** Alpaca no activa el stop del bracket hasta que la entrada se llena entera. Lo ya lleno queda sin stop, así que a los 20 s se cancela el resto de la entrada y lo lleno queda con su stop y su objetivo (OCO);
  - una posición de la que el bot nunca supo el stop (abierta a mano en Alpaca sin él) solo se avisa, como en Bybit.
- **Mover el stop o el objetivo** (`POST /api/stocks/position/protection`): el stop nunca se quita y el objetivo se quita con 0. El stop de un long va bajo el precio y el objetivo encima. Con la misma forma, la pata se reemplaza (`PATCH /v2/orders/{id}`, otro id). Quitar o poner el objetivo cambia la forma: en Alpaca cancelar una pata cancela su grupo, así que se cancelan las salidas y se pone un stop solo, o una OCO. Si el cambio falla, vuelve lo de antes.
  - En paper, el stop «held» de un bracket se movió con PATCH: el nuevo sigue en el bracket, con su vigencia.
  - Justo después del PATCH, la lista de Alpaca todavía daba el viejo como «held» junto al nuevo, aunque ya estaba `replaced`. El bot descarta una orden si en la misma lista está viva la que la reemplaza (`replaces`; `superseded_ids` en `alpaca_client.py`).
- **Cerrar** (`POST /api/stocks/position/close`): cancela antes el stop y el objetivo, espera que se vayan (también las que siguen `pending_cancel`) y vende (o compra) a mercado. También en pausa. Con el mercado cerrado no cierra (409). Si la orden no sale, vuelve a poner las salidas.
- **Cerrar antes del cierre:** por ticket. Lo decide `close_before_close`; sin él, sí en marcos intradía (`timeframe` 1m a 4h) y no en 1D o mayor. De fábrica, 5 minutos antes del cierre del día según el reloj de Alpaca: las 15:55 de Nueva York, o las 12:55 en un día de cierre temprano. Lo que falta se mide con la hora de Alpaca, no la del PC.
  - Al llegar ese momento, también se cancelan las entradas pendientes de esos tickets.
  - Una posición que pasa la noche pide `gtc`: con `day` su stop y su objetivo vencerían al cierre (400).
- **Cuenta en vivo** (`trading/alpaca_stream.py`):
  - WebSocket `trade_updates` (paper: `wss://paper-api.alpaca.markets/stream`): auth `{"action": "auth", "key", "secret"}` y listen. Los mensajes llegan en marcos binarios. Pings del protocolo cada 20 s; reconecta solo (5 a 60 s; 5 minutos si rechaza las claves);
  - Alpaca no tiene stream de posiciones: una foto por REST (posiciones y órdenes abiertas, cada pata aparte) cada 4 s y otra enseguida tras cada ejecución;
  - **las órdenes «held» no salen como abiertas** (visto en paper): ni con `status=open` ni con `nested=true`. Son el stop de un bracket lleno y el de una OCO.
    - La foto pide además las de `status=all` de las acciones con posición u orden (`list_recent_orders`, por páginas): desde la orden viva más vieja que ya conoce, y cada 5 minutos los 95 días enteros (una GTC vence a los 90).
    - Lo que actúa (una orden nueva, cerrar, mover, proteger) revisa siempre los 95 días (`list_live_orders`).
    - Sin todo eso, la posición se veía sin stop.
  - al conectar pide las ejecuciones que no vio (actividades FILL), y cada 5 minutos las de las últimas 6 horas;
  - `BOT_ALPACA_STREAM=0` la apaga; `BOT_ALPACA_WS_URL` y `BOT_ALPACA_SNAPSHOT_S` solo para pruebas.
- **Journal de acciones** (`trading/alpaca_journal.py`, `journal/alpaca_trades.jsonl`, fuera de git, aparte del de Bybit):
  - un trade sale de juntar las ejecuciones de la acción, la primera que entra con la primera que sale (FIFO), con cierres parciales y vuelta de lado;
  - cada ejecución se anota una vez, venga del WebSocket o de las actividades (`order_id:cum_qty`);
  - la primera vez que se activa una cuenta se anota lo que ya tenía abierto: esos trades quedan como «anterior»;
  - origen, fuente y patrón, stop y objetivo iniciales, vigencia y ticket salen de la orden del bot (`meta`). Sin ella, «externa», y el stop inicial es el primero que se vio;
  - **P&L neto de las tasas regulatorias de las ventas** (Alpaca no cobra comisión): SEC por monto (20.60 USD por millón desde el 04/04/2026) y TAF de la FINRA por acción (0.000195 USD, tope de 9.79 por orden, 2026), cada una redondeada al centavo por orden. Son tarifas de los ajustes: el trade dice `fees_estimated`;
  - R contra el stop inicial, como en Bybit;
  - `GET /api/journal/trades?broker=alpaca` (o `/api/stocks/journal/trades`); las notas, con la ruta de siempre (`alpaca:…`).
- **Rutas de acciones** (el bot exige aquí las palabras de la suite en el cuerpo, `"confirm"`):

| Ruta | Qué hace |
|---|---|
| `GET /api/stocks/status` | Cuenta activa, modo, cuenta en vivo, reloj (lo pide si no lo tiene), orígenes, riesgo diario y ajustes (sin claves) |
| `GET /api/stocks/positions` | Posiciones con su stop y su objetivo (de sus órdenes) |
| `GET /api/stocks/orders/open?symbol` | Órdenes abiertas, cada pata aparte, con su papel: `entry`, `stop_loss` o `take_profit` |
| `GET /api/stocks/executions/recent`, `/api/stocks/stream/status` | Ejecuciones recibidas y estado del WebSocket |
| `POST /api/stocks/order` | `ENVIAR_ORDEN_REAL`. symbol, side, order_type, limit_price, current_price, stop_loss, take_profit, quantity o risk_amount, time_in_force, timeframe, close_before_close, close_minutes_before, origin, pattern, client_key, signal_at |
| `POST /api/stocks/position/close` | `CERRAR_POSICION` |
| `POST /api/stocks/position/protection` | `MOVER_STOP`: stop_loss (positivo) o take_profit (0 lo quita) |
| `POST /api/stocks/orders/cancel` | `CANCELAR_ORDEN`: solo una entrada pendiente (cancela su bracket) |
| `GET/POST /api/stocks/settings` | `CAMBIAR_CONFIG`: frenos, tasas, orígenes y `live_allowed`. Valida todo antes de cambiar nada |
| `POST /api/stocks/account/deactivate` | `CAMBIAR_CUENTA`: apaga Alpaca (sin cuenta activa); lo abierto sigue en Alpaca con sus órdenes |
| `POST /api/stocks/journal/sync` | Pide ya las ejecuciones de la cuenta |

- **Apagado para las estrategias:** los orígenes automáticos de acciones (ANALIZADOR, WATCHLIST, ORDERFLOW, CENTRAL) vienen bloqueados, aparte de los de Bybit. Se permiten con `/api/settings/allowed-origins` y `"broker": "alpaca"`. Una orden sin origen es manual (el panel).
- **Ajustes** (`bot_settings.json`, clave `alpaca`): `default_risk_amount` 10, `max_spread_r` 0.10, `max_spread_pct` 0.5, `max_drift_r` 0.5, `max_signal_age_s` 120, `max_quote_age_s` 60, `max_auto_orders_per_day` 5, `max_order_value` 0, `eod_minutes` 5, `live_allowed` false y las tasas.
- **Pruebas:** `backend/tests/alpaca_checks.py` (129) con un Alpaca falso (`tests/alpaca_fake.py`). El REST va por `httpx.MockTransport`, sin red, y comprueba las claves en cada pedido. El WebSocket `trade_updates` corre en 127.0.0.1 con marcos binarios. Imita lo verificado en la documentación de Alpaca: patas `held` hasta llenarse la entrada, cancelar una pata cancela su grupo, el reemplazo da otro id, y el `client_order_id` repetido responde 422. Desde la prueba en paper imita también lo que se vio ahí:
  - `status=open` sin las «held», y `after`, `until` y páginas en la lista;
  - el `order_class` vacío de una orden simple;
  - el aviso de cancelación por el WebSocket;
  - la lista atrasada tras un PATCH.

  Las cinco pruebas de Bybit siguen pasando igual (129).

**IMPORTANTE:**
- Hay que reiniciar el bot. Sin una cuenta de Alpaca activa, todo esto queda quieto y Bybit sigue como siempre.
- **Probado en Alpaca paper** el 30/11, con el visto bueno del usuario: 2 acciones de F (unos 24 USD), en un bot aislado sin Bybit, en tres vueltas. La última pasó 25 de 25 y la cuenta quedó sin posiciones ni órdenes vivas.
  - Lo que se vio:
    - la cuenta y el `trade_updates` real;
    - el freno del spread con IEX real (PLTR: 0.20 R y 3.1%);
    - el bracket a mercado lleno en 2.6 a 4 s (a veces en dos ejecuciones de 1 acción) y su reintento sin duplicar;
    - mover el stop, quitar y poner el objetivo;
    - cancelar una pata de la OCO (Alpaca cancela la otra) y el bot reponiendo el stop (`STOP_RESTORED`);
    - cerrar;
    - el journal (P&L −0.04: −0.02 bruto y 0.02 de tasas estimadas; R −0.12), sin repetir las actividades FILL;
    - una Limit con sus patas «held» y cancelarla;
    - el `client_order_id` repetido (422, código 40010001, «client_order_id must be unique»).
  - Lo que falló y se corrigió: las órdenes «held» que no salen como abiertas, la lista atrasada tras un PATCH y el reloj que faltaba en `/api/stocks/status`.
  - Live nunca: la prueba comprueba la dirección de paper antes de cualquier orden.
- **Para usarlo:** agregar la cuenta paper (`POST /api/accounts` con `broker: "alpaca"` y `mode: "paper"`) y activarla. La suite todavía no tiene la interfaz.
- **El halt se estima por la cotización:** Alpaca no lo da por REST, y su stream de datos admite una sola conexión, que será del grabador de la suite.
- **Confirmado en paper:** las patas del bracket heredan la vigencia `day`, y una orden simple trae `order_class` vacío. Las órdenes traen `group_id`, `group_role` (`entry`, `take_profit`, `stop_loss`) y `position_intent`.
- **Sin probar:** qué hace Alpaca con las patas al cancelar el resto de una entrada a medias (el bot cancela el grupo y pone las salidas él mismo), el halt, cerrar antes del cierre a las 15:55, un corto y live.
- **La TAF podría pausarse** del 01/10 al 31/12/2026 (propuesta de FINRA sin confirmar): las tasas son estimadas y se cambian en los ajustes.

## Origen CENTRAL (28 Noviembre 2026)

La semiautomática de la central de estrategias de la suite (`12.AltagraciaTradingSuite/server/kitchen_auto.py`) envía sus órdenes por `/api/trade/manual`, con tres campos nuevos y opcionales (`ManualTradeRequest`): `origin`, `pattern` y `client_key`. Sin `origin`, la orden es del panel y nada cambia.

- `CENTRAL` está en `DEFAULT_ALLOWED_ORIGINS`, **bloqueado de fábrica**. Bloqueado responde 403 y queda en `alerts_received.log` como `BLOCKED_ORIGIN:CENTRAL`. Se permite en "Alert Origins" (en la suite, Bot > "Configuración y riesgo").
- Con origen: exige stop y objetivo (400), no ejecuta dos veces la misma `client_key` en 24 horas (409) y no entra con una posición abierta en la moneda, del lado que sea (409).
- En el historial y en el journal queda con origen `CENTRAL`, fuente `ESTRATEGIA` y `pattern` (la estrategia y su versión).
- Lo demás es lo de siempre: pausa, dirección de la moneda, riesgo diario, cuenta activa y candado por moneda.
- Pruebas: `backend/tests/central_checks.py` (10), con un Bybit simulado. No se probó contra Bybit.

## Cuentas de Bybit (12 Noviembre 2026)

Pedido del usuario: guardar otras claves de Bybit, para trading real o de otras cuentas, y manejarlas todas desde la suite (`12.AltagraciaTradingSuite`, Bot > "Configuración y riesgo"). Eligió **una activa a la vez**: el bot opera solo con la activa.

- **Archivo:** `3.TradingBot_Python/config/accounts.json`. Guarda de cada cuenta el nombre, la clave, el secreto, si es demo, la fecha y el resultado de la validación. Va en texto plano como `credentials.json` y está en `.gitignore`. Se escribe con temporal y reemplazo, una escritura a la vez. Si está ilegible, las rutas responden 500 y no lo sobrescriben.
- **Migración:** la primera vez que arranca, el bot pasa la clave de `credentials.json` a la "Cuenta principal", activa.
- **`credentials.json` sigue siendo la clave activa:** el bot la carga al arrancar como siempre, y activar una cuenta la escribe ahí. Las claves puestas desde App 10 (`/api/credentials`) cambian las de la cuenta activa, o crean la "Cuenta principal" si no hay ninguna.
- **Rutas:**

| Ruta | Qué hace |
|---|---|
| `GET /api/accounts` | Las cuentas, sin el secreto; de la clave, solo los últimos 4 caracteres |
| `POST /api/accounts` | Agrega una cuenta, que no pasa a ser la activa. La valida en Bybit (`/v5/user/query-api`) y la guarda aunque falle, con el motivo. Clave o nombre repetidos: 409 |
| `POST /api/accounts/{id}/activate` | Valida la clave (rechaza una mala o de solo lectura) y el bot pasa a operar con ella: cliente nuevo, `credentials.json` y la sincronización de siempre |
| `PUT /api/accounts/{id}` | Renombrar |
| `DELETE /api/accounts/{id}` | Borrar. La activa no se puede borrar (409) |
| `GET /api/accounts/{id}/summary` | Patrimonio, saldo y disponible, y las posiciones abiertas con su SL y TP. Las cuentas que no son la activa usan un cliente aparte, que se cierra al terminar |

- **Estado:** `/api/status` trae `account` (id, nombre y modo de la activa) y el WebSocket avisa `account_changed`.
- **Cambio seguro:**
  - cambiar de cuenta, o las claves desde App 10, responde 409 si hay una orden ejecutándose;
  - mientras cambia, ninguna orden empieza: la alerta queda `REJECTED_ACCOUNT_SWITCH` y la orden manual responde 409;
  - una alerta que tomó el cliente antes del cambio y esperaba el candado de su moneda se descarta al tomarlo.

  Así una orden nunca revisa la posición en una cuenta y se envía por otra.
- **Compartido entre cuentas:** la configuración por moneda, las direcciones, los orígenes, la pausa y el riesgo diario son del bot y valen para la cuenta activa. Las posiciones de la cuenta anterior quedan en Bybit con su SL y TP, pero el bot deja de vigilarlas.
- **App 10:** no tiene la lista de cuentas. Su panel de credenciales cambia las claves de la cuenta activa.
- **Pruebas:** `3.TradingBot_Python/backend/tests/accounts_checks.py` corre 31 pruebas sin conexión, con carpetas temporales (`BOT_CONFIG_DIR`, `BOT_LOG_DIR`) y un Bybit simulado. Sin la revisión del cambio dentro de las órdenes, la orden manual llega a Bybit y la alerta sigue.

**IMPORTANTE:** reiniciar el bot (puerto 5000) para que cargue las cuentas. Conviene que cada clave tenga permiso de órdenes y posiciones y no de retiro. Nada se probó contra Bybit real.

## Cuenta en tiempo real y posiciones desde la suite (12 Noviembre 2026)

Paso 4 de la integración: el bot endurecido, para que la suite muestre cada posición sobre el gráfico con su P&L (pedido del usuario, como en TradingView) y el journal sepa cuándo y a qué precio se cierra cada trade.

- **WebSocket privado** (`trading/private_stream.py`):
  - escucha la cuenta activa en Bybit: posiciones, órdenes y ejecuciones (`wss://stream.bybit.com/v5/private`, `stream-demo` en Demo);
  - solo lee: nunca envía órdenes;
  - al conectar y cada 60 s toma una foto por REST (`position/list` y `order/realtime` con `settleCoin=USDT`). Lo que el WebSocket cambió mientras se pedía la foto manda sobre ella, así una foto vieja no revive una posición cerrada;
  - sin WebSocket, la foto sigue cada 5 s;
  - reconecta solo (de 5 a 60 s; 5 minutos si Bybit rechaza la clave) y también tras 60 s sin mensajes;
  - sigue a la cuenta activa: se reinicia al cambiar de cuenta o de claves.
  
  `BOT_PRIVATE_STREAM=0` lo apaga y `BOT_PRIVATE_WS_URL` cambia la dirección (solo para pruebas).
- **`/api/positions`:** sale de ese WebSocket, o de una foto por REST si no está al día. Antes pedía a Bybit una posición por moneda configurada (21 llamadas). Por defecto sigue dando solo las monedas configuradas; `?all=true` da todas las de USDT. Suma `liqPrice`, `positionIdx`, `source` y `account`.
- **Rutas nuevas:**

| Ruta | Qué hace |
|---|---|
| `GET /api/orders/open?symbol` | Órdenes abiertas. `entry` dice si abre o aumenta posición (no es TP/SL ni reduce-only) |
| `GET /api/executions/recent?limit&symbol` | Las últimas 500 ejecuciones recibidas por el WebSocket, sin repetidas |
| `GET /api/stream/status` | Estado del WebSocket (sin claves) |
| `POST /api/position/close` | Cierra a mercado y reduce-only el lado pedido (`OrderManager.close_position`). Funciona con el bot en pausa, porque reduce riesgo. Sin posición, 404; si Bybit no confirma, 502 y "revisa antes de reintentar" |
| `POST /api/position/trading-stop` | Mueve el SL o el TP de toda la posición |
| `POST /api/orders/cancel` | Cancela una orden de entrada pendiente |

- **Reglas de `/api/position/trading-stop`:**
  - el SL nunca se quita, solo se mueve; el TP se quita con 0;
  - en un long el SL va bajo el último precio y el TP encima; al revés en un short. El precio se lee de Bybit en ese momento;
  - el SL se lleva al tick hacia el precio (menos riesgo) y el TP al tick más cercano. Si al redondear el SL toca el precio, se rechaza.
- **`/api/orders/cancel`:** la orden de TP o SL de una posición no se cancela (se mueve desde la posición). Si Bybit dice que la orden ya no existe y ya no está abierta, cuenta como cancelada.
- **Común a las tres acciones:** toman el candado de la moneda y no salen a Bybit si la cuenta cambia en medio (409).
- **Posiciones sin stop:**
  - al arrancar y al cambiar de cuenta, el bot dice en el registro qué hay abierto en Bybit;
  - cada posición sin SL da un aviso crítico `POSITION_WITHOUT_SL`, una vez por posición: al arrancar de inmediato y después si sigue así 20 s (el bot pone el SL en uno o dos segundos tras llenar). También avisa de una posición abierta a mano en Bybit;
  - solo avisa: no cierra ni toca nada.
- **Guardado seguro** (`trading/safe_io.py`): `trading_config.json`, `credentials.json`, `bot_settings.json`, `order_history.json`, `trading_directions.json` y `accounts.json` se escriben en un temporal que reemplaza al archivo. Si otro programa lo tiene abierto en ese instante (OneDrive, otra app), reintenta. Si no puede, el anterior queda intacto.
- **Pruebas:** `backend/tests/positions_checks.py` (38) usa un WebSocket falso en 127.0.0.1 que comprueba la firma y un Bybit simulado por REST. Probado también con el Python del bot (`.venv`, websockets 16). `accounts_checks.py` (31) apaga el WebSocket.

**IMPORTANTE:** reiniciar el bot para tenerlo. Nada se probó contra Bybit real: el WebSocket privado y las tres acciones conviene probarlos primero con una cuenta Demo. App 10 no tiene botones para estas acciones; las usa la suite.

## Journal de trades reales (12 Noviembre 2026)

Paso 4 de la integración: el journal de la suite será el Observador de App 1 con trades reales. Esta es su base, en el bot: los hechos de cada trade (`trading/trade_journal.py`).

- **Archivo:** `3.TradingBot_Python/journal/trades.jsonl`, fuera de git (`BOT_JOURNAL_DIR` lo cambia; con `BOT_CONFIG_DIR` de pruebas queda en esa carpeta). Eventos que solo se agregan: `open`, `update`, `close` y `note`. Una línea cortada por un apagón se salta al leer. Los trades se arman al pedirlos.
- **Apertura:** la ve el WebSocket privado (posición nueva). Anota tamaño, entrada, SL, TP, apalancamiento y cuenta.
  - **Origen:** la orden que la abrió (`origin`, `source`, `pattern`, por ejemplo WATCHLIST · SWING_DETECTOR · SWING_HIGH). Desde el 12/11 se busca por su ejecución en el WebSocket (`orderId`/`orderLinkId`, de los 2 minutos anteriores y sin cerrar nada) y su orden en el historial del bot, a cualquier hora. Sin la ejecución, la orden del bot de esa moneda y lado en los 10 minutos anteriores, como antes. El trade guarda la orden en `open_order_id` y `open_order_link_id`: la suite une con ella la decisión del journal.
  - **Búsqueda posterior** (`journal_link_later`, a los 3 y a los 10 s): la ejecución puede llegar después que la posición, y una orden del bot entra a su historial cuando termina de verificarla. Antes, una orden del panel a mercado y una Limit llenada pasados 10 minutos quedaban "externa". Lo hallado se anota como evento `link`: su origen reemplaza a "externa", y si salió de esa misma orden, también al de la regla de los 10 minutos.
  - **Historial y respuesta:** cada orden del historial guarda `order_id` y `order_link_id`, y `/api/trade/manual` los devuelve.
  - **"externa":** el bot no la abrió.
  - **"anterior":** ya estaba abierta antes de arrancar el WebSocket. De esta no se sabe cuándo abrió, así que no tiene duración.
  - Si el bot se reinicia, sigue el trade anotado de la misma posición (misma moneda, lado, cuenta y entrada a menos de 0.5%).
- **Cambios:** SL, TP, tamaño o entrada distintos se anotan. El SL inicial es el primero que tuvo: el método secuencial lo pone uno o dos segundos después de llenar.
- **Cierres:** de Bybit (`/v5/position/closed-pnl`), con cantidad, entrada y salida promedio y resultado neto de comisiones:
  - se piden al arrancar y al cambiar de cuenta (7 días), cada minuto (1 día), y 3 s después de que una posición baja o desaparece;
  - cada registro se anota una vez y se une al trade abierto de esa moneda, lado y cuenta;
  - el `side` de Bybit es el de la orden que cerró: la posición es la contraria;
  - un cierre sin apertura anotada (abierto antes del journal o con el bot apagado) queda como trade "sin apertura".
- **R:** el resultado neto sobre lo que arriesgaba el SL inicial por la cantidad cerrada.
- **Rutas:** `GET /api/journal/trades?days&symbol&account` (abiertos primero), `POST /api/journal/trades/{id}/note` y `POST /api/journal/sync` (pide ya los cierres, hasta 7 días).
- **Pruebas:** `backend/tests/journal_checks.py` (29), con un Bybit simulado y ejecuciones falsas del WebSocket.

**IMPORTANTE:** reiniciar el bot. Al arrancar trae los cierres de la última semana: los trades de antes quedan como "sin apertura" y las posiciones abiertas como "anterior". Las órdenes del historial anteriores al 12/11 no tienen número: sus trades se reconocen por la regla de los 10 minutos.

### Cierres que Bybit no da en closed-pnl (14 Noviembre 2026)

El TP de un short de BTC de la cuenta Demo se ejecutó el 14/11 a las 10:25 (lo vio el WebSocket privado y `/v5/execution/list`), pero `/v5/position/closed-pnl` no lo dio, ni con 7 días ni sin fechas, más de una hora después. Como el journal solo tomaba cierres de ahí, el trade quedó abierto.

- `journal_fallback()` (en `journal_loop`, cada minuto): un trade abierto de la cuenta activa cuya posición no está en el libro del WebSocket (solo con el libro listo) se espera 3 minutos; si `closed-pnl` no lo cerró, se piden sus ejecuciones desde su apertura (hasta 7 días) y cada orden de cierre (`execType` Trade, lado contrario, `closedSize` > 0) se anota con `record_exec_close()`. Reintenta cada 5 minutos si no hay ejecuciones.
- El resultado: bruto con la entrada del trade, menos la comisión de cierre real y una de apertura estimada (taker 0.055%). Queda `estimated` y el trade `pnl_estimated`; la suite lo marca "≈".
- Si después llega la fila de `closed-pnl` de esa orden (`order_id`), va al mismo trade y reemplaza al aproximado.
- `journal_sync` pide 7 días cada minuto y al desaparecer una posición (antes 1 día).
- Pruebas: `journal_checks.py` (37).

## Apalancamiento desde la suite y prueba en Demo (13 Noviembre 2026)

Pedido del usuario: cambiar el apalancamiento desde la suite (el bot solo lo fijaba al agregar una moneda), y probar a fondo en Demo cerrar, mover el SL y el TP y cancelar órdenes.

- **Ruta nueva** `POST /api/config/leverage`, con `{"symbol", "leverage"}` (entero de 1 a 100):
  - lo pide a Bybit (`set-leverage`, compra y venta) bajo el candado de la moneda; con la cuenta cambiando responde 409 y no sale nada;
  - queda en `trading_config.json` solo si Bybit lo acepta. "leverage not modified" (110043) cuenta como aceptado;
  - si Bybit lo rechaza (más que el máximo de la moneda, margen que no alcanza), 502 con su mensaje, y nada cambia;
  - moneda que el bot no tiene: 404.
- **`BybitClient.set_leverage`:** siempre va a Bybit y olvida lo fijado en la sesión para esa moneda. La orden siguiente no lo repite, y un valor anterior se vuelve a pedir si se vuelve a él.
- **Cuenta activa:** el apalancamiento es de cada moneda en cada cuenta de Bybit. Al cambiar de cuenta, la primera orden de cada moneda lo fija con el valor guardado (`ensure_leverage`), como antes.
- **Lo ya abierto:** no cambia su tamaño, pero sí su margen y su precio de liquidación.
- **La suite** lo pide con la palabra `CAMBIAR_APALANCAMIENTO`: ver `12.AltagraciaTradingSuite/CLAUDE.md`, "Configuración del bot".
- **Pruebas:** `backend/tests/leverage_checks.py` (13), con el cliente real y un `_make_request` falso, y la ruta con un cliente falso. Las de cuentas, journal y posiciones siguen pasando.

**Prueba en Demo (13/11)**, con la suite y el bot reales del usuario y su cuenta Demo ("Cuenta principal"), en XRPUSDT con 20 XRP (unos 20 USD):
- una compra a mercado entró con su SL (0.9971) y su TP (1.0273), con apalancamiento 10;
- mover el SL a 0.9985 y el TP a 1.0300, quitar el TP y ponerlo en 1.0280: cada uno llegó a Bybit, y la confirmación dijo la cuenta, el precio y lo que se perdería o ganaría ahí;
- rechazados sin tocar la posición: quitar el SL ("stop_loss fuera de rango"), un SL de un long sobre el precio y cerrar sin la palabra de confirmación;
- "Cerrar posición…" la cerró a mercado, y el short de BTC del usuario siguió con su SL y su TP;
- una Limit de compra a 0.96 quedó pendiente con su SL y su TP, y "Cancelar orden…" la canceló;
- el journal anotó el trade: MANUAL · MANUAL_TRADE, entrada 1.0072, salida 1.0084, +0.0018 USD neto de comisiones y 4 cambios de SL/TP. Tiene una nota que dice que es una prueba.

El cambio de apalancamiento no se probó en Demo: el bot que corría no tenía la ruta, y hay que reiniciarlo. Se probó con un bot falso desde la suite aislada.

---

