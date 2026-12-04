---
id: suite.bot-cuentas
app: suite
pantalla: suite:bot/config
tipo: referencia
titulo: Las cuentas de Bybit
capitulo: 06 · Bot
orden: 4
actualizado: 2026-12-04
captura: suite-bot-cuentas.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/BotAccounts.jsx
  - 12.AltagraciaTradingSuite/server/bot_routes.py
---

El bot guarda varias cuentas de Bybit, Demo o Real, y opera con **una sola a la vez**: la activa. Aquí se agregan y se cambia cuál es.

[marcas]
1. **La activa**, marcada «activa». Es la de la barra de arriba de la suite.
2. **«Usar esta…»:** pasa el bot a esa cuenta.
3. **Agregar una cuenta:** nombre, API key, API secret y la casilla Demo.

Cada fila dice su tipo (DEMO, o REAL en rojo), el final de su clave, el patrimonio, lo disponible y sus posiciones («sin SL» si alguna no tiene stop). También **Renombrar** y **Borrar…** (la activa no se puede borrar).

## Agregar una cuenta

1. En Bybit, crea una clave de API con permiso de órdenes (Contracts: Orders y Positions). **Sin permiso de retiro.**
2. Escribe un nombre que diga qué es («Demo pruebas», «Real BTC»), la API key y la API secret.
3. Deja marcada **Demo** si la clave es de la cuenta Demo de Bybit; desmárcala solo para una Real.
4. **Agregar cuenta…** confirma «Guardar la cuenta en el bot». No pasa a ser la activa hasta que la elijas.

> [nota] Si Bybit rechaza la clave, la cuenta se guarda igual con el aviso «Se guardó, pero Bybit rechazó la clave: …». Revisa la clave y sus permisos.

## Cambiar de cuenta

1. En la cuenta que quieres, **Usar esta…**
2. Lee el diálogo «Cambiar la cuenta con que opera el bot»: muestra «actual → nueva · DEMO/REAL».
3. Confirma con **Usar «nombre»**.

Antes de confirmar, revisa:

- **El tipo:** si va a una Real, el diálogo sale en rojo y dice «Cuenta REAL: las alertas y el panel operarán con dinero real.» El foco queda en Cancelar.
- **Lo abierto en la cuenta actual:** sigue en Bybit con su stop y su objetivo, pero el bot deja de vigilarlo.
- **Que nada esté saliendo:** si el bot está mandando una orden, rechaza el cambio; inténtalo otra vez en unos segundos.

> [dinero] El bot opera solo con la cuenta activa: alertas automáticas, semiautomática y panel de trading. Pasar a Real mueve todo eso a tu dinero.

> [nota] Aunque la cuenta activa sea Real, la central de los Semáforos no manda nada sin su propio **permiso de Real**. Ver [Ticket, automática y frenos](pagina:suite.semaforos-frenos).

## Errores comunes

- **Pasar a Real para probar algo:** prueba en Demo; la Demo de Bybit tiene precios reales.
- **Una orden rechazada «por la cuenta»** justo después de cambiar: el panel tenía la cuenta de antes. Prepárala otra vez.
- **«El bot que está corriendo es de antes de las cuentas: reinícialo (puerto 5000)»:** el bot es viejo; ciérralo y ábrelo otra vez.

## Cómo funciona por dentro

- Las claves viven solo en el bot. La suite nunca las guarda ni las escribe en su registro; de la clave solo muestra los últimos 4 caracteres.
- Agregar pide la palabra `CAMBIAR_CLAVES`; cambiar de cuenta, `CAMBIAR_CUENTA`.
- El bot valida la clave contra Bybit al cambiar y responde 409 si hay una orden en curso.

[ficha]
- Una cuenta activa a la vez; es la de la barra de arriba.
- Clave sin permiso de retiro.
- Al cambiar, lo abierto sigue en Bybit pero el bot no lo vigila.
- La central necesita además su permiso de Real.
