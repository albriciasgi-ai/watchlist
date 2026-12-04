---
id: suite.bot-cabina
app: suite
pantalla: suite:bot/cabina
tipo: referencia
titulo: La Cabina del bot
capitulo: 06 · Bot
orden: 1
actualizado: 2026-12-04
captura: suite-bot-cabina.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/BotCabin.jsx
  - 12.AltagraciaTradingSuite/web/src/botCabin.js
  - 12.AltagraciaTradingSuite/web/src/botBook.js
  - 12.AltagraciaTradingSuite/web/src/botPulse.js
  - 12.AltagraciaTradingSuite/web/src/SuiteShell.jsx
  - 12.AltagraciaTradingSuite/web/src/LiveXray.jsx
---

Todo lo abierto en Bybit de un vistazo: la cuenta, el riesgo del día, si el bot responde y cada posición con su stop. Lo urgente sale primero y en rojo.

[marcas]
1. **La cuenta activa**, en la barra de arriba: «DEMO · nombre» en ámbar o «REAL · nombre» en rojo. Un clic lleva a sus [cuentas de Bybit](pagina:suite.bot-cuentas).
2. **Cuenta activa:** el patrimonio en USDT, lo disponible y el margen usado.
3. **P&L abierto:** lo que van ganando o perdiendo las posiciones, y cuántas no tienen stop.
4. **Riesgo del día:** lo arriesgado hoy contra el límite. La barra se pone ámbar al 70 % y roja al 100 %. Un clic lleva a cambiar el límite.
5. **Bot:** si responde («Operando», «En pausa», «Sin respuesta»), si su WebSocket está conectado y el botón «Pausar todo…».
6. **Radiografía en vivo:** las 7 señales de cada posición, desde que abrió hasta ahora: verde a favor, rojo en contra.
7. **El aviso rojo** de una posición sin stop, con «Poner SL…» y «Cerrar…».
8. **Cada posición:** lado, apalancamiento, tamaño, entrada, origen y antigüedad; la barra del stop al objetivo con dónde está el precio; el P&L, el ROI y la R; y sus botones.
9. **Órdenes pendientes:** cada Limit sin llenar, con su SL, su TP, a qué distancia está el precio y «Cancelar…».
10. **Quién puede abrir operaciones:** los orígenes que el bot acepta (en verde los permitidos). «Cambiar» lleva a la [configuración](pagina:suite.bot-config).

## Qué mirar primero

1. **La cuenta** (1): ¿es la que crees?
2. **Rojo en la lista:** una posición «SIN STOP» o con el precio más allá de su stop. Con «lo urgente primero», salen arriba.
3. **El Bot** (5): si dice «Sin respuesta», nada nuevo se abre ni se mueve. Ver [El bot no responde](diagnostico:suite.bot-no-responde).
4. **El Riesgo del día** (4): si se acabó, el bot no abre más hoy.

## Poner o mover un stop

1. En la posición, **Mover SL** (o **Poner SL…** si no tiene).
2. El diálogo propone un precio con el % de stop de esa moneda (o 2 % si no tiene; 4 % para el TP).
3. Escribe el precio con punto decimal y sin separador de miles. Abajo dice cómo quedará: «Quedará en X (al tick). Si el precio llega ahí: ±N USDT (sin comisiones) · a x% del precio ahora».
4. **Mover el SL** (o **Poner el SL**). Con el TP: **Guardar el TP**, o **Quitar el TP** si dejas el campo vacío.

> [cuidado] El stop de un largo va por debajo del precio de ahora y el de un corto, por encima. Si no, sale «El stop de un largo va por debajo del precio ahora» y no se manda nada.

## Cerrar una posición o cancelar una orden

- **Cerrar…:** «Cerrar la posición a mercado». Cierra a mercado y solo para reducir: no abre nada nuevo. Muestra el P&L de ahora, sin comisiones.
- **Cancelar…** en una pendiente: «Cancelar la orden». Si ya se llenó en parte, lo llenado queda como posición.
- **Gráfico:** abre la moneda en otra pestaña (la del Bot), para ver la posición sobre las velas.

> [dinero] Con la cuenta REAL, los diálogos salen en rojo. Cerrar a mercado no se puede deshacer.

## Pausar todo el trading

**Pausar todo…** (en la tarjeta Bot o en la barra de arriba) pide confirmar «Operando → En pausa»:

- no se abren operaciones nuevas (ni alertas, ni semiautomática, ni panel);
- las posiciones siguen en Bybit con su stop y su objetivo;
- cerrar, mover SL o TP y cancelar siguen funcionando.

**Reanudar…** lo deshace.

## Los avisos de la Cabina

- **«X no tiene stop. Su pérdida no tiene límite.»** La posición está abierta sin SL. Ponlo o ciérrala. Si dice «Es una posición externa (no la abrió el bot)», la abriste en Bybit o con otra app.
- **«Saldo: Bybit no respondió»:** la cuenta no dio su saldo; las posiciones pueden seguir bien. Mira otra vez en un minuto.
- **«Faltan las claves de Bybit»:** el bot no tiene una cuenta activa. Ve a [Cuentas de Bybit](pagina:suite.bot-cuentas).
- **«N SL o TP fallidos»** en la tarjeta Bot: el bot no pudo poner un stop u objetivo en alguna orden. Revisa la Actividad, filtro Avisos.
- **«No se encontró en el libro del bot.»:** la posición ya se cerró o cambió. Espera dos segundos a que la lista se ponga al día.

## Cómo funciona por dentro

- La página lee el estado del bot cada 5 s, su WebSocket cada 15 s, los trades cada 30 s y el libro de posiciones cada 2 s.
- «Lo urgente primero»: sin stop o con el precio pasado de su stop, luego cerca del stop, luego el resto.
- La Cabina no habla con Bybit: todo pasa por el bot (puerto 5000), que es quien tiene las claves.

[ficha]
- Mira la cuenta (ámbar DEMO, rojo REAL) antes que nada.
- Rojo = sin stop o pasado del stop: Poner SL o Cerrar.
- Pausar: no abre nada nuevo; lo abierto sigue protegido.
- Riesgo del día al 100 %: el bot no abre más hoy.
