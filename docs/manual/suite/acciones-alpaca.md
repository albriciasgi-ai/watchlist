---
id: suite.acciones-alpaca
app: suite
pantalla: suite:bot/config
tipo: referencia
titulo: Acciones con Alpaca en el bot
capitulo: 09 · Acciones
orden: 2
actualizado: 2026-12-04
captura: suite-alpaca-config.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/AlpacaConfig.jsx
  - 12.AltagraciaTradingSuite/web/src/AlpacaCabin.jsx
  - 12.AltagraciaTradingSuite/server/stock_exec.py
  - 12.AltagraciaTradingSuite/web/src/simBook.js
---

Para operar acciones de verdad (primero con dinero simulado de Alpaca paper) hacen falta tres pasos en **Bot › Configuración › Acciones (Alpaca)**: la cuenta de Alpaca en el bot, los datos en vivo y el ejecutor «bot». Sin ellos, todo sigue en el [simulador](pagina:suite.acciones).

[marcas]
1. **Lo que hace falta**, en una línea, y si hay cambios que valen al reiniciar.
2. **Paso 1 · La cuenta de Alpaca del bot:** sus cuentas, con modo, patrimonio y posiciones; «Usar esta…», agregar y «Apagar Alpaca…».
3. **Paso 2 · Los datos de las acciones:** Apagado (diferido 17.5 min), IEX o SIP.
4. **Paso 3 · El ejecutor de las órdenes de acciones:** el simulador o el bot con Alpaca.

Cada paso dice **LISTO** o **FALTA**, y cada opción **CORRIENDO** o **AL REINICIAR**. Más abajo: **Ajustes de las acciones del bot**, los **orígenes automáticos** y las **cuentas LIVE**.

## Practicar en vivo con Alpaca paper

1. **Paso 1:** «Agregar la paper con las claves de la suite…». Usa las claves de datos de `config/suite.json`: no se escriben otra vez y la página no las ve. Confirma.
2. En su fila, **Usar esta…**: «Cuenta PAPER: dinero simulado, precios reales.» Confirma.
3. **Paso 2:** en **IEX: en vivo, gratis**, pulsa «Usar este…». Queda **AL REINICIAR**.
4. **Paso 3:** en **El bot con Alpaca**, «Usar este…». Queda **AL REINICIAR**.
5. Reinicia la suite (bandeja › Reiniciar). Los pasos 2 y 3 pasan a **CORRIENDO**.
6. En el gráfico, con una acción, el panel dice **«Panel de Trading · ALPACA PAPER»** y la confirmación, «Confirmar orden en ALPACA PAPER (papel)».

> [nota] IEX es un solo exchange (cerca del 2 al 4 % del volumen): «el volumen, los footprints y el order flow del día quedan cortos hasta que el repaso de la noche baja el día completo». Sirve para practicar en paper. El SIP en vivo es de pago (Algo Trader Plus, 99 USD al mes); sin la suscripción Alpaca lo rechaza.

## Antes de pasar a LIVE, revisa

- Que la práctica en paper esté hecha: la app lo pide así («Hazlo después de la semana en paper.»).
- **Cuentas LIVE:** de fábrica **PROHIBIDAS**. «Permitir…» pide confirmar con «Permitir dinero real». Sin eso, el bot no activa una cuenta LIVE.
- Activar la cuenta LIVE: «Cuenta LIVE: las órdenes de acciones moverán dinero real.»
- El panel dirá «ALPACA LIVE» y la confirmación «(DINERO REAL)».

> [dinero] Con el ejecutor «bot» y una cuenta LIVE activa, cada orden del panel de acciones, cada movimiento de sus posiciones y la semiautomática (si su origen está permitido) mueven dinero real en Alpaca.

## El ejecutor «bot» sin datos en vivo

El ejecutor «bot» **solo vale con los datos en vivo**: con el reloj 17.5 minutos atrás, una señal llegaría vieja.
Sin el vivo, las órdenes siguen en el simulador y lo dice: «el ejecutor «bot» pide los datos en vivo (stocks_live): sin ellos las órdenes van al simulador».

## Ajustes, orígenes y la Cabina

- **Ajustes de las acciones del bot:** Riesgo de fábrica por orden (USD), Órdenes automáticas por día (0 sin tope), Valor máximo de una orden (USD, 0 sin tope), «Cerrar antes del cierre: minutos», Spread máximo a mercado (R) y «Cuánto puede alejarse el precio de la señal (R)». «Guardar…» pide confirmar.
- **Orígenes automáticos de acciones:** «Bloqueados de fábrica, aparte de los de Bybit. Las órdenes del panel (a mano) no dependen de esto.» Permitir CENTRAL deja que la semiautomática mande al bot (solo con el ejecutor «bot»).
- **En la Cabina** aparece **Acciones · Alpaca** con PAPER o LIVE, sus posiciones y órdenes pendientes: **Mover SL**, mover el objetivo, **Cerrar…** («Cerrar la posición a mercado»; antes se cancelan su stop y su objetivo) y **Cancelar…**. Se ve aunque el ejecutor sea el simulador. Ver [La Cabina](pagina:suite.bot-cabina).
- En el Journal, la fuente **«Alpaca (acciones)»** trae estos trades, con su decisión.

## Errores comunes

- **«El bot que está corriendo es de antes de las acciones (fase 8): reinícialo (puerto 5000) para manejar Alpaca desde aquí.»**
- **«La variable SUITE_STOCKS_LIVE tapa lo guardado.»:** la variable de arranque manda sobre lo elegido aquí.
- **Cambié el paso 2 o 3 y no pasa nada:** vale al reiniciar la suite: «Hay cambios guardados que valen al reiniciar la suite».
- **«Hoy el bot no tiene cuenta de Alpaca activa: las órdenes no saldrían.»:** activa una en el paso 1.

## Cómo funciona por dentro

- Los pasos 2 y 3 se guardan en `config/suite.json` (`stocks_live` y `stocks_executor`).
- Cada cambio pide confirmar y el servidor exige su palabra: `CAMBIAR_CLAVES`, `CAMBIAR_CUENTA`, `CAMBIAR_CONFIG`; el ejecutor «bot», además `ENVIAR_ORDEN_REAL`; permitir LIVE, `PERMITIR_LIVE`.
- Las claves de Alpaca van directo al bot: la suite no las guarda ni las muestra.
- Con el ejecutor «bot», la orden es una **bracket** (entrada, stop y objetivo) en `/api/stocks/order` del bot, que vuelve a validar todo contra Alpaca. Con Alpaca no hay orden stop de entrada: «Con Alpaca la entrada es a mercado o Limit: el bracket no lleva una orden stop de entrada».
- Bybit no cambia con nada de esta sección.

[ficha]
- Tres pasos: cuenta paper, datos IEX, ejecutor «bot»; reiniciar.
- Pasos 2 y 3: valen al reiniciar.
- Sin datos en vivo, todo va al simulador.
- LIVE prohibido de fábrica; permitirlo es dinero real.
- La confirmación dice SIMULADA, ALPACA PAPER o ALPACA LIVE.
