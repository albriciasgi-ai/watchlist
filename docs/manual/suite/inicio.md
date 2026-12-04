---
id: suite.inicio
app: suite
pantalla: suite:inicio
tipo: referencia
titulo: La Suite en una página
capitulo: 01 · Empezar
orden: 1
inicio: si
actualizado: 2026-12-04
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

- **Gráfico:** las velas en vivo, los indicadores de App 1, los dibujos y el panel de trading. Ver [El gráfico en vivo](pagina:suite.grafico) y [El panel de trading](pagina:suite.trading).
- **Watchlist:** todas las monedas en un mapa o en una cuadrícula, con el scanner.
- **Bot:** la [Cabina](pagina:suite.bot-cabina) con las posiciones, la [Actividad](pagina:suite.bot-actividad) y la [Configuración](pagina:suite.bot-config).
- **Journal:** el [Resumen](pagina:suite.journal-resumen), cada [trade](pagina:suite.journal-trades) con sus imágenes y su radiografía, los [Días](pagina:suite.journal-dias) y los [Informes](pagina:suite.journal-informes).
- **Semáforos:** cómo va cada estrategia armada. Ver [El mapa](pagina:suite.semaforos-mapa), [Armar una estrategia](pagina:suite.semaforos-armar), [Ticket, automática y frenos](pagina:suite.semaforos-frenos) y [Señales](pagina:suite.semaforos-senales).
- **Pestañas:** abre de la 2 a la 5 con otro módulo o con otra moneda.

> [dinero] La barra de arriba dice la cuenta activa: DEMO en ámbar, REAL en rojo. Es a donde va toda orden.

[ficha]
- Abrir: `INICIAR_DESKTOP.bat`; cerrar de verdad: bandeja › Salir.
- Bot en el puerto 5000, Suite en el 13000.
- DEMO ámbar, REAL rojo.
