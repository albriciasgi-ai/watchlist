---
id: app1.global-armar
app: app1
pantalla: app1:global/armar
tipo: referencia
titulo: Armar una estrategia (con la cocina o Avanzado)
capitulo: 09 · Backtesting global
orden: 2
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ruleTester.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen_tester.py
---

**Armar** es donde se pone la estrategia en la mesa. Tiene dos vistas: **Con la cocina** (la de siempre: bloques en tres capas) y **Avanzado (formulario)** (las reglas del probador de antes, con todos sus ajustes).

1. **Con la cocina:** la vista que abre.
2. **Avanzado (formulario):** las reglas por elementos.
3. **Marco** de la estrategia: 1m, 5m, 15m, 1h o 4h. Se cuenta y se corre en ese marco.
4. **La frase** de la estrategia. En blanco dice «Todavía está en blanco. Haz clic en una vela de la fase 1 del gráfico y elige lo que quieras usar.»
5. **Busco:** «Solo cortos», «Solo largos» o «Largos y cortos».
6. **El gráfico:** un clic en una vela de la fase 1 muestra lo que ocurrió en ella, para sumarlo.
7. **La barra de corrida:** guarda (si hace falta) y corre.

## Armar con la cocina

1. Elige el **marco** (3). Una estrategia guardada se abre en su marco; si se guardó en otro, la mesa avisa «guardada en 4h: se cuenta y se corre en 1h».
2. Haz clic en una vela de la fase 1 del gráfico (6). Las velas anteriores a la fase no sirven: «Esa vela queda antes de la fase 1: elige una de la fase.»
3. Suma bloques a las tres capas: **1 · Contexto**, **2 · Zona** y **3 · Gatillo**. También con **Buscar un bloque**. Lo de cada bloque está en [Armar en la cocina](pagina:app1.cocina-armar).
4. Elige la salida (stop y objetivo).
5. Lee el **conteo** que aparece debajo: cuántas señales da en la fase 1.
6. Pulsa la barra: «Guardar como estrategia nueva y correrla en la fase 1».

1. **El conteo:** «En la fase 1 de BTCUSDT en 15m (…) la estrategia da N señales», con cuántas de largo y de corto.
2. **El embudo:** contexto en N velas → contexto y zona → cada paso encadenado → señales.
3. **El costo:** dónde queda el stop en la mediana, cuánto cuesta la comisión en R y qué acierto hace falta para no perder.
4. **Probar:** «Se corre con la barra de abajo…» y en qué fases ya se probó cada versión.

### Lo que dice el conteo

- Contar **no gasta nada**: «Contar no gasta nada: no queda en el registro. «Probar» sí: cada versión probada es una variante más. Aquí nunca se ven el R ni el acierto: eso lo dice «Probar».»
- Con menos de 30 señales: «Muy pocas: con menos de 30 señales no alcanza para 30 trades, y el probador no la da por buena aunque gane.» Un bloque que ocurre menos de 30 veces dice «muy raro: no alcanza para 30 trades».
- Si el stop queda tan cerca que la comisión pasa de 0.3 R, cuenta cuántas señales «el probador no las opera».
- Con **Sin gasto** encendido agrega una línea en negrita: «Sin gasto, en la fase 1 de BTCUSDT: N trades · acierto … · … R por trade…». No dice si le gana al azar.
- Bajo **Probar**: «Probada: v1 en la fase 1 (…) · v2 en las fases 1 y 2 (…)», o «Ninguna versión de esta estrategia se probó todavía.»

### Qué no se puede usar aquí

- **Zonas fijas** (un dibujo, un nivel de un VP fijo o de un indicador elegido con un clic, una franja «Solo esta»): «se eligieron viendo lo que pasó, y solo valen en la simulación manual». Usa «todas las de su tipo».
- **Sin gatillo** no corre: «Para probarla hace falta un gatillo: al menos un bloque en la capa 3.»
- **El gráfico en 1 minuto:** «El backtesting global no tiene 1 minuto: elige 5M o más en el gráfico.»
- **Order flow sin almacén:** «BTCUSDT no tiene almacén de trades, o este marco no lo usa: los bloques de order flow de la estrategia no cuentan aquí.» Ver [El almacén de trades](pagina:app1.datos-orderflow).

## La barra en Armar

