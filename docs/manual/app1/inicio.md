---
id: app1.inicio
app: app1
pantalla: app1:inicio
tipo: referencia
titulo: App 1 en una página
capitulo: 01 · Empezar
orden: 1
inicio: si
actualizado: 2026-12-04
captura: app1-inicio.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/1.start_backtester.bat
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/vite.config.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ruleTester.js
---

App 1 es el laboratorio: aquí se practica sin dinero y se prueban estrategias con el histórico, sin ver nunca lo que todavía no pasó.
El menú de inicio elige entre practicar a mano (simulación manual) o probar una estrategia en todo el histórico (backtesting global).

[marcas]
1. **Simulación manual.** Reproduce el mercado desde una fecha y operas a mano, vela a vela.
2. **Backtesting global.** Prueba una regla o una estrategia en todo el histórico, en tres fases de fechas fijas. Sin reproducción.
3. **«Ayuda: manual y problemas».** Este manual y los problemas frecuentes, también antes de empezar.
4. **Qué hace el modo elegido,** en una frase. Cambia al pulsar el otro modo.

## Abrir App 1

1. Doble clic en `1.start_backtester.bat`, en la carpeta `1.Altagracia_Crypto_Backtester/Backtester`.
2. Se abren dos ventanas negras más: **«Backtester Backend»** (puerto 9000) y **«Backtester Frontend»** (la página, puerto 9001). La primera vez instalan lo que falta y tardan más.
3. A los 5 segundos el `.bat` abre el navegador en `http://localhost:9001`. Si no se abre, escribe esa dirección.
4. Deja abiertas las dos ventanas mientras uses la app. Para cerrarla, cierra esas dos ventanas.

> [nota] El backend corre con `--reload`: se reinicia solo cuando cambia su código. Si después de una actualización algo nuevo no aparece, cierra las dos ventanas y abre otra vez el `.bat`. Ver [Algo nuevo no aparece](diagnostico:app1.backend-viejo).

## Elegir el modo

1. Pulsa **Simulación manual** o **Backtesting global**. La app recuerda el último que elegiste.
2. Escribe la moneda en **Símbolo** (por ejemplo `BTCUSDT`). Se pasa sola a mayúsculas.
3. Simulación manual: elige fecha o «Fecha al azar y oculta» y pulsa **«Inicializar Backtesting»**. Ver [Iniciar una simulación](pagina:app1.iniciar).
4. Backtesting global: pulsa el botón que aparece, «Abrir backtesting global de BTCUSDT» (con tu símbolo). Abre la misma página con `?probador=1`.

[marcas app1-inicio-global.png]
1. **«Abrir backtesting global de …»:** con este modo no hay fecha ni «Inicializar». El botón lleva directo a su pantalla.

## Los dos modos

- **Simulación manual:** el reloj avanza a la velocidad que elijas y solo ves lo ocurrido hasta la hora simulada. Cada orden queda en el Observador con sus imágenes y sus medidas. Ver [El encabezado de la simulación](pagina:app1.encabezado) y [El panel de trading](pagina:app1.trading).
- **Backtesting global:** prueba una regla (elementos de order flow, stop y salida) sobre todo el histórico, en tres fases de fechas fijas, contra entradas al azar. Cada trade se ve en el gráfico y queda en el informe. También muestra tus órdenes manuales de cualquier sesión.

## Pasar tus ajustes a otro navegador o a la app unificada

Lo que App 1 guarda en el navegador (el estilo, los dibujos, los indicadores, los ajustes de la simulación) es de esa dirección. Para llevarlo a otra, por ejemplo a la app unificada (carpeta 15):

1. En el menú de inicio de donde lo tienes, pulsa **Exportar** (junto a «Ajustes guardados aquí»). Se guarda un archivo `app1-ajustes-AAAA-MM-DD.json`.
2. En el menú de inicio de la otra, pulsa **Importar** y elige ese archivo. Pregunta antes y recarga la página.

> [nota] Reemplaza los ajustes con el mismo nombre; los demás quedan. Las sesiones, el Observador y las estrategias están en el backend: no hace falta pasarlos.

## Tres reglas de la casa

- **Nada del futuro:** indicadores, órdenes y filas de la cocina solo usan lo que ya ocurrió en la hora simulada.
- **Las fases se gastan:** la fase 3 se mira una sola vez. «Sin gasto» sirve para explorar, pero ese resultado ya no es una comprobación limpia.
- **Ganar no basta:** una estrategia vale si le gana al azar con margen. Casi todo lo probado hasta hoy no lo hace.

> [nota] Nada de App 1 toca dinero real: las órdenes son simuladas con un saldo de 10,000 USDT. Lo que manda órdenes a Bybit es la Suite.

## Errores comunes

- **La página no carga o dice que no hay conexión:** la ventana del backend se cerró o tiene un error. Mírala: debe decir que uvicorn corre en el puerto 9000.
- **Abrir `localhost:5173`:** esa era otra app. App 1 está en el **9001**.
- **Dos backends a la vez en el 9000:** pasa si se abre el `.bat` dos veces. Cierra todas las ventanas negras y ábrelo una vez.

## Cómo funciona por dentro

- `1.start_backtester.bat` arranca `uvicorn main:app --reload --port 9000` en `backend/` (crea `.venv` e instala `requirements.txt` si falta) y `npm run dev` en `frontend/` (instala `node_modules` si falta).
- `frontend/vite.config.js` sirve la página en el puerto 9001 y pasa `/api` al 9000. `src/config.js` también llama directo a `http://localhost:9000`.
- El modo elegido se guarda en el navegador (`localStorage`, clave `app1_start_mode`).
- El backtesting global es la misma página con `?probador=1&symbol=…` (`ruleTesterUrl()` en `ruleTester.js`).

[ficha]
- `1.start_backtester.bat`: backend en el 9000, página en el 9001.
- Simulación manual para practicar; backtesting global para probar.
- Saldo simulado de 10,000 USDT: nada toca dinero real.
- La fase 3 se mira una sola vez.
