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
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/1.start_backtester.bat
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
---

App 1 es el laboratorio: aquí se practica sin dinero y se prueban estrategias con el histórico, sin ver nunca lo que todavía no pasó.

## Cómo se abre

1. Doble clic en `1.start_backtester.bat` (carpeta `1.Altagracia_Crypto_Backtester/Backtester`).
2. Se abren dos ventanas negras: el backend (puerto 9000) y la página. Déjalas abiertas mientras uses la app.
3. En el navegador, el menú de inicio: elige el modo, la moneda y la fecha.

> [nota] Si después de una actualización algo nuevo no aparece, cierra las dos ventanas negras y abre otra vez el `.bat`. Ver [Algo nuevo no aparece](diagnostico:app1.backend-viejo).

## Los dos modos

- **Simulación manual:** reproduce el mercado desde la fecha que elijas y operas a mano, vela a vela. Cada orden queda en el Observador con sus imágenes y sus medidas. Ver [El encabezado de la simulación](pagina:app1.encabezado).
- **Backtesting global:** prueba una estrategia sobre todo el histórico, en tres fases de fechas fijas, contra entradas al azar. Sin reproducción.

## Pasar tus ajustes a otro navegador o a la app unificada

Lo que App 1 guarda en el navegador (el estilo, los dibujos, los indicadores, los ajustes de la simulación) es de esa dirección. Para llevarlo a otra, por ejemplo a la app unificada (carpeta 15):

1. En el menú de inicio de donde lo tienes, pulsa **Exportar** (junto a «Ajustes guardados aquí»). Se guarda un archivo `app1-ajustes-AAAA-MM-DD.json`.
2. En el menú de inicio de la otra, pulsa **Importar** y elige ese archivo. Pregunta antes y recarga la página.

> [nota] Reemplaza los ajustes con el mismo nombre; los demás quedan. Las sesiones, el Observador y las estrategias están en el backend: no hace falta pasarlos.

## Tres reglas de la casa

- **Nada del futuro:** indicadores, órdenes y filas de la cocina solo usan lo que ya ocurrió en la hora simulada.
- **Las fases se gastan:** la fase 3 se mira una sola vez. «Sin gasto» sirve para explorar, pero ese resultado ya no es una comprobación limpia.
- **Ganar no basta:** una estrategia vale si le gana al azar con margen. Casi todo lo probado hasta hoy no lo hace.

[ficha]
- App 1: backend en el puerto 9000; la página la abre `1.start_backtester.bat`.
- Simulación manual para practicar; backtesting global para probar.
- La fase 3 se mira una sola vez.
