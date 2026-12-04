---
id: app1.explorar-revision
app: app1
pantalla: app1:global/explorar/revision
tipo: referencia
titulo: Revisión a mano
capitulo: 10 · Barrido, búsqueda y régimen
orden: 4
actualizado: 2026-12-04
captura: app1-revision.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ReviewParts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/candidateReview.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/candidate_review.py
---

Un juego corto para medir **si tu criterio le suma algo a la estrategia**. La estrategia propone sus señales en un tramo de la fase 1, con la fecha y el precio ocultos, y tú decides en cada una.

[marcas]
1. **Explorar › Revisión a mano.**
2. **Los tres pasos:** propone, decides, y al final tú contra la regla.
3. **Tramo de N días** (28 de fábrica, de 7 a 120).
4. **«moneda al azar»:** entre las que ya corrieron esta regla en la fase 1.
5. **«Empezar una sesión de revisión».**

## Antes de empezar

- Usa **lo que está en la mesa**. Si en la mesa hay una estrategia con cambios sin guardar, la sesión usa la regla de «Avanzado» y la app lo avisa.
- La regla tiene que estar **corrida en la fase 1** de esa moneda: «Corre primero esta regla en la fase 1 de BTCUSDT: la revisión usa los elementos ya detectados».
- «Conviene una estrategia floja, que proponga mucho.» Con menos de **8 señales** en el tramo: «La regla da menos de 8 candidatos en N días: sube los días o afloja la regla».
- Solo la fase 1: las fases 2 y 3 quedan frescas.

## Hacer una sesión

1. **«Señal N de M · largo/corto».**
2. **Los puntos:** verde ganaste, rojo perdiste, gris no entraste, negro la de ahora.
3. **Lo que propone la regla:** lado, entrada, stop y objetivo.
4. **«Entro como la regla»** (tecla 1).
5. **«Entro con mi caja»** (tecla 2) y los botones **Dibujar caja larga / corta**.
6. **«No entro»** (tecla 3).
7. **Limit y seguir:** «Entrar en el precio de mi caja (limit)», las velas que espera, y «Tras entrar, seguir hasta que el trade cierre».

1. Pulsa **Empezar una sesión de revisión**. Con «moneda al azar», la ventana cambia a esa moneda y la retoma.
2. El gráfico llega hasta el cierre de la vela del candidato. Puedes ir atrás, cambiar de marco, usar indicadores y dibujar.
3. Decide:
   - **1 · Entro como la regla:** su entrada, su stop y su objetivo;
   - **2 · Entro con mi caja:** dibuja una caja TP/SL y elígela;
   - **3 · No entro.**
4. El gráfico avanza hasta la siguiente señal y ves cómo terminó lo anterior.
5. Para cortar antes: **Terminar la sesión aquí** («Lo decidido hasta aquí queda en el informe»).

Con tu caja:

- **Con limit** (de fábrica): la orden espera en el precio de entrada de tu caja **48 velas** (de 1 a 500); si el mercado ya está mejor, entra a mercado; si no llega, queda «sin llenar».
- **Sin limit:** entra a mercado en la apertura de la vela siguiente y de la caja usa solo el stop y el objetivo.
- Si la caja está mal: «El stop de la caja no queda detrás de la entrada» o «El objetivo de la caja no queda delante de la entrada».
- **Seguir hasta que cierre** (de fábrica): el gráfico avanza hasta que tu trade cierra y 8 velas más; las señales de ese tramo quedan como «Pasó con el trade abierto».

## Leer el resultado

Al terminar una sesión, y abajo en **Todas tus sesiones**:

- **Las barras:** tus trades, esos mismos como la regla, los que dejaste pasar y la regla en todos.
- **La tabla** con trades, acierto, R medio y R total de cada grupo.
- **«Lo que agrega elegir»:** lo tomado contra lo dejado, los dos medidos como la regla.
- **«Tu criterio completo contra la regla»:** tus trades contra tomar todos.
- Una fila por sesión: decididos, tus trades y la regla.

- Cada diferencia sale con su margen: «El margen no incluye el cero.» o «Todavía no se distingue de cero.»
- **Por lugar en la sesión** (señales 1-5, 6-10, 11-20 y 21 en adelante) y la mediana de segundos por decisión: si te cansas al final, se ve ahí.
- Tras un trade ganado y tras uno perdido: cómo decides después.

> [cuidado] «Muestra pequeña: con menos de 30 trades tomados, esto solo describe. Para saber si tu criterio agrega hacen falta unas 150 decisiones.»

## Errores comunes

- **No ver la sesión:** falta correr la regla en la fase 1 de esa moneda.
- **«Entro con mi caja» apagado:** no hay caja dibujada, o la caja tiene el stop o el objetivo del lado equivocado.
- **Esperar el resultado de inmediato:** aparece cuando una señal posterior ya dejó atrás la salida del trade.

## Cómo funciona por dentro

- El servidor nunca entrega nada posterior al candidato a la vista.
- Una sesión es una moneda y un tramo seguido de la fase 1, de 8 a 60 señales (más largas se cortan en 60). Busca un tramo hasta 40 veces y, si puede, no pisa los tramos de sesiones anteriores en esa moneda.
- Todo se anota en `OrderFlowData/observer/review/sessions.jsonl`; solo se agregan líneas (`session`, `decision`, `end`).
- Los dibujos se pierden al cerrar la ventana, y una sesión nueva empieza sin dibujos.

[ficha]
- 1 como la regla, 2 con tu caja, 3 no entro.
- Tramo de 28 días; de 8 a 60 señales; solo fase 1.
- Pide la regla corrida antes en la fase 1.
- Unas 150 decisiones para decir algo.
