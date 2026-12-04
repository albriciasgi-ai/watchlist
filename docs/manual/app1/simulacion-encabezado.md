---
id: app1.encabezado
app: app1
pantalla: app1:manual
tipo: referencia
titulo: El encabezado de la simulación manual
capitulo: 02 · Simulación manual
orden: 2
actualizado: 2026-12-04
captura: app1-encabezado.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TimeframeTabs.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TimeController.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SessionSaveModal.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SessionLoadModal.jsx
---

La barra de arriba maneja el tiempo de la simulación y abre todo lo demás. El gráfico solo muestra lo ocurrido hasta la hora simulada.

[marcas]
1. **Moneda, hora simulada y precio.** Con «Fecha al azar y oculta», la hora va en días relativos y el precio como índice cerca de 100, para que no delaten la época.
2. **Reproducir y pausar** (también con Alt+C) **y Detener.**
3. **Una vela más:** avanza hasta el cierre de la vela del marco a la vista y queda en pausa.
4. **Velocidad,** de 0.5x a 50000x. Con estrategias armadas, el reloj se detiene solo en el cierre de cada señal.
5. **Marcos:** 1m, 5m, 15m, 1h y 4h, cada uno con sus indicadores. El número es cuántas órdenes tienes en ese marco.
6. **2.º gráfico:** otra pestaña que sigue esta reproducción, con su propio marco e indicadores.
7. **Estilo:** Nítido, Oscuro, Personalizado, Muhammad o Clásico.
8. **Indicadores:** la lista con su ⚙️ para los ajustes de cada uno.
9. **Menú ☰:** guardar y cargar la sesión, volver a configurar, mostrar u ocultar el panel y pantalla completa.
10. **Ayuda:** esta página y el centro de ayuda.

> [nota] La sesión se guarda sola con cada orden. «Guardar sesión» sirve para darle nombre y notas.

> [cuidado] Al retroceder el tiempo, las órdenes creadas después quedan marcadas y el informe del Observador las deja fuera.

## Mover el tiempo

- **Reproducir / Pausar:** el botón 2, o **Alt+C**. El aviso del botón dice «(Espacio)», pero la barra espaciadora no hace nada.
- **Detener:** pausa y deja la pantalla en la hora exacta del reloj. No vuelve al inicio.
- **Una vela más:** avanza hasta el cierre de la vela del marco a la vista y pausa. Las órdenes se llenan y se cierran con las velas de ese tramo.
- **Retroceder:** el 📍 de un trade en el Historial lleva el reloj a ese trade. Lo que hagas desde ahí cuenta como «hecho tras retroceder».
- **Al final de los datos:** reproducir otra vez vuelve al inicio de la simulación.

## El menú ☰

[marcas app1-menu.png]
1. **«💾 Guardar sesión» (Ctrl+S):** nombre, tags y notas. Con «Auto-guardar cada 30 segundos» se guarda sola mientras trabajas. El punto ● dice que ya hay una sesión activa.
2. **«📂 Cargar sesión» (Ctrl+O):** la lista de sesiones guardadas, con filtro por símbolo, «Exportar a JSON», «Eliminar» e «📥 Importar JSON».
3. **«⚙️ Configurar»:** vuelve al menú de inicio para cambiar de moneda o de fecha.
4. **Mostrar / Ocultar Panel (T):** el panel de trading de la derecha.
5. **Maximizar Chart (F):** el gráfico ocupa todo, sin el panel. Otra vez F, o el mismo botón, lo restaura.
6. **Fullscreen (Ctrl+F):** pantalla completa del navegador.

## Guardar y cargar una sesión

1. **☰ › «💾 Guardar sesión»**. Escribe el nombre (es obligatorio), tags separados por coma y notas.
2. Si quieres, marca **«Auto-guardar cada 30 segundos»**. Pulsa guardar: sale «✅ Sesión guardada: …».
3. Para volver a ella: **☰ › «📂 Cargar sesión»**, busca por símbolo y pulsa la sesión. Vuelven el reloj, las órdenes, los dibujos, la velocidad y, si la tenía, la fecha oculta.
4. Para pasarla a otro navegador: el botón «Exportar a JSON» de la sesión y, en el otro, «📥 Importar JSON».

> [cuidado] «Eliminar» pide «¿Eliminar la sesión "…"?» y no se puede deshacer: borra la sesión del navegador. Sus órdenes siguen en el registro del Observador.

## Los atajos

- **Alt+C:** reproducir o pausar.
- **T:** mostrar u ocultar el panel de trading.
- **Shift+T:** el panel de trading a pantalla completa.
- **F:** el gráfico a pantalla completa, sin panel.
- **Ctrl+F:** pantalla completa del navegador.
- **D:** la barra de dibujo pasa de expandida a contraída, a oculta y otra vez a expandida.
- **Esc:** sale de la pantalla completa del panel y oculta el panel.
- **Ctrl+S / Ctrl+O:** guardar / cargar sesión.
- **Supr:** borra el dibujo elegido.

> [nota] Las letras no hacen nada si estás escribiendo en un campo.

## Actualizar los datos

El botón 🔄 (a la izquierda de 2.º gráfico) pregunta «¿Actualizar datos históricos desde Bybit? Esto puede tardar 30-60 segundos y eliminará todos los cachés.». Al aceptar, borra las velas guardadas de la moneda, las descarga otra vez y recarga la página. Su aviso dice la fecha de la última actualización.

## Cómo funciona por dentro

- El reloj (`TimeController.js`) avanza por tramos dentro de la vela: 1 minuto en 1m y 5m, 5 en 15m, 15 en 1h y 60 en 4h. Con el 2.º gráfico en un marco menor, usa el tramo más fino de los dos. En 1x cada tramo dura su tiempo real.
- Las órdenes se liquidan con las velas cerradas del marco más fino que cubre el tramo, en orden, aunque la pantalla se salte cuadros a alta velocidad.
- Las sesiones viven en el navegador (IndexedDB `backtestingSessions`), no en el disco. Cada orden nueva guarda la sesión sola (`saveTradeSession()`).
- El número de cada pestaña de marco cuenta tus órdenes en ese marco.

[ficha]
- Alt+C: reproducir y pausar (la barra espaciadora no).
- «Una vela más»: hasta el cierre de la vela y pausa.
- T panel, F gráfico grande, D barra de dibujo.
- Las sesiones están en el navegador: exporta las que importan.
- El número de cada marco: tus órdenes en él.

## VP fijo con dos puntos

Sobre el gráfico, arriba a la derecha, queda solo el botón **VP fijo** (04/12/2026). Los ajustes de cada indicador (VWAP, S&R, Rechazos, Rangos, DTB, OI-Vol, el perfil de volumen…) se abren con su engranaje en **Indicadores**.

El botón **VP fijo** de arriba a la derecha del gráfico (en la simulación manual y en el backtesting global) trae **Marcar dos puntos** (04/12/2026):

1. Pulsa **VP fijo** y luego **Marcar dos puntos**.
2. Haz clic donde empieza el rango y otro donde termina, sin dibujar un rectángulo.
3. El perfil de volumen aparece entre esas dos velas. **Esc** cancela.
