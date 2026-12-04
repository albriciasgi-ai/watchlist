---
id: app1.cocina
app: app1
pantalla: app1:manual/cocina
tipo: referencia
titulo: La cocina: capas, bloques y versiones
capitulo: 08 · La cocina
orden: 1
actualizado: 2026-12-04
captura: app1-cocina.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenCatalog.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenDoc.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen_store.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/oi_context.py
---

La cocina arma una estrategia con lo que ves en el gráfico y dice enseguida dónde se cumple. Está en la pestaña **🍳 Cocina** del panel derecho de la simulación manual, junto al Observador.

[marcas]
1. **«Cocina de estrategias»** y su **«¿Cómo funciona?»**: despliega una ficha con un dibujo. Cada capa tiene la suya.

También:

- **Busco:** «Solo cortos», «Solo largos» o «Largos y cortos». Una cocina en blanco empieza en **Solo cortos**.
- **La leyenda:** **estado** (se cumple vela tras vela), **evento** (ocurre en una vela) y **zona** (un área de precio que dura).
- **La frase:** la estrategia leída en palabras. Se arma sola con cada cambio.
- **Capa 1 · Contexto:** los estados que ya venían pasando.
- **Capa 2 · Zona:** dónde tiene que estar el precio.

Más abajo siguen **Capa 3 · Gatillo** (hasta 4 pasos), **Capa 4 · Salida** (ver [Armar en la simulación](pagina:app1.cocina-armar)), **Buscar un bloque**, **Resaltado** y **Guardar**.

> [nota] La cocina solo cuenta velas ya cerradas en la hora simulada. Nada del futuro.

## Las cuatro capas

- **Contexto:** estados. «Se mira» «mientras se junta el paso 1» o «en la señal».
- **Zona:** hasta **6 zonas**; cualquiera sirve. «El precio» «se acerca a» (a **0.5 ATR** o menos de fábrica; de 0.1 a 3), «la toca» o «sale de» (por un lado, hasta **5 velas** después de fábrica; de 1 a 50).
- **Gatillo:** hasta **4 pasos**, con hasta **8 bloques** cada uno. Con varios bloques, el paso pide «todos», «al menos» N o «cualquiera», en una ventana de **5 velas** de fábrica (1 a 20).
  - Entre pasos: «después», «al tiempo o después» o «en cualquier orden», «hasta» N velas (5 de fábrica, de 1 a 60).
  - Sin gatillo no hay señales: «Todavía no hay gatillo: el contexto y la zona solos no dan señales.»
- **Salida:** stop, objetivo y tamaño de cada señal. No cambia dónde se cumple la estrategia.

## Sumar desde el gráfico

1. Abre la pestaña **🍳 Cocina**. Dice: «Haz clic en una vela del gráfico para ver lo que se cumple en ella y sumarlo.»
2. Haz clic en una vela. Flota una ventana: «¿Qué hay en la vela del …?», con cuatro pestañas: **Zonas**, **Eventos**, **Estados** y **Líneas**, cada una con cuántos hay.
3. Arriba dice si la estrategia entra ahí: «Aquí entra (…): da señal en esta vela», «Aquí no entra (…), pero está a punto: falta el último paso» o «Aquí no entra (…)», con ✓ o ✗ por capa.
4. Cada cosa trae dos botones: el primero es donde le toca por su vela; el otro, la alternativa («Contexto» o «Paso N»).
5. Al sumar sale «✓ «…» quedó en firme en …». La vela se suelta con la × o con **Soltar la vela**.

> [nota] Lo de una misma vela, o de velas a **3 o menos** de distancia, va al mismo paso. Lo de una vela posterior va a un paso después, con un plazo que cubre la distancia más 3 velas.

La pestaña **Zonas** lista las que cuentan en esa vela a **3 ATR** o menos de la vela o del clic, la más angosta primero. Cada una se suma de dos maneras:

- **Todas:** todas las de ese tipo. Es una regla: vale en cualquier fecha y se puede probar en el backtesting global.
- **Solo esta:** esa franja fija de precio. Solo vale en la simulación manual.

## Los bloques

1. **Buscar un bloque** con **Abrir**: todos los bloques, también los que no ocurren en la vela elegida.
2. **El buscador:** «Buscar: EMA, volumen, martillo…».
3. **El lado con que entran:** «como vienen de fábrica», «▲ alcistas» o «▼ bajistas».
4. **Un bloque** con sus botones **Contexto** y **Paso N**.

Las familias de la lista:

- Líneas: EMA, VWAP y Alligator;
- Lo que calcula tu gráfico, con tus ajustes (VWAP, interés abierto, delta, CVD, Swing);
- Lo que venía pasando; Velas y volumen; Lector VPA; Estructura; Williams;
- Zonas: lo que hace el precio en la capa de zona («+ llegue a la zona», «+ la rechace»);
- Contexto OI: respaldo y liquidaciones («Respaldo OI», «Nace el respaldo OI» y «Liquidación OI», con la regla del indicador); ver [Interés abierto](pagina:app1.ind-oi);
- Order flow, con trades reales (los Elementos OF y el delta de la vela); ver [Elementos OF](pagina:app1.of-elementos);
- Perfil de la sesión anterior, con trades reales;
- Fórmula escrita a mano: una condición propia sobre las velas; ver [Bloques por fórmula y estrategias armadas con Sonnet](pagina:app1.cocina-formula).

Cada bloque entra con los valores de fábrica del backtesting global. En su capa, **Opciones** abre lo que se le cambia: velas, umbrales y **Lado** (el mismo bloque hacia el otro lado: borde verde con ▲ o rojo con ▼). **Espejar los bloques** da vuelta todos.

