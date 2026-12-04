---
id: app1.tut-barrido-busqueda
app: app1
pantalla: app1:global/explorar
tipo: tutorial
titulo: Un barrido o una búsqueda desde una estrategia de la cocina
capitulo: 12 · Tutoriales
orden: 4
duracion: 30 minutos (más lo que tarde la búsqueda)
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SweepTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SweepKitchen.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleSearchTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

Dos maneras de mejorar una estrategia de la cocina sin gastar las fases 2 y 3. El **barrido** suma cada bloque a la estrategia y dice cuáles mejoran sus señales (sin entrada ni salida). La **búsqueda** prueba variantes de verdad, con su salida, y deja pasar solo las que aguantan una puerta que nadie miró. Las dos trabajan solo en la fase 1.

> [nota] Antes: una estrategia guardada en la cocina en 5m, 15m, 1h o 4h, con gatillo y sin zonas fijas (ver [Armar una estrategia en la cocina](pagina:app1.tut-cocina-grafico)). Haz el barrido, la búsqueda o los dos.

## Paso 1 · Ve a Explorar

[marcas app1-global-mesa.png]
1. **Los cuatro lugares:** Armar, Informe, Explorar y Archivo.
7. **«Con gasto» / «Sin gasto».**

En el backtesting global pulsa **Explorar**. Deja **Con gasto**.

**Deberías ver:** cuatro vistas: Barrido, Búsqueda, Régimen y Revisión a mano.

**Si no lo ves:** abre el backtesting global desde el menú de inicio. Ver [La mesa y las tres fases](pagina:app1.global-mesa).

**Por qué importa:** con gasto, cada barrido y cada búsqueda suman a la cuenta de pruebas, y la suerte que piden las siguientes sube. Así un hallazgo dice cuánto se buscó para encontrarlo.

## Paso 2 · Barre bloques sobre tu estrategia

[marcas app1-barrido-cocina.png]
1. **Estrategia:** «una guardada», con su versión.
2. **«sumando a la estrategia».**
5. **Familias** de bloques.
6. **«Barrer sobre la estrategia (N pruebas)».**

En **Barrido**, elige el formato **con la cocina**, «una guardada» y tu estrategia. Deja «sumando a la estrategia», elige dos o tres familias que tengan sentido para tu idea y las monedas. Pulsa **Barrer sobre la estrategia**.

**Deberías ver:** «Se barre en su marco (…), en las monedas elegidas abajo (no solo en …).», el botón «Barriendo…» y al final una respuesta como «Ningún bloque mejora … más de lo que daría la suerte» o «N bloques mejoran …».

**Si no lo ves:** «Para sumar bloques, la estrategia necesita un gatillo: sin él, prueba cada bloque como gatillo»; «Esa versión tiene una zona fija (un dibujo o «Solo esta»): no se puede barrer en el histórico». Todos los avisos en [El barrido de señales](pagina:app1.explorar-barrido).

**Por qué importa:** pocas familias, elegidas antes de mirar. Cuantas más pruebas, más alto el umbral y más fácil que el azar llene la lista. El barrido no tiene comisiones: «Es una pista para seguir, no un resultado».

## Paso 3 · Lleva la pista a Armar y cuéntala

1. **El conteo** con el bloque nuevo.
4. **Probar:** en qué fases ya se probó cada versión.

Si un bloque pasa, ábrelo en su fila y pulsa **Abrir en «Armar»**. La estrategia llega a la mesa con ese bloque, como cambio sin guardar.

**Deberías ver:** la mesa con ● de cambios y el conteo de la fase 1 con el bloque sumado.

**Si no lo ves:** si el conteo da menos de 30 señales, el bloque recorta demasiado: no alcanza para 30 trades.

**Por qué importa:** la pista se convierte en una versión con salida y comisiones solo al probarla. Pruébala en la fase 1 y, si convence, en la 2, siguiendo [Probar una estrategia en las tres fases](pagina:app1.tut-tres-fases).

## Paso 4 · O busca variantes desde la estrategia

