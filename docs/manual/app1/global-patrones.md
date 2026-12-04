---
id: app1.global-patrones
app: app1
pantalla: app1:global/informe
tipo: referencia
titulo: Patrones y Todas las monedas
capitulo: 09 · Backtesting global
orden: 4
actualizado: 2026-12-04
captura: app1-global-patrones.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/PatternsView.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/mesa.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

**Patrones** parte los trades de una corrida para ver cuándo gana y cuándo pierde. **Todas las monedas** junta la misma estrategia corrida en varias monedas.

[marcas]
1. **Patrones:** la vista.
2. **Por año:** el R por trade de cada año, con sus trades a la derecha.
3. **Por lado:** largos y cortos.
4. **Por hora de entrada (UTC).**

## Leer Patrones

Tres preguntas, de arriba abajo:

1. **¿Cuándo gana y cuándo pierde?** Una tarjeta por corte: por año, por lado, por hora de entrada (UTC), por forma del perfil de la sesión anterior, por forma del perfil y lado, por apertura frente al valor anterior y por combinación de elementos. Cada barra sale del cero: verde gana, roja pierde. Debajo, una frase: lo que más resta con muestra, o «Gana en todos los que tienen muestra».
2. **¿Qué había alrededor de la señal?** Elementos de order flow que no están en la estrategia y aparecieron cerca: el R por trade con ellos y sin ellos.
3. **¿Qué separa a los ganadores de los perdedores?** Las medidas del Observador al entrar. La barra dice en cuántos pares ganador-perdedor el ganador tiene el valor mayor: 50 % es no distinguirlos. La franja gris es lo que da el azar al mirar todas las medidas.

Al final, plegadas, **«Las tablas completas»**, con el aporte de cada elemento de la regla.

> [cuidado] Lo que tiene menos de 30 trades sale tenue: «puede ser suerte». Y un corte que se ve bien en la fase 1 es una pista para un filtro: «hay que comprobarlo en la fase 2».

### Antes de agregar un filtro por lo que viste, revisa

- Que el corte tenga 30 trades o más.
- Que lo viste en la **fase 1**. Si lo viste en la 2 o la 3, al cambiar la estrategia esa fase queda gastada.
- Que la versión con el filtro se pruebe otra vez en la fase 1 y después en la 2: cada filtro es otra variante.

## Correr en varias monedas

[marcas app1-global-todas.png]
1. **Todas las monedas:** la vista.
2. **El selector de monedas:** las de siempre, las nuevas, todas o las acciones.
3. **«Correr en estas monedas».**

1. Pon la estrategia en la mesa y elige la fase.
2. Elige el grupo en el selector (2).
3. Pulsa **Correr en estas monedas** (3). En las fases 2 y 3 confirma la lista.
4. Al terminar abre **Informe › Todas las monedas**.

Mientras corre, la barra dice «Todas las monedas: N de M». Si ya había una corrida de todas en marcha: «Ya hay una corrida de todas las monedas en curso: se sigue esa.»

## Leer Todas las monedas

- **Las cifras juntas:** trades, acierto, R medio, R total, profit factor y **monedas con R medio positivo**.
- **La curva:** «Curva de todos los trades en orden de salida, con 1 R por trade. Las monedas operan a la vez: no es la curva de una sola cuenta».
- **Contra el azar:** como en una moneda; «El azar de cada moneda pesa según los trades que la regla hizo en ella.»
- **Lo que no se cuenta:** deslizamiento de 0.02 % y 0.05 % por lado y el funding, si se encienden en la salida.
- **Por moneda:** una fila por moneda con su ventaja contra el azar, el tramo y el trimestre. Un clic en la moneda abre su corrida con sus trades en el gráfico.
- **No entraron:** las que se saltaron y por qué (sin datos de la fase, sin velas de ese marco, sin almacén…).
- **Constancia por trimestre:** cuántos trimestres quedan sobre el azar y qué parte de la ventaja ponen los 4 mejores. Si es el 80 % o más: «Depende de pocos trimestres: en un periodo sin ellos puede no ganar.» Solo cuentan trimestres con 20 trades o más.

> [nota] Las monedas **nuevas** no se usaron para elegir reglas: cualquier fase en ellas cuenta como comprobación.

## Errores comunes

- **Patrones dice «Sin trades en esta fase.»:** la corrida no dejó trades, o no hay corrida de la mesa en esa fase.
- **«Faltan trades con medidas (al menos 5 ganadores y 5 perdedores).»:** con pocos trades no se compara.
- **Respuesta, Trades y Patrones vacíos después de correr en todas:** muestran una moneda a la vez. «En "Todas", en la tabla "Por moneda", pulsa una moneda para abrir su corrida con sus trades en el gráfico.»
- **Una moneda que no entra:** lee el motivo en «No entraron». «Sin velas de ese marco» pide bajarlas con `candles_update.py`.

## Cómo funciona por dentro

- Los cortes salen de la corrida (`breakdowns` en `rule_tester.py`); nada se recalcula al abrir Patrones.
- Las corridas en varias monedas son deterministas: una moneda que ya corrió esa versión en esa fase usa lo guardado, salvo que sus datos cambiaran.
- «las de siempre» son las monedas con velas de App 1; «las nuevas», las de la carpeta de velas extra; «todas» no incluye las acciones.

[ficha]
- Patrones: cuándo gana, qué había alrededor y qué separa ganadores de perdedores.
- Menos de 30 trades: tenue, puede ser suerte.
- Lo visto en Patrones se comprueba en la fase 2.
- Todas las monedas: por moneda, constancia por trimestre y lo que no entró.
