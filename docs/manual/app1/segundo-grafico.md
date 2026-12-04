---
id: app1.segundo-grafico
app: app1
pantalla: app1:manual/ventanas
tipo: referencia
titulo: El 2.º gráfico y las ventanas aparte
capitulo: 02 · Simulación manual
orden: 3
actualizado: 2026-12-04
captura: app1-ventanas.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SecondaryChartApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/PopupWindow.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/replayChannel.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
---

Para no saturar el gráfico principal: otro marco en otra pestaña que sigue la misma reproducción, y el panel de trading o el Observador en su propia ventana, por ejemplo en la otra pantalla.

[marcas]
1. **2.º gráfico:** abre otra pestaña que sigue esta reproducción, con su propio marco e indicadores.
2. **⧉ Ventana aparte del panel de trading.**
3. **⛶ Maximizar el panel** (Shift+T): el panel ocupa todo el ancho.
4. **✕ Ocultar el panel** (T o Esc). El botón flotante 📊 lo vuelve a mostrar.
5. **Observador:** su pestaña tiene «Ventana aparte».

## Abrir el 2.º gráfico

1. Inicia la simulación y pulsa **2.º gráfico** en el encabezado. Se abre una pestaña nueva.
2. Arriba dice el símbolo, «2.º gráfico» y la hora simulada. A la derecha: **«Sigue la reproducción de la pestaña principal»**.
3. Elige su marco: **1M, 5M, 15M, 1H o 4H**.
4. Pulsa **«Indicadores N»** y marca los que quieras. Abre con solo Volume Delta encendido.
5. El ⚙️ de un indicador cambia sus ajustes **solo en este gráfico**. Mientras no los cambies, usa los de la pestaña principal.
6. Reproduce desde la pestaña principal: el 2.º gráfico avanza solo. No tiene reloj propio ni órdenes.

> [nota] Si el navegador bloquea la pestaña, sale «El navegador bloqueó la pestaña. Permite las ventanas emergentes para esta página y vuelve a intentarlo.». Permítelas para `localhost:9001` y pulsa otra vez.

## Lo que hace y lo que no

- **Ve tus trades:** las líneas y cajas de tus órdenes llegan de la principal.
- **Elegir niveles para el análisis sí funciona:** un clic en un nivel del 2.º gráfico lo suma a la lista de la orden de la principal. Ver [Niveles con papel](pagina:app1.niveles).
- **Las velas se ven formar** también a alta velocidad: avanza minuto a minuto hasta la última hora que informó la principal.
- **No tiene panel de trading ni barra de dibujo:** las órdenes y los dibujos se hacen en la pestaña principal.
- **Una estrategia de la cocina:** abierto desde la pestaña Cocina, dice «Estrategia «…» vN», enciende los indicadores que usa, muestra sus filas bajo las velas y solo los trades de su cuenta. «Soltar» vuelve a lo normal y deja los indicadores como están.

## Panel de trading y Observador en ventana aparte

1. **Panel:** muestra el panel (T o 📊) y pulsa **⧉** en su barra de título. Se abre una ventana «Panel de trading · BTCUSDT».
2. **Observador:** en su pestaña, pulsa **«Ventana aparte»**. Se abre «Observador · BTCUSDT».
3. Mueve la ventana a donde quieras. Funciona igual que dentro de la app.
4. En el lugar de antes queda «El panel de trading está abierto en una ventana aparte.» (o «El Observador está abierto…») con **«Ir a la ventana»** y **«Traerlo aquí»**.
5. Al cerrar la ventana, el panel vuelve solo a su lugar.

> [nota] Si no se abre, sale «El navegador bloqueó la ventana. Permite las ventanas emergentes para esta página y vuelve a intentarlo.». Ver [La ventana aparte no se abre](diagnostico:app1.observador-ventana).

## Errores comunes

- **«Sin conexión con la pestaña principal»:** la principal se cerró, se recargó o todavía no inició la simulación. Vuelve a la principal e iníciala.
- **El 2.º gráfico no avanza o va a saltos:** ver [El 2.º gráfico no avanza](diagnostico:app1.segundo-grafico).
- **Cambiar el estilo en la principal:** el 2.º gráfico lo toma al abrirse. Recarga su pestaña para ver el nuevo.
- **Cambiar un ajuste en el 2.º gráfico y esperar verlo en la principal:** quedan aparte, a propósito.

## Cómo funciona por dentro

- El 2.º gráfico es la misma página con `?grafico=2` (`SecondaryChartApp.jsx`). La hora, el símbolo, la fecha oculta y las líneas de los trades llegan por `BroadcastChannel` (`replayChannel.js`), unas 9 veces por segundo.
- Sus velas salen de la copia del navegador que guardó la principal (IndexedDB) o del backend.
- Sus ajustes se guardan aparte (`secondaryStorage.js`, clave `app1_grafico2`).
- Con el 2.º gráfico en un marco menor que el de la principal, el reloj avanza con el tramo más fino de los dos: la velocidad no cambia, solo se ven más estados de la vela.
- Las ventanas aparte (`PopupWindow.jsx`) son la misma app, no otra copia: comparten estado y datos con la principal y copian sus estilos. El panel abre de 460 × 900 y el Observador de 1000 × 920. `?grafico=2&medir=1` muestra cuántas horas llegan y cuántas se dibujan por segundo.

[ficha]
- 2.º gráfico: otro marco, mismos trades, sin órdenes.
- Sus ⚙️ cambian solo ese gráfico.
- ⧉ panel aparte; «Ventana aparte» en el Observador.
- Ventanas bloqueadas: permitir emergentes en localhost:9001.