[marcas app1-busqueda.png]
1. **Explorar › Búsqueda.**
3. **Una estrategia de la cocina.**
4. **La estrategia y su versión.**
5. **«¿Qué puede cambiar?»**

En **Búsqueda**, elige **Una estrategia de la cocina** y tu estrategia. Deja marcadas las partes que vienen de fábrica y **«Pedir más R por trade que la estrategia»**. Con «Sumar y cambiar bloques», elige pocos grupos y **Sumar hasta** 2 bloques.

**Deberías ver:** una tarjeta por parte de la estrategia y el desplegable con cada cosa que puede variar, la de la estrategia en negrita.

**Si no lo ves:** «No hay estrategias guardadas en 5m, 15m, 1h o 4h: se arman en la pestaña «Armar».» Ver [La búsqueda genética](pagina:app1.explorar-busqueda).

**Por qué importa:** con «Pedir más R…», a la puerta solo llega lo que le gana a tu estrategia, no solo al azar. Sin marcarla, un stop más corto le gana al azar con un R casi en cero.

## Paso 5 · Deja el embudo y empieza

[marcas app1-busqueda-embudo.png]
1. **Tramo 1, Tramo 2 y Puerta.**
2. **«Embudo: tres tramos y una puerta con cupo».**
6. **«Empezar la búsqueda».**

Deja el embudo marcado con sus valores (corte 01/01/2022, puerta desde 01/01/2023, cupo 10). Pulsa **Empezar la búsqueda**.

**Deberías ver:** el avance por generación. Cada generación queda guardada: con **Detener** se para al terminar la regla en curso y después se retoma.

**Si no lo ves:** si se queda «Empezando…», revisa que el backend de App 1 esté abierto. Ver [Algo nuevo no aparece o la página se queda «Cargando…»](diagnostico:app1.backend-viejo).

**Por qué importa:** la búsqueda califica en los tramos 1 y 2; la puerta nadie la mira hasta el final. «Si la estrategia se armó mirando la fase 1 entera, la puerta no llega limpia»: dilo para ti al leer el resultado.

## Paso 6 · Lee el veredicto y guarda una candidata

1. **El veredicto de cada finalista.**
3. **«Guardar como estrategia nueva».**
4. **«Como versión de la base».**
5. **«Cómo se juzgó».**

Busca las que digan **«Candidata a la fase 2»**. Guarda una o dos como versión de tu estrategia o como estrategia nueva. Descarta las «frágil» y las de «Pocos trades en la puerta».

**Deberías ver:** «Guardada como versión N de «…»: en «Armar», ábrela y elige la versión N.» o «Guardada como estrategia nueva: «…»…».

**Si no lo ves:** «Es la estrategia tal como está (versión N): no hace falta guardarla.»: la búsqueda no encontró nada mejor que tu base.

**Por qué importa:** una candidata sale de la fase 1. Lleva **dos o tres**, sin ajustarlas después: cada regla que pasa por la fase 2 la gasta un poco.

## Paso 7 · Comprueba en la fase 2

[marcas app1-global-fase-oculta.png]
1. **La fase elegida:** Fase 2.
3. **La barra.**

Abre la candidata guardada en **Armar**, elige **Fase 2** y córrela una vez. Si pasa, la misma versión en la fase 3.

**Deberías ver:** la confirmación de la fase 2 con tus variantes. Si la versión no corrió en la fase 1, lo dice: «Esta regla exacta no se corrió en la fase 1.»

**Si no lo ves:** si la fase no deja correr, ver [El backtesting global no deja correr una fase](diagnostico:app1.fase-bloqueada).

**Por qué importa:** ni el barrido ni la búsqueda validan. Lo que diga la fase 2 es la primera respuesta limpia; nada de lo encontrado está validado contra el azar hasta entonces.

[ficha]
- Barrido con la cocina: pocas familias, sin comisiones, solo pistas.
- Búsqueda desde la cocina: embudo y «Pedir más R» marcados.
- Guarda dos o tres «Candidata a la fase 2», sin ajustarlas.
- Solo la fase 2 y la 3 comprueban.
