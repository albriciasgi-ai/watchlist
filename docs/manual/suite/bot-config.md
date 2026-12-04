---
id: suite.bot-config
app: suite
pantalla: suite:bot/config
tipo: referencia
titulo: La configuración del bot
capitulo: 06 · Bot
orden: 3
actualizado: 2026-12-04
captura: suite-bot-monedas.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/BotConfig.jsx
  - 12.AltagraciaTradingSuite/web/src/ux.js
  - 12.AltagraciaTradingSuite/server/bot_routes.py
---

Las monedas que el bot opera y cuánto arriesga en cada una, el límite del día, quién puede mandarle alertas y cómo manda las órdenes. Todo vale para la **cuenta activa**, y cada cambio se confirma mostrando antes → después.

[marcas]
1. **Las secciones:** Riesgo, Orígenes de alertas, Monedas (la que abre), Cuentas de Bybit, Acciones (Alpaca), Celulares y Ejecución.
2. **Agregar moneda** y **Riesgo para todas…**
3. **Cada moneda:** si opera, su riesgo por trade, su stop y objetivo en %, su apalancamiento y su precisión de Bybit. Un clic la abre.
4. **El editor** de la moneda elegida.
5. **«Leer otra vez»:** vuelve a leer de Bybit el tick, el paso, el mínimo y el máximo de cantidad.
6. **«Guardar en el bot…»:** muestra lo que cambia y lo guarda.

## Agregar una moneda

1. **Monedas › Agregar moneda**.
2. Escribe el par de Bybit terminado en USDT (`LINKUSDT`).
3. Revisa lo que trae: **3 USDT** de riesgo, stop **2.2 %**, objetivo **4.5 %**, apalancamiento **10x**.
4. **Guardar en el bot…**: el bot lee su precisión de Bybit y la agrega **«Desactivada»**.
5. Ábrela y en **«Qué puede operar»** elige Largos, Cortos o Ambos. Guarda otra vez.

> [nota] Una moneda «Desactivada» no abre nada: ni con alertas ni desde el panel de trading. «Solo largos» rechaza también un corto del panel.

## Cambiar el riesgo, el stop o el apalancamiento de una moneda

1. Abre la moneda en la tabla.
2. Cambia lo que quieras:
   - **Riesgo / trade** en USDT, mayor que 0;
   - **Stop** de 0 a 50 % y **Objetivo** de 0 a 500 % (los usan las alertas que no traen su stop);
   - **Apalancamiento**, un entero de 1 a 100.
3. **Guardar en el bot…** muestra «Vas a cambiar» con cada valor antes → después. Confirma.

> [cuidado] El apalancamiento se fija ya en Bybit para la cuenta activa («Se fija ya en Bybit para la cuenta activa.»). Con una posición abierta en esa moneda cambia su margen y su precio de liquidación: el editor lo avisa.

## Cuando una moneda no tiene precisión

El panel de trading dice «… no tiene el tick o el paso de cantidad en el bot: «Sincronizar precisión»…». En esta versión el botón se llama **«Leer otra vez»**:

1. Monedas › abre la moneda.
2. En la línea «Precisión de Bybit: tick … · paso … · mínimo …», pulsa **Leer otra vez**.
3. Sale «Precisión de BTCUSDT leída de Bybit.» (o «No se pudo leer la precisión.»).

Sirve también cuando Bybit cambia el tick de una moneda.

## Riesgo del día

[marcas suite-bot-riesgo.png]
1. **Arriesgado hoy** y **«Volver a cero…»**: pone en cero lo de hoy, con confirmación.
2. **Límite diario** en USDT (entero; 0 = sin límite) y **Guardar…**
3. **Riesgo por trade, para todas** y **«Aplicar a las N…»**.

- Al llegar al límite, el bot no abre más operaciones hoy. Vuelve a 0 a medianoche.
- Cuenta lo que cada operación pierde en su stop, con comisiones. De fábrica el límite es 0: sin límite.

## Orígenes de alertas

[marcas suite-bot-origenes.png]
1. **El interruptor de cada origen:** verde «PERMITIDO», gris «BLOQUEADO».
2. **Central** es la semiautomática de los Semáforos: sin ella permitida, ninguna señal de la central abre nada.

- **Watchlist:** el Swing de la Watchlist (App 2/7). **Central:** la semiautomática de los Semáforos. **Analizador:** App 4/8. **Order Flow:** App 5/9.
- Una alerta de un origen bloqueado queda anotada en la [Actividad](pagina:suite.bot-actividad), sin operar.
- De fábrica solo el Analizador está permitido.

> [dinero] Al permitir un origen, sus alertas abren operaciones en la cuenta activa, con el riesgo de cada moneda.

## Ejecución

- **Integrado:** manda la orden con su SL y TP en una sola llamada (el de siempre).
- **Secuencial:** manda la orden y después pone el SL y el TP sobre la posición.

## Errores comunes

- **«El bot no lo aceptó.»:** el bot rechazó el valor; mira que esté dentro de los rangos de arriba.
- **Buscar cómo quitar una moneda:** en la suite no se quitan; se dejan «Desactivada».
- **Cambiar algo creyendo que es para otra cuenta:** todo vale para la cuenta activa (la de la barra de arriba).

## Cómo funciona por dentro

- Cada cambio lleva una palabra que el servidor de la suite exige (`CAMBIAR_CONFIG`, `CAMBIAR_APALANCAMIENTO`): un clic suelto o una página ajena no puede cambiar nada.
- La configuración vive en el bot (`3.TradingBot_Python/config/trading_config.json`); la suite solo la lee y la manda a cambiar.

[ficha]
- Moneda nueva: 3 USDT, 2.2 %, 4.5 %, 10x, y queda Desactivada.
- Precisión: «Leer otra vez» en el editor.
- Límite diario 0 = sin límite.
- Central bloqueada = la semiautomática no abre nada.