| La mesa | La barra dice |
|---|---|
| En blanco | «Arma la estrategia para correrla» (gris) |
| Nueva o con cambios | «Guardar como estrategia nueva y correrla en la fase N» o «Guardar como versión nueva y correrla en la fase N» |
| Una versión guardada, sin cambios | «Correr «nombre · vN» en la fase N» |
| Ya corrida en esa fase | «Ver la fase N (ya corrida)» |
| En otro lugar, con cambios | «Vuelve a «Armar» para guardar sus cambios» |

Al guardar antes de correr sale «Se prueba la versión N, recién guardada.» Cambiar el nombre de una estrategia abierta la guarda **como estrategia nueva**.

> [cuidado] Cada versión guardada y probada en la fase 1 es **una variante más**. Muchas variantes hacen que la mejor parezca buena por azar.

## Avanzado (formulario)

[marcas app1-global-avanzado.png]
1. **Nombre, Guardar y Regla nueva.** «Cargar una regla guardada…» aparece cuando hay alguna.
2. **Marco de la regla:** 5m, 15m, 30m, 45m, 1h, 4h o 1D.
3. **Elementos que disparan** (hasta 6), con «Todos», «Al menos» o «En secuencia: contexto y después gatillo».
4. **Vas a correr:** la regla entera en palabras; cada pieza lleva a su control y su × la quita.
5. **La barra** y el selector de monedas.

Las secciones, de arriba abajo: **Elementos**, **Filtros** (tendencia, flujo, Williams y SMC, lector VPA, forma de la señal, horario y medidas), **Entrada**, **Stop**, **Salida** y **Detección de los elementos**.

- **Entrada:** a mercado en la apertura de la vela siguiente, limit en la zona del elemento, dos órdenes stop (entra la primera) o una orden stop a favor.
- **Stop:** el swing anterior a la señal, el extremo de la vela del elemento, el borde lejano de la zona o una distancia en ATR; con su margen y su máximo en ATR («Una señal con el stop más lejos no se opera»).
- **Salida:** objetivo en R u otros niveles, trailing, y el **tope de la comisión** («Una señal cuyo riesgo es tan chico que la comisión de ida y vuelta vale más que esto no se opera»).

1. Elige el marco y al menos un elemento.
2. Agrega filtros y la salida.
3. Revisa **Vas a correr**.
4. Pulsa la barra: «Correr la regla «nombre» en la fase N».

**Regla nueva** pregunta: «¿Empezar una regla nueva? El formulario vuelve a lo de fábrica, sin elementos ni filtros, con el mismo marco. Lo que no hayas guardado se pierde.» La de fábrica es «VA abandonada», en 15m.

> [nota] En 1 día, o en una moneda sin almacén de trades, la regla corre sobre velas y solo valen los elementos hechos con velas: los demás salen tenues.

## Errores comunes

- **«La estrategia tiene una zona fija, que solo vale en la simulación…»:** cámbiala por todas las de su tipo o quítala.
- **«Esta estrategia no se puede probar aquí: …»:** el servidor dice qué falta (almacén de trades, perfil de la sesión anterior, interés abierto).
- **Cambiar el formulario después de correr:** el informe avisa «El formulario ya no es la regla de esta corrida.» y lista lo que cambió.
- **Esperar que las reglas de Avanzado estén en otro navegador:** se guardan en este navegador, no en el servidor.

## Cómo funciona por dentro

- Las estrategias de la cocina viven en `strategies.json` de la carpeta de estrategias (`OrderFlowData\strategies`), con sus versiones. «Probar» guarda una versión con los ajustes de los indicadores del gráfico de ese momento.
- El conteo de Armar corre la fase 1 entera con los ajustes del gráfico; no queda en el registro.
- Las reglas de Avanzado se guardan en el navegador (`tester_rules_v1`).
- `kitchen_tester.unsupported` dice por qué una estrategia no se puede probar en una moneda; nunca se prueba en silencio otra cosa.

[ficha]
- Con la cocina: clic en una vela de la fase 1, bloques en tres capas, la barra guarda y corre.
- Contar no gasta; «Probar» sí: cada versión es una variante.
- Sin zonas fijas, sin 1 minuto, y con un gatillo.
- Avanzado: hasta 6 elementos, filtros, entrada, stop y salida; se guarda en el navegador.
