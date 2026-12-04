---
id: app1.tut-cocina-grafico
app: app1
pantalla: app1:manual/cocina
tipo: tutorial
titulo: Armar una estrategia en la cocina a partir de lo que ves en el gráfico
capitulo: 12 · Tutoriales
orden: 2
duracion: 20 minutos
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenDoc.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenCatalog.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen.py
---

De una vela donde habrías entrado a una estrategia guardada, con su gatillo, su salida y cuántas señales da. Al terminar tendrás la versión 1 lista para probarla en el backtesting global.

> [nota] Antes: una simulación manual iniciada (ver [Tu primera simulación manual](pagina:app1.tut-primera-simulacion)) y el panel derecho a la vista (tecla T). La cocina solo cuenta velas ya cerradas en la hora simulada.

## Paso 1 · Abre la cocina y elige el lado

[marcas app1-cocina.png]
1. **«Cocina de estrategias»** y su «¿Cómo funciona?».

También:

- **Busco:** «Solo cortos», «Solo largos» o «Largos y cortos».
- **La frase:** la estrategia en palabras.

En el panel derecho abre la pestaña **🍳 Cocina**. Si hay algo de antes, **Vaciar la cocina**. Elige en **Busco** el lado de la idea: una cocina en blanco empieza en **Solo cortos**.

**Deberías ver:** «Haz clic en una vela del gráfico para ver lo que se cumple en ella y sumarlo.»

**Si no lo ves:** si la pestaña no está, muestra el panel con T. Ver [La cocina](pagina:app1.cocina).

**Por qué importa:** cada estrategia tiene un lado. Empieza con uno solo: si la idea sirve para los dos, **Espejar los bloques** la da vuelta después.

## Paso 2 · Haz clic en la vela donde habrías entrado

[marcas app1-tut-cocina-vela.png]
1. **«¿Qué hay en la vela del …?»:** la ventana que flota.
2. **El veredicto:** si la estrategia entra ahí, con ✓ o ✗ por capa.
3. **Las pestañas:** Zonas, Eventos, Estados y Líneas, cada una con cuántas hay.
4. **Una cosa de la vela** con sus dos botones.

Haz clic en la vela de tu entrada. En **Eventos** busca lo que pasó en esa vela (un cruce, una vela de rechazo, un desequilibrio…) y pulsa su botón **Paso 1**. En **Estados**, lo que venía pasando, con **Contexto**. En **Zonas**, si el precio estaba en una, pulsa **Todas**.

**Deberías ver:** «✓ «…» quedó en firme en …» y la frase de arriba reescrita con lo que sumaste.

**Si no lo ves:** si dice «Esa vela todavía se está formando: se muestra la última cerrada.», elige una vela anterior. Si un bloque dice «Enciende «…» en Indicadores», ver [La cocina dice «enciende …»](diagnostico:app1.cocina-enciende).

**Por qué importa:** usa **Todas** y no **Solo esta**: «Solo esta», un rectángulo o una línea que dibujaste se eligieron viendo lo que pasó, y solo valen en la simulación manual. El backtesting global no los prueba.

## Paso 3 · Completa con «Buscar un bloque»

1. **Buscar un bloque** con **Abrir**.
2. **El buscador.**
4. **Un bloque** con sus botones **Contexto** y **Paso N**.

Si lo que buscas no estaba en esa vela, ábrelo aquí y escribe su nombre (por ejemplo «EMA» o «volumen»). Súmalo al paso o al contexto. Con **Opciones** en su capa cambias velas, umbrales y lado.

**Deberías ver:** junto a cada bloque, cuántas veces se cumple en las últimas 1,000 velas cerradas.

**Si no lo ves:** «… no tiene almacén de trades, o este marco no lo usa»: los bloques de order flow no cuentan en esa moneda. Ver [Descargar una moneda y armar su almacén](pagina:app1.tut-orderflow-moneda).

**Por qué importa:** pocos bloques, cada uno con su razón. Cada bloque que agregas porque «queda mejor» en lo que ya viste es una forma de engañarte.

## Paso 4 · Lee cuántas señales da

1. **El total:** «La estrategia da N señales en las últimas 1,000 velas de …».
2. **La capa 3 · Gatillo,** con lo que cuenta cada paso.

Baja hasta el total. Mira también las filas bajo las velas (Contexto, Zona, Paso N y Señal) y los triángulos de cada señal.

**Deberías ver:** un número de señales y triángulos sobre las velas donde entra.

**Si no lo ves:** «Todavía no hay gatillo: el contexto y la zona solos no dan señales.»: suma un bloque al Paso 1. Con cero señales: «Mira en qué paso se corta: es el que tiene pocas o ninguna vez «encadenado».»

**Por qué importa:** que pinte muchas señales no dice si gana. Pero con muy pocas no habrá 30 trades en el backtesting global, y sin 30 trades no se da por buena.

## Paso 5 · Pon la salida

[marcas app1-cocina-salida.png]

También:

- **Capa 4 · Salida.**
- **Stop.**
- **Objetivo a** N «R (veces el riesgo)».
- **Tamaño.**

Deja el stop a **1.5 ATR** y el objetivo en **2R** (los de fábrica) salvo que tengas una razón. Si eliges el stop detrás de la vela, de la zona o del swing, lee el aviso cuando no se pueda usar.

**Deberías ver:** la frase con la salida y el tamaño (de fábrica, por riesgo, 10 USDT).

**Si no lo ves:** ver [Una estrategia de la cocina en la simulación](pagina:app1.cocina-armar), con todos los ajustes y sus rangos.

**Por qué importa:** la salida no cambia dónde se cumple la estrategia, pero sí cuánto gana o pierde. Elegirla antes de probar, y no después, es parte de no engañarse.

## Paso 6 · Guárdala

[marcas app1-cocina-guardar.png]

También:

- **El nombre** y **Guardar versión**.
- **Probar en el backtesting global ↗:** el siguiente tutorial.
- **Estrategias guardadas.**

Escribe un nombre corto (hasta 60 letras) y pulsa **Guardar versión**.

**Deberías ver:** «Guardada como estrategia nueva: «…», versión 1.» y la estrategia en **Estrategias guardadas**, con moneda, marco y versiones.

**Si no lo ves:** «La versión N quedó solo en este navegador: el disco no respondió (…).»: se sube sola al volver a abrir la cocina. Si después no aparece en el backtesting global, ver [Una estrategia guardada no aparece en «Armar»](diagnostico:app1.estrategia-no-aparece).

**Por qué importa:** cada guardado con cambios es una versión nueva; cambiar el nombre crea otra estrategia. Lo que valida no es la cocina sino el backtesting global: sigue con [Probar una estrategia en las tres fases](pagina:app1.tut-tres-fases).

[ficha]
- Clic en la vela de tu entrada: Eventos al Paso 1, Estados al Contexto.
- Zonas: «Todas», nunca «Solo esta» si la vas a probar.
- Sin gatillo no hay señales.
- Elige la salida antes de probar.
- Guardar versión; la cocina no valida.
