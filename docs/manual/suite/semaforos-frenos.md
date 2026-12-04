---
id: suite.semaforos-frenos
app: suite
pantalla: suite:central/tablero
tipo: referencia
titulo: Ticket, semiautomática, automática y frenos
capitulo: 08 · Semáforos
orden: 3
actualizado: 2026-12-04
captura: suite-semaforos-semi.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/CentralView.jsx
  - 12.AltagraciaTradingSuite/web/src/CentralParts.jsx
  - 12.AltagraciaTradingSuite/web/src/central.js
  - 12.AltagraciaTradingSuite/server/kitchen_auto.py
---

Qué hace la central cuando una estrategia armada da señal: solo avisar, mandar la orden de su ticket, o mandarla sola con la salida de la estrategia. Y los frenos que la paran.

[marcas]
1. **Vigilante:** si está leyendo las velas, cuántas estrategias y monedas, y su próxima vuelta.
2. **Señales de hoy** (día de Colombia): enviadas, «solo avisaron», frenadas y «con problema».
3. **El interruptor general** de la semiautomática. Apagado, no sale ninguna orden.
4. **El permiso de Real:** «solo Demo», «cuenta Real: solo avisa», «Real permitido» u «operando en Real».
5. **El tope del día:** cuántas órdenes puede mandar en un día.
6. **«Apagar todo»:** el interruptor, cada ticket, cada automática y el permiso de Real.

Debajo del mapa, **Señales de hoy** lista cada una con lo que se hizo.

## Los tres modos de una estrategia armada

- **Solo avisar** (sin ticket ni automática): la señal se anota y avisa; no manda nada.
- **Ticket:** fijas tú la orden de esa estrategia en esa moneda: lados, tamaño, stop y objetivo. Vale **hasta que lo quites**; no vence solo.
- **Automática:** la orden sale con la salida guardada en esa versión de la estrategia.

En los dos últimos, la orden sale **solo con la semiautomática encendida** (3), a mercado, al bot, con origen «Central».

> [dinero] Una orden de la central es real en la cuenta activa del bot. Sin el permiso de Real, solo sale con una cuenta Demo activa.

## Poner un ticket

1. En el tablero (menú ⋯ de una fila, o el detalle del mapa), **Poner un ticket…**
2. Llena:
   - **Opera:** Largos y cortos, Solo largos o Solo cortos;
   - **Sus trades:** En firme o **De prueba** (desde el 04/12). Los de prueba salen con «PRUEBA» en el journal y no cuentan en los análisis;
   - **Tamaño:** Por riesgo (lo que se pierde en el stop, con comisiones) o Monto fijo;
   - **Stop:** a N ATR de la entrada, detrás de la vela de la señal, en el borde lejano de la zona o en el swing anterior, con su **aire** en ATR;
   - **Objetivo** en R.
3. **Dejar listo…** (con confirmación) o **Guardar apagado**.

De fábrica parte de la salida guardada de la versión; si no hay, de 10 USDT de riesgo, stop a 1.5 ATR, aire 0.1 y objetivo 2R.

> [nota] El stop nunca queda a menos de 0.25 ATR de la entrada. Si no hay zona o swing, el stop vuelve a ATR. El riesgo incluye la comisión de entrada y de salida (0.055 % por lado).

> [dinero] Un ticket «De prueba» manda órdenes de verdad, igual que uno en firme. Solo cambia cómo las anota el journal.

## Encender la semiautomática

1. Pulsa el interruptor (3). La confirmación muestra el tope del día y el máximo de 0.5 ATR que el precio puede haberse movido.
2. Confirma. Apagarla no pide confirmación.

## El permiso de Real

1. Pulsa el enlace «solo Demo» (4).
2. Lee «Permitir que la central opere en Real»: «Solo Demo → Demo o Real».
3. **Permitir Real.** Quitarlo es un clic.

Lo comprueban dos: el servidor de la suite («la cuenta activa del bot es Real y la central solo opera en Demo: Real se permite en el tablero») y el bot, que rechaza la orden si su cuenta no es de práctica.

> [dinero] Con el permiso dado y la cuenta Real activa, cada señal con ticket o automática abre con tu dinero.

## El tope del día

- De fábrica, **5 órdenes por día**; se cambia de 1 a 50 con el enlace (5).
- Cuentan las enviadas y las de resultado desconocido. El día es UTC (empieza a las 7 p. m. de Colombia).
- Al llegar, la señal queda **frenada**: «tope de N ordenes por dia».

## Los frenos, en orden

La central revisa esto antes de mandar; el primero que falla la frena o la deja en aviso:

1. ticket apagado, o semiautomática apagada;
2. largo y corto en la misma vela: no abre ninguno;
3. el ticket no opera ese lado;
4. la señal llegó tarde: más de una vela o más de 90 s;
5. falta alguna vela reciente, el order flow de la vela no había llegado, o la estrategia tiene bloques que no cuentan en vivo;
6. el tope del día;
7. el precio se alejó más de 0.5 ATR del cierre de la señal;
8. el bot está en pausa, o la cuenta es Real sin el permiso;
9. ya hay una posición u orden en esa moneda: **una por moneda**.

## Errores comunes

- **Ticket listo pero nada sale:** la semiautomática está apagada, o el origen Central está bloqueado en el bot ([Orígenes](pagina:suite.bot-config)).
- **Pasar la cuenta del bot a Real y olvidar la central:** sin el permiso, solo avisa; con el permiso, opera. Míralo en (4).
- **Esperar que el tope cuente desde la medianoche de Colombia:** cuenta en UTC.

## Cómo funciona por dentro

- Tickets, automáticas y la configuración viven en `data/kitchen/auto.json`; lo enviado en el día, en `auto_sent.json`.
- Cada cambio pide una palabra al servidor: `ARMAR_SEMIAUTOMATICA` (ticket), `ARMAR_AUTOMATICA` y `OPERAR_EN_REAL`.

[ficha]
- Sin la semiautomática encendida no sale nada.
- Ticket: no vence; 10 USDT, 1.5 ATR, 2R de fábrica.
- Tope: 5 por día (1 a 50), día UTC.
- Sin permiso de Real: solo Demo.
- Una posición por moneda.
