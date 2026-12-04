---
id: suite.semaforos-senales
app: suite
pantalla: suite:central/senales
tipo: referencia
titulo: Las señales de la central
capitulo: 08 · Semáforos
orden: 4
actualizado: 2026-12-04
captura: suite-semaforos-senales.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/CentralView.jsx
  - 12.AltagraciaTradingSuite/web/src/centralBoard.js
  - 12.AltagraciaTradingSuite/web/src/centralNotifications.js
---

Cada señal de los últimos 8 días, con qué se hizo con ella. Es el lugar para saber por qué una señal no abrió nada.

[marcas]
1. **Moneda.**
2. **Estrategia.**
3. **Qué se hizo:** Orden enviada, Solo avisó, Frenada, o Sin confirmar o rechazada.
4. **Cada señal:** cuándo se supo, la moneda, la estrategia, el lado, el cierre de la vela, qué se hizo y las notas. Un clic abre la moneda en el gráfico.

## Qué significa cada estado

- **ORDEN ENVIADA:** el bot la aceptó. Dice la cantidad, el SL, el TP y «automática» si salió por la automática.
- **SOLO AVISÓ:** no tenía ticket («no tiene ticket»), o una regla lo dejó en aviso: ticket o semiautomática apagados, lado no permitido, solo Demo, o largo y corto en la misma vela.
- **FRENADA:** la paró un freno: tarde, hueco en las velas, order flow atrasado, tope del día, el precio se alejó, el bot en pausa, ya había posición. Ver [los frenos](pagina:suite.semaforos-frenos).
- **SIN CONFIRMAR:** se mandó y no llegó respuesta: pudo entrar. **Revisa Bybit antes de reintentar.**
- **RECHAZADA:** el bot dijo que no (el motivo va en las notas).

Las notas: «vela(s) tarde», «hueco en las velas», «order flow atrasado», «bloques sin contar», «avisó al celular».

> [cuidado] «Sin confirmar» no es «no entró». Mira la [Cabina](pagina:suite.bot-cabina) antes de abrir otra a mano.

## Los avisos

- **Avisos de Windows:** los da solo la pestaña 1, con el permiso del navegador. Revisa cada 10 s y muestra hasta 5 por vuelta: «Cierre BTCUSDT · …» con lo que se hizo. Lo de antes de abrir la página no avisa.
- En el tablero se lee su estado: «Avisos de Windows: encendidos», «bloqueados en el navegador», «sin permiso todavía» o «los da la pestaña 1».
- **Al celular:** si la puerta móvil está encendida.

## Para responder preguntas

- **¿Por qué no abrió?** Filtra **Qué se hizo › Solo avisó** o **Frenada** y lee la nota.
- **¿Algo quedó en duda?** Filtra **Sin confirmar o rechazada**.
- **¿Cuántas da una estrategia?** Filtra por **Estrategia**; o mira sus barras de 7 días en [Estrategias](pagina:suite.semaforos-armar).

## Cómo funciona por dentro

- La tabla se lee de nuevo cada 2 minutos. Las señales se guardan en `data/kitchen/signals`.
- «Se supo» es cuando la vio el vigilante; «Cierre» es el de la vela que la dio.

[ficha]
- Enviada / Solo avisó / Frenada / Sin confirmar / Rechazada.
- Sin confirmar: revisar Bybit antes de reintentar.
- Avisos de Windows: solo la pestaña 1.
