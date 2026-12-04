---
id: app1.encabezado
app: app1
pantalla: app1:manual
tipo: referencia
titulo: El encabezado de la simulación manual
capitulo: 02 · Simulación manual
orden: 1
actualizado: 2026-12-04
captura: app1-encabezado.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TimeframeTabs.jsx
---

La barra de arriba maneja el tiempo de la simulación y abre todo lo demás. El gráfico solo muestra lo ocurrido hasta la hora simulada.

[marcas]
1. **Moneda, hora simulada y precio.** Con «Fecha al azar y oculta», la hora va en días relativos y el precio como índice cerca de 100, para que no delaten la época.
2. **Reproducir y pausar** (también con la barra espaciadora) **y Detener.**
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

[ficha]
- Espacio: reproducir y pausar.
- «Una vela más»: hasta el cierre de la vela y pausa.
- El número de cada marco: tus órdenes en él.

## VP fijo con dos puntos

Sobre el gráfico, arriba a la derecha, queda solo el botón **VP fijo** (04/12/2026). Los ajustes de cada indicador (VWAP, S&R, Rechazos, Rangos, DTB, OI-Vol, el perfil de volumen…) se abren con su engranaje en **Indicadores**.

El botón **VP fijo** de arriba a la derecha del gráfico (en la simulación manual y en el backtesting global) trae **Marcar dos puntos** (04/12/2026):

1. Pulsa **VP fijo** y luego **Marcar dos puntos**.
2. Haz clic donde empieza el rango y otro donde termina, sin dibujar un rectángulo.
3. El perfil de volumen aparece entre esas dos velas. **Esc** cancela.
