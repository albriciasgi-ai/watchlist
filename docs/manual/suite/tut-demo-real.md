---
id: suite.tut-demo-real
app: suite
pantalla: suite:bot/config
tipo: tutorial
titulo: Pasar de Demo a Real y volver
capitulo: 12 · Tutoriales
orden: 3
duracion: 5 minutos, más la revisión
actualizado: 2026-12-04
archivos:
  - 12.AltagraciaTradingSuite/web/src/BotAccounts.jsx
  - 12.AltagraciaTradingSuite/web/src/CentralView.jsx
  - 12.AltagraciaTradingSuite/server/kitchen_auto.py
---

Cambiar el bot a tu cuenta Real, con todo lo que hay que revisar antes, y volver a la Demo. Son **dos llaves distintas**: la cuenta activa del bot (vale para todo: panel, alertas y central) y el permiso de Real de la central.

> [dinero] Con la cuenta Real activa, el panel de trading, las alertas permitidas y, si le das el permiso, la central operan con tu dinero.

## Paso 1 · Revisa antes de cambiar

- **Riesgo del día:** Bot › Configuración › Riesgo. Pon un límite diario: de fábrica es 0, sin límite. Ver [La configuración del bot](pagina:suite.bot-config).
- **Riesgo por trade** de cada moneda que vayas a operar, y **qué puede operar** (Largos, Cortos, Ambos).
- **Orígenes:** solo los que quieras que abran operaciones solas.
- **La Cabina de la Demo:** lo abierto ahí sigue en Bybit al cambiar, pero el bot deja de vigilarlo. Ciérralo o déjalo con su stop.
- **Pausa:** si quieres cambiar sin que nada se abra solo mientras revisas, pulsa «Pausar» arriba primero.

## Paso 2 · Cambia la cuenta del bot

[marcas suite-tut-cuenta.png]
1. **«Cambiar la cuenta con que opera el bot»:** muestra la actual → la nueva y su tipo.
2. **El diálogo:** con una Real sale en rojo, con «Cuenta REAL: las alertas y el panel operarán con dinero real.» y el foco en Cancelar.

En **Bot › Configuración › Cuentas de Bybit**, pulsa **Usar esta…** en tu cuenta Real, lee el diálogo y confirma con **Usar «nombre»**.

**Deberías ver:** la barra de arriba en rojo, «REAL · nombre», y la Cabina con el saldo de la Real.

**Si no lo ves:** si el bot rechaza el cambio, había una orden saliendo: espera unos segundos e inténtalo otra vez. Ver [Las cuentas de Bybit](pagina:suite.bot-cuentas).

**Por qué importa:** desde aquí, cualquier orden del panel va a tu dinero. La central todavía no: necesita su propio permiso (paso 3).

## Paso 3 · Si quieres que la central opere en Real

[marcas suite-tut-real.png]
1. **«Permitir que la central opere en Real»:** pasa de «Solo Demo» a «Demo o Real».
2. **Lo que dice:** los frenos y topes que siguen (órdenes por día, una posición por moneda, el riesgo del día del bot) y que ninguna estrategia ha pasado las tres fases del backtesting global.
3. **«Permitir Real».**

En **Semáforos › Tablero**, en la tarjeta Semiautomática, pulsa **«solo Demo»** y confirma **Permitir Real** solo si de verdad lo quieres.

**Deberías ver:** «operando en Real» en la tarjeta.

**Por qué importa:** sin este permiso, con la cuenta Real activa la central **solo avisa**. Lo comprueban dos: el servidor de la suite y el bot.

## Paso 4 · Volver a la Demo

1. **Semáforos:** pulsa el permiso de Real para quitarlo (un clic, sin confirmación), o **Apagar todo**.
2. **Bot › Configuración › Cuentas de Bybit:** **Usar esta…** en la Demo.
3. Revisa que la barra vuelva a ámbar, «DEMO · …», y mira la Cabina de la Real: lo que quedó abierto sigue en Bybit con su stop, pero el bot ya no lo vigila.

[ficha]
- Dos llaves: la cuenta del bot y el permiso de Real de la central.
- Antes: límite diario, riesgo por moneda, orígenes.
- Barra roja = Real; ámbar = Demo.
- Volver: quitar el permiso y activar la Demo.