Los tipos de zona que detecta: **Soportes y resistencias** (los de S&R v2), **FVG abiertos**, **Order blocks**, **Zonas de liquidaciones**, **Área de valor de la sesión anterior** y **POC de la sesión anterior**. Y las fijas que pones tú: un rectángulo o una línea horizontal dibujados, un nivel de un **VP fijo** (POC, VAH, VAL, área de valor o cluster) o un nivel de cualquier indicador elegido con un clic («Usar en la estrategia»).

> [cuidado] Un dibujo o un nivel de VP fijo cuenta **desde que lo sumas**, no hacia atrás: lo trazaste viendo lo que ya pasó. Si después lo mueves, la zona de la estrategia no cambia.

## Leer lo que responde

- **Cada bloque** dice cuántas veces se cumple en lo recorrido: las **últimas 1,000 velas cerradas** del marco a la vista.
- **Bajo las velas** sale una fila por capa: **Contexto**, **Zona**, **Paso N** y **Señal**, pintadas donde se cumplen, con un triángulo en cada señal. En la fila «Señal», el gris es «a punto».
- **El total:** «La estrategia da N señales en las últimas 1,000 velas de …». Si no da ninguna: «Mira en qué paso se corta: es el que tiene pocas o ninguna vez «encadenado».»
- Si el cálculo va atrás: «Calculado hasta la vela del …: faltan N velas, que entran en un momento.» y la última fila dice «faltan N».

## Guardar y las versiones

[marcas app1-cocina-guardar.png]

También:

- **El nombre** (hasta 60 letras) y **Guardar versión**. Cada guardado suma una versión con su fecha.
- **Guardar como nueva:** lo de la cocina como otra estrategia; la abierta queda como está.
- **Espejar los bloques** y **Vaciar la cocina** (pide confirmación).
- **Pegar estrategia (JSON)**, **Copiar como JSON**, **Copiar kit para Sonnet** y **Bajar el kit (.md):** traer una estrategia escrita fuera de la cocina (por otra IA o a mano) y llevarla afuera; ver [Bloques por fórmula y estrategias armadas con Sonnet](pagina:app1.cocina-formula).
- **Probar en el backtesting global ↗:** la guarda si cambió y la abre en la pestaña «Armar» del backtesting global.
- **Estrategias guardadas:** moneda, marco, versiones y fecha; **Abrir…** elige la versión y la × la borra con todas sus versiones.

Mensajes al guardar:

- «Guardada como la versión N.» o «Guardada como estrategia nueva: «…», versión N.»
- «Sin cambios: ya está guardada como la versión N. Para guardarla aparte, cámbiale el nombre o usa «Guardar como nueva».»
- Si el disco no responde: «La versión N quedó solo en este navegador: el disco no respondió (…). Se sube sola al volver a abrir la cocina.»

> [cuidado] Borrar no se deshace: «Se borra «…» con sus N versiones. No se puede deshacer. ¿Borrarla?»

Cada estrategia guardada trae también **Ver su gráfico** (enciende los indicadores que usa) y **2.º gráfico ↗** (otra pestaña con sus filas bajo las velas).

## Errores comunes

- **«Enciende «…» en Indicadores»:** el bloque lee lo que calcula ese indicador del gráfico; apagado, no cuenta. Ver [La cocina dice «enciende …»](diagnostico:app1.cocina-enciende).
- **«leyendo los trades de este tramo»:** el order flow se lee en segundo plano; lo demás ya cuenta.
- **«… no tiene almacén de trades, o este marco no lo usa: los bloques de order flow de la estrategia no cuentan aquí.»**
- **Cambiar el nombre y guardar** no suma una versión: crea otra estrategia. Con el mismo nombre, el guardado es una versión más de la abierta.
- **Esperar que la cocina valide:** «Lo que valida una estrategia es el backtesting global, no la cocina.»

> [cuidado] Que la cocina pinte muchas señales no dice si la estrategia gana ni si le gana al azar. Eso lo dice solo «Probar» en el backtesting global.

## Cómo funciona por dentro

- La página manda las velas y lo que calculan los indicadores encendidos (VWAP y sus bandas, interés abierto, delta, CVD, Swing) al motor `backend/kitchen.py`, que cuenta todo y no mira a la derecha.
- Pinta y cuenta en **1,000 velas** (`VIEW_BARS`); el motor acepta hasta 3,000 (`MAX_VIEW`) para el pedido por adelantado.
- Al reproducir pide por adelantado las velas de unos **30 s** de reproducción (entre 200 y 2,000) y muestra solo el recorte a la hora simulada.
- El order flow espera a lo sumo 0.6 s por pedido; después la página vuelve a preguntar cada 0.9 s.
- Los ajustes de tus indicadores (SMC, VPA, Williams, S&R) viajan con la versión: con otros ajustes, guardar es otra versión.
- Se guardan en disco en `OrderFlowData/strategies/strategies.json`, con escritura atómica; el navegador guarda una copia (`kitchen_strategies_v1`) y el borrador por moneda (`kitchen_draft_v1_<moneda>`). Se conservan las **últimas 30 versiones** de cada estrategia.

[ficha]
- Capas: contexto, zona (hasta 6), gatillo (hasta 4 pasos de 8 bloques) y salida.
- Cuenta en las últimas 1,000 velas cerradas.
- «Todas» se puede probar; «Solo esta» y los dibujos solo valen en la simulación.
- Cada guardado con cambios es una versión; se guardan las últimas 30.
- Nada de lo que pinta está validado contra el azar.
