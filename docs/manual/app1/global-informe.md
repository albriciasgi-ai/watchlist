---
id: app1.global-informe
app: app1
pantalla: app1:global/informe
tipo: referencia
titulo: El informe de una corrida (Respuesta y Trades)
capitulo: 09 · Backtesting global
orden: 3
actualizado: 2026-12-04
captura: app1-global-informe.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/MesaParts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/mesa.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleMonteCarlo.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

**Informe** muestra lo que dio la corrida de la mesa en la fase elegida. Tiene cuatro vistas: **Respuesta**, **Trades**, **Patrones** y **Todas las monedas**. Aquí las dos primeras; las otras en [Patrones y Todas las monedas](pagina:app1.global-patrones).

[marcas]
1. **Respuesta:** la vista que abre al terminar una corrida.
2. **¿Gana algo?** El R por trade de la estrategia contra el de entrar al azar.
3. **¿Es más que suerte?** El margen de la ventaja sobre el azar, con el cero marcado.
4. **¿Se aguanta?** La curva de R acumulado, con su mayor caída en rojo.
5. **El gráfico** con los trades de la corrida.

## Leer la respuesta

Arriba va una frase con su color. Sale de estas reglas, en este orden:

| Frase | Cuándo |
|---|---|
| «No dejó trades cerrados» | ningún trade |
| «Muy pocos trades (N) para decir algo» | menos de 30 trades |
| «No gana» | R por trade de 0 o menos |
| «Gana y le gana al azar» (fase 1) o «Gana y pasa la comprobación» (fases 2 y 3) | gana y su margen sobre el azar no toca el cero |
| «Gana, pero todavía puede ser suerte» | gana, pero el margen toca el cero |

Debajo, en una línea: los trades, el R por trade y cuánto le saca al azar, con su margen: «no toca el cero» o «toca el cero».

1. **¿Gana algo?** «Sí» o «No», con el acierto y el profit factor.
2. **¿Es más que suerte?** «Sí», «Casi» o «No». La barra es el margen; el punto, la ventaja. Si la barra cruza el 0, «así también lo daría la suerte».
3. **¿Se aguanta?** La mayor caída en R y la racha más larga de pérdidas seguidas.

> [cuidado] En la fase 1 un «Gana y le gana al azar» es una idea, no una prueba: con muchas variantes, alguna sale bien por azar. La prueba es la fase 2 y la 3.

En las fases 2 y 3 hay un aviso fijo: «Esta fase es de comprobación. Si cambias la regla por lo que veas aquí, la fase queda gastada para la regla nueva.», con las variantes probadas en la fase 1.

## El análisis completo

Plegado bajo la respuesta: **«Análisis completo: señales, cifras, la curva como cuenta, Monte Carlo, contra el azar y hasta dónde llegó»**.

- **Señales:** el embudo de la regla y cuántas señales dio en cuántas velas. «Las abiertas al final de la fase no cuentan: su salida cae en la fase siguiente.»
- **Por trade / Como cuenta:** por trade, cada uno vale 1 R. Como cuenta, una sola cuenta arriesga un % de su capital en cada trade (1 % de fábrica, de 0.05 a 10).
- **Las cifras:** trades cerrados, acierto (con su margen), R medio neto, R total, profit factor, mayor caída, rachas, mediana a favor y en contra, velas por trade.
- **Monte Carlo de los trades:** entre qué valores pudo quedar la curva por el orden y la suerte. «No mira datos nuevos ni gasta ninguna fase.»
- **Contra el azar:** la tabla de la regla contra las entradas al azar, y además:
  - **Seguir el tramo al azar:** entradas al azar siempre a favor del tramo del Volumen de Respuesta. Dice cuánto pone la señal y cuánto el mercado.
  - **El azar de su trimestre y lado:** cada trade contra el azar de su mismo trimestre y lado.
  - Estos dos «son información, no una pared»: la regla pasa con el azar de toda la fase.
- **Hasta dónde llegó antes del stop inicial:** qué parte llegó a 1, 2, 3 y 5 R, mirando 300 velas. No depende del objetivo.
- **¿Aporta el perfil?**, **¿Aportan las liquidaciones?** y parecidos: la misma regla con su pieza desplazada o quitada. Si «No se distingue», esa pieza no suma.
- **Descargar CSV**, y en la fase 1 **Sensibilidad** (los valores vecinos: «Una regla que solo gana con un valor exacto es frágil.») y **Frecuencia de la señal** (cuántas veces pasa algo tras la señal, sin entrada ni salida).

Con una estrategia de la cocina, arriba hay **«Abrir en «Armar»»** y un enlace por bloque, que la abre con ese bloque resaltado.

## Revisar los trades

[marcas app1-global-trades.png]
1. **Trades N:** la vista, con cuántos trades hay.
2. **El trade elegido:** lado, R, salida, horas de la señal, la entrada y la salida, el stop en ATR y los elementos presentes y en contra.
3. **«Ver en el gráfico lo que usó la regla»:** dibuja sus líneas, sus elementos y una fila por filtro bajo las velas.
4. **El gráfico** centrado en el trade.

1. Abre **Informe › Trades**.
2. Haz clic en un trade de la tabla. «Las flechas del teclado pasan al siguiente.»
3. Lee el cuadro: «Al cerrar la vela de la señal se cumplía todo» (o «no se cumplía todo»), con ✓ y ✗ por condición.
4. Abre **«Señales en la ventana»** para ver las que no entraron y por qué.
5. Abre **«Medidas al decidir»** para las medidas del Observador en ese momento.

La tabla se ordena con un clic en cada columna (#, Entrada, Lado, R, A favor, En contra, Alcance, Velas, Salida, Elem.) y muestra 300 filas; **«Mostrar N más»** trae las siguientes.

> [nota] Si al repetir la regla hoy esa señal no da el mismo trade, sale: «Ojo: al repetir hoy la regla, esta señal no da el mismo trade (la corrida es del motor N; hoy, el M). Lo dibujado es lo de hoy.»

## Errores comunes

- **El informe dice «Lo que está en la mesa tiene cambios sin guardar…»:** vuelve a Armar; la barra lo guarda y lo corre.
- **«Fase N de «…»: sin correr»:** esa versión no corrió en esa fase. Abajo aparecen las otras versiones que sí, con **«Ponerla en la mesa»**.
- **Mirar solo el R total:** con muchos trades sube aunque cada uno gane poco. Lo que decide es el R por trade contra el azar.
- **«Muestra pequeña (N trades): con menos de 30 nada se distingue del azar.»:** junta más con otras monedas o un marco menor.

## Cómo funciona por dentro

- La ventaja es el R medio de la regla menos el del azar; el margen, ±1.96 errores, con los trades agrupados por la semana y por el mes de su salida (el más ancho).
- El azar usa el mismo stop (si depende del elemento, su distancia mediana en ATR), la misma salida y la misma proporción de largos y cortos. Con filtros de régimen, horario o mercado, el azar entra solo en las velas que la regla podía usar.
- La mayor caída se mide en R acumulado, trade a trade.

[ficha]
- Respuesta: tres preguntas (¿gana?, ¿es más que suerte?, ¿se aguanta?).
- Pasa: R positivo, 30 trades o más, margen sobre el azar sin tocar el cero.
- Trades: clic en uno para verlo y saber si se cumplía todo.
- Monte Carlo y «Como cuenta» no gastan fases.
