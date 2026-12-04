---
id: app1.cocina-formula
app: app1
pantalla: app1:manual/cocina
tipo: referencia
titulo: Bloques por fórmula y estrategias armadas con Sonnet
capitulo: 08 · La cocina
orden: 4
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenKit.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenCatalog.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen_formula.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/kitchen.py
---

Dos maneras de sumar reglas nuevas a la cocina sin tocar el código: **escribirlas a mano** en un bloque por fórmula, o **pedírselas a otra IA** (Sonnet en el plan gratuito de claude.ai, o cualquier chat) con el kit, y pegar lo que devuelve.

Las dos funcionan igual en App 1 y en la app 15, que usa la misma cocina.

## El bloque por fórmula

En **Buscar un bloque**, familia **Fórmula escrita a mano**:

- **«Fórmula: …»** (`fx`, se cumple mientras dice sí): un **estado**. Va bien en el contexto o como filtro de un paso. Entra con un ejemplo, `cierre > ema(cierre, 50)`.
- **«Fórmula pasa a sí: …»** (`fxe`, ocurre cuando pasa a decir sí): un **evento**, la vela en que la condición pasa de no a sí. Va bien como gatillo. En el contexto cuenta si ocurrió en las últimas velas que elijas.

En su capa, **Opciones** abre la caja de la fórmula. Se escribe y se pone con **Aplicar** (o Ctrl+Enter). Antes de entrar se revisa: si algo no vale, sale el motivo en rojo y la estrategia sigue con la fórmula anterior.

Ejemplos:

- `cierre > ema(cierre, 50) y volumen > 2 * media(ant(volumen, 1), 20)`: sobre la EMA 50, con el doble del volumen medio de las 20 velas anteriores.
- `(cierre - ant(cierre, 10)) * lado > 2 * atr`: avanzó más de 2 ATR en 10 velas a favor del trade, en largos y en cortos.
- `maximo(alto, 5) - minimo(bajo, 5) <= 1.5 * atr y hora >= 13 y hora <= 20`: cinco velas quietas, en la sesión de Nueva York (hora UTC).
- `cruza_arriba(cierre, ema(cierre, 20))`: el cierre cruza la EMA 20 hacia arriba.

Lo que se puede escribir:

- **Series:** `apertura`, `alto`, `bajo`, `cierre`, `volumen`, `atr` (14 velas), `hora` (UTC, 0 a 23), `dia` (0 lunes … 6 domingo), `lado` (1 en un largo, −1 en un corto) y `delta` (el delta real de la vela, solo en monedas con almacén de trades).
- **Funciones:** `ema`, `media` (o `sma`), `rsi`, `maximo`, `minimo`, `suma`, `mediana` (hasta 300 velas), `desv`, `ant` (el valor de hace N velas), `cruza_arriba`, `cruza_abajo`, `mayor`, `menor`, `abs` y `signo`.
- **Operadores:** `+ - * /`, `> < >= <= = !=`, `y`, `o`, `no` y paréntesis.

`lado` le da la vuelta a la fórmula en cada lado. Con **Lado** en sus opciones se invierte. El texto del bloque dice cuánto vale: «lado 1», «lado −1» o, con «Largos y cortos», nada (a favor) o «lado al revés».

> [nota] `ema(cierre, 50)` es la misma EMA 50 que usan los demás bloques. Mientras una serie no tiene dato (el arranque de una EMA larga, la primera vela de `ant`), la vela no cuenta, tampoco con `no` delante.

> [cuidado] Nada de una fórmula mira velas futuras: no hay forma de escribirlo (`ant` solo va hacia atrás). Aun así, una fórmula que pinta bien en la cocina no está validada. Lo que dice si gana es «Probar» en el backtesting global.

## Armar una estrategia con Sonnet

1. En la cocina, sección **Guardar**, pulsa **Copiar kit para Sonnet**. Copia el formato y la lista de todos los bloques, con sus campos y rangos (unos 12 mil tokens). **Bajar el kit (.md)** da el mismo kit como archivo, para adjuntarlo; también está en `docs/KIT_COCINA_SONNET.md`. Si el sistema no deja copiar solo, el texto queda a la vista, seleccionado, para copiarlo con Ctrl+C.
2. Abre un chat nuevo en claude.ai (sirve el plan gratuito con Sonnet), pega el kit y, en el mismo mensaje o en el siguiente, describe tu idea con tus palabras.
3. La IA responde con una explicación corta y la estrategia en un bloque JSON.
4. Copia su respuesta entera. En la cocina, **Pegar estrategia (JSON)**, pégala y pulsa **Abrir en la cocina**. Se toma solo el bloque JSON.
5. Queda como un borrador nuevo, sin guardar: míralo en el gráfico, ajústalo y guárdalo como versión si te sirve.

Para pedir más ideas en el mismo chat no hace falta pegar el kit otra vez. Para que la IA cambie una estrategia que ya tienes, usa **Copiar como JSON** y pégasela con lo que quieres cambiar.

Al pegar, la cocina avisa:

- «Se descartó un bloque (o se descartaron N bloques) que la cocina no conoce: …»: la IA inventó un bloque. Pídele que use solo los del kit.
- «No traía salida: queda la de fábrica (1.5 ATR, 2R, 10 USDT de riesgo).»
- «Ojo, una fórmula no vale y no se cumple nunca hasta corregirla en sus opciones: …»: el motivo sale al lado.
- «No encontré un JSON en lo pegado» o «El JSON no se puede leer»: la respuesta vino cortada o con un error. Pídele que la repita.

> [nota] Sin IA también sirve: el JSON se puede escribir o cambiar a mano en cualquier editor y pegarlo igual.

> [nota] Hay una guía en PDF con capturas, paso a paso: `docs/guias/GUIA_REGLAS_CON_SONNET.pdf`.

## Cómo funciona por dentro

- La fórmula se lee con el árbol de Python (`ast`) en `backend/kitchen_formula.py`, pero nunca se ejecuta: solo se recorren números, series, las funciones de la lista y los operadores. Cualquier otra cosa da error.
- Se calcula sobre las mismas velas que los demás bloques. Una fórmula con `delta` espera el order flow igual que los bloques de order flow.
- Una estrategia con fórmulas se prueba igual en el backtesting global y la suite la vigila en vivo, porque todos usan el mismo motor.
- El kit lo arma `kitchenKit.js` con el catálogo de la página, así no queda viejo. `node tests/kitchen_kit.mjs`, desde la carpeta `frontend`, lo vuelve a escribir en `docs/KIT_COCINA_SONNET.md`.

[ficha]
- Dos bloques nuevos: fórmula de estado (`fx`) y de evento (`fxe`).
- La fórmula se revisa antes de entrar; una que no vale no se cumple nunca.
- «Copiar kit para Sonnet», «Bajar el kit (.md)», «Pegar estrategia (JSON)» y «Copiar como JSON», en la sección Guardar.
- Lo pegado entra como borrador sin guardar.
- Nada de esto valida la estrategia: eso lo hace el backtesting global.
