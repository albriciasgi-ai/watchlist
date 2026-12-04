---
id: suite.inicio
app: suite
pantalla: suite:inicio
tipo: referencia
titulo: La Suite en una página
capitulo: 01 · Empezar
orden: 1
inicio: si
actualizado: 2026-12-03
archivos:
  - 12.AltagraciaTradingSuite/web/src/SuiteApp.jsx
  - 12.AltagraciaTradingSuite/web/src/SuiteShell.jsx
  - 12.AltagraciaTradingSuite/desktop/main.cjs
---

La Suite es la app en vivo: el gráfico de App 1 con datos de ahora, el bot de Bybit, el Journal y la central de estrategias.

## Cómo se abre

- Con `INICIAR_DESKTOP.bat` (carpeta `12.AltagraciaTradingSuite`). Queda en la bandeja del sistema: la X oculta la ventana, no la cierra.
- Se reinicia sola al abrirla si el código cambió. La bandeja tiene «Reiniciar» y «Registro del servidor».
- Para operar, el bot (puerto 5000) tiene que estar abierto.

> [nota] La Suite graba los trades y el libro de sus monedas mientras está abierta. Lo que no grabó lo baja de la nube después.

## Los módulos

- **Gráfico:** las velas en vivo, los indicadores de App 1, los dibujos y el panel de trading. Ver [El panel de trading](pagina:suite.trading).
- **Watchlist:** todas las monedas en un mapa o en una cuadrícula, con el scanner.
- **Bot:** la Cabina con las posiciones, la Actividad y la Configuración.
- **Journal:** cada trade con sus imágenes, sus medidas y los informes.
- **Semáforos:** cómo va cada estrategia armada. Ver [El mapa de los Semáforos](pagina:suite.semaforos-mapa).
- **Pestañas:** abre de la 2 a la 5 con otro módulo o con otra moneda.

> [dinero] La barra de arriba dice la cuenta activa: DEMO en verde, REAL en rojo. Es a donde va toda orden.

[ficha]
- Abrir: `INICIAR_DESKTOP.bat`; cerrar de verdad: bandeja › Salir.
- Bot en el puerto 5000, Suite en el 13000.
- DEMO verde, REAL rojo.
