---
id: suite.tut-ticket-demo
app: suite
pantalla: suite:central/estrategias
tipo: tutorial
titulo: Armar una estrategia en vivo con un ticket, primero en Demo
capitulo: 12 · Tutoriales
orden: 1
duracion: 10 minutos
actualizado: 2026-12-04
archivos:
  - 12.AltagraciaTradingSuite/web/src/CentralStrategies.jsx
  - 12.AltagraciaTradingSuite/web/src/CentralParts.jsx
  - 12.AltagraciaTradingSuite/server/kitchen_auto.py
---

De una estrategia guardada en la Cocina a una orden real en la cuenta **Demo**, cuando su señal llega. Al terminar tendrás la estrategia armada, un ticket listo y la semiautomática encendida, sin tocar dinero real.

> [nota] Antes: la estrategia tiene que estar guardada en la Cocina (gráfico › Cocina › Guardar) y la cuenta activa del bot tiene que ser la Demo (barra de arriba en ámbar: «DEMO · …»).

## Paso 1 · Arma la estrategia

[marcas suite-semaforos-armar.png]
1. **Versión:** la que quieres en vivo.
2. **Marco:** el mismo con que la probaste.
3. **Monedas:** empieza con una o dos.

En **Semáforos › Estrategias**, pulsa **Armar…** en su tarjeta y llena los pasos 1 a 3. Deja apagadas la automática y el ticket por ahora y pulsa **Armar**.

**Deberías ver:** la tarjeta con **ARMADA**, «versión · marco · monedas» y, en el Tablero, su cuadro en el mapa.

**Si no lo ves:** si no está en la lista, no se guardó en la Cocina; si está pero el tablero dice «Nada armado todavía», pulsa Armar otra vez. Ver [La estrategia guardada no aparece](diagnostico:app1.estrategia-no-aparece).

**Por qué importa:** guardar no arma. Solo lo armado lo lee el vigilante en cada vela que cierra; lo de antes de armar no cuenta.

## Paso 2 · Pon su ticket

[marcas suite-tut-ticket.png]
1. **El ticket:** qué lados opera, el tamaño, el stop, el aire y el objetivo en R.
2. **Guardar apagado:** lo deja escrito, sin enviar nada.
3. **Dejar listo…:** lo enciende, con una confirmación.

En el **Tablero**, elige el cuadro de la estrategia y en su detalle pulsa **Poner un ticket…** (o **Editar…**). Para empezar, **Por riesgo** con un monto pequeño (de fábrica, 10 USDT), el stop que propone y el objetivo en 2R. Pulsa **Dejar listo…** y confirma.

**Deberías ver:** en el detalle, «Ticket listo: …» con lo que pusiste, y en «Si se da» la orden exacta que saldría ahora.

**Si no lo ves:** si dice «Ticket apagado», usa **Encender el ticket…**.

**Por qué importa:** el ticket fija la orden: sin él, una señal solo avisa. El riesgo ya incluye las comisiones de entrada y salida.

## Paso 3 · Enciende la semiautomática

[marcas suite-semaforos-semi.png]
3. **El interruptor general:** apagado, no sale ninguna orden aunque haya tickets.
4. **«solo Demo»:** así debe quedar en este tutorial.
5. **El tope del día:** cuántas órdenes puede mandar en un día.

Pulsa el interruptor (3) y confirma. Revisa que diga **«solo Demo»** (4) y un tope bajo (5); de fábrica, 5.

**Deberías ver:** «Encendida» y «0 de N órdenes hoy · el bot permite CENTRAL ✓».

**Si no lo ves:** si dice que el bot no permite CENTRAL, ve a Bot › Configuración › [Orígenes de alertas](pagina:suite.bot-config) y permítelo. Ver [La semiautomática no envió la orden](diagnostico:suite.semiautomatica).

**Por qué importa:** es el último interruptor antes del bot. «Apagar todo» lo apaga junto con los tickets, las automáticas y el permiso de Real.

## Paso 4 · Espera la señal y revisa lo que pasó

[marcas suite-semaforos-senales.png]
3. **Qué se hizo:** Orden enviada, Solo avisó, Frenada, o Sin confirmar o rechazada.
4. **La señal**, con sus notas.

Cuando el cuadro se ponga verde, mira **Semáforos › Señales**. Una «ORDEN ENVIADA» aparece también en la [Cabina](pagina:suite.bot-cabina) como posición de la Demo.

**Deberías ver:** la señal con «ORDEN ENVIADA» y su cantidad, SL y TP.

**Si no lo ves:** «SOLO AVISÓ» o «FRENADA» traen la razón en la nota; [los frenos](pagina:suite.semaforos-frenos) explican cada una. «SIN CONFIRMAR»: revisa la Cabina antes de cualquier otra cosa.

**Por qué importa:** en Demo ves cómo se comporta en vivo sin arriesgar nada. Déjala al menos 30 señales antes de pensar en Real: ninguna estrategia está validada contra el azar en vivo.

[ficha]
- Guardar no arma: Armar.
- Ticket: Por riesgo, monto pequeño, 2R.
- Semiautomática encendida y «solo Demo».
- Señales: qué se hizo con cada una.
