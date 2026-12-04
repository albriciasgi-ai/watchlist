---
id: app1.indicadores
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: La lista de indicadores
capitulo: 04 · Indicadores
orden: 1
actualizado: 2026-12-04
captura: app1-indicadores.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/IndicatorManager.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/panelLayout.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/MiniChart.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ChartIndicatorSettings.jsx
---

El botón **Indicadores** del encabezado abre la lista de todo lo que se puede dibujar sobre el gráfico de la simulación.
Cada marco (1m, 5m, 15m, 1h y 4h) tiene su propia lista: encender algo en 15m no lo enciende en 1h.

[marcas]
1. **Indicadores N:** el botón; el número es cuántos hay encendidos en el marco a la vista.
2. **El título** dice de qué marco es la lista: «Indicadores (15m)».
3. **La casilla** enciende o apaga el indicador en ese marco.
4. **El ícono de ajustes** (⚙️, o el de deslizadores con Nítido) abre sus ajustes. Solo lo tienen los que tienen ajustes.
5. **«Restablecer orden y altura de paneles»:** devuelve los paneles de abajo a su orden y alto de fábrica, en todos los marcos.

## Encender un indicador

1. Elige el marco en las pestañas del encabezado.
2. Pulsa **Indicadores**.
3. Marca la casilla. El gráfico lo dibuja enseguida; algunos tardan unos segundos la primera vez (Double Top/Bottom dice «Double Top/Bottom: calculando...»).
4. Haz clic fuera de la lista para cerrarla.

De fábrica vienen encendidos en todos los marcos: **Volume Delta**, **Volume Profile**, **Open Interest** y **OI-Volume Confluence**. Lo demás empieza apagado.

> [nota] Lo encendido en cada marco se guarda con la sesión. Los ajustes de casi todos se guardan por moneda en el navegador y valen para todos los marcos de esa moneda.

## Cambiar los ajustes

1. En la lista, pulsa el ícono de ajustes junto al nombre.
2. Cambia los valores. Los modales nuevos traen **Restablecer** (vuelve a los de fábrica) y **Aplicar y cerrar**.
3. Algunos indicadores tienen además un botón propio arriba a la derecha del gráfico (ver abajo).

Si el gráfico del marco todavía no terminó de cargar, sale: «Error: El gráfico no está completamente cargado. Por favor espere unos segundos e intente de nuevo.» Espera y vuelve a pulsar.

## Qué hay en la lista

| Familia | Indicadores | Página |
|---|---|---|
| Volumen y perfil | Volume Delta, Volume Profile, VP fijo (botón del gráfico), VP Periodic, CVD | [Volumen y perfil](pagina:app1.ind-volumen) |
| VWAP y niveles | VWAP, Support & Resistance, S&R v2, Swing Detector, Range Detection, Rangos horizontales, EMA, FVG | [VWAP y niveles](pagina:app1.ind-niveles) |
| Patrones | Rejection Patterns, Double Top/Bottom | [Patrones](pagina:app1.ind-patrones) |
| Williams y SMC | Alligator, Fractales, Tres sabios, Zonas de Williams, AO, AC, Gator, MFI, Estructura SMC | [Williams y SMC](pagina:app1.ind-williams-smc) |
| VPA | Lector VPA, Volumen de Respuesta | [VPA y Volumen de Respuesta](pagina:app1.ind-vpa) |
| Liquidaciones | Liquidaciones | [Liquidaciones](pagina:app1.ind-liquidaciones) |
| Interés abierto | Open Interest, OI-Volume Confluence, Contexto OI | [Interés abierto](pagina:app1.ind-oi) |
| Order flow | Order Flow (footprints), Elementos OF | [Footprints](pagina:app1.of-footprints) y [Elementos OF](pagina:app1.of-elementos) |

## Los paneles de abajo

[marcas app1-indicadores-paneles.png]
1. **Botones del gráfico:** VP (solo con Volume Profile encendido), Rechazos, Rangos, S&R, VWAP, DTB, OI-Vol y VP fijo. Abren los mismos ajustes que la lista; «Rangos» es el de Range Detection.
2. **▲ ▼ de un panel:** lo sube o lo baja entre los demás. El volumen queda siempre fijo bajo el precio.
3. **El borde de arriba de cada panel** (aquí el del CVD): arrástralo para darle más o menos alto. El precio cede o recibe la diferencia.

Los indicadores con panel propio son Volume Delta, CVD, Open Interest, OI-Volume Confluence, Contexto OI, Lector VPA, Volumen de Respuesta, AO, AC, Gator, MFI y la tabla de la vela de Elementos OF. Los demás se dibujan sobre las velas.

## Errores comunes

- **Encendí un indicador en 15m y no aparece en 1h:** cada marco tiene su lista.
- **Un indicador encendido no muestra nada:** puede no tener datos en esa fecha o necesitar velas a su derecha para confirmarse. Sigue [Un indicador encendido no muestra nada](diagnostico:app1.indicador-vacio).
- **La cocina dice «enciende …»:** un bloque de la estrategia lee lo que calcula ese indicador. Ver [La cocina dice «enciende …»](diagnostico:app1.cocina-enciende).
- **El botón «Rangos» no abre Rangos horizontales:** abre Range Detection. Rangos horizontales se configura desde la lista.

## Cómo funciona por dentro

- **Nada del futuro:** en la simulación cada indicador calcula con las velas conocidas hasta la hora simulada (`priceContext.knownCandles`), con la vela en formación al final. Lo que se confirma con velas posteriores (un swing, un fractal, un patrón doble) aparece cuando esas velas ya cerraron.
- **Qué se guarda dónde:**
  - encendido o apagado, por marco: en la sesión (`indicatorStates` de cada pestaña);
  - los ajustes: en el `localStorage` del navegador, por moneda (`vwap_settings_`, `ema_settings_`, `fvg_settings_`, `vpa_settings_`, `williams_settings_`, `smc_settings_`, `liquidations_settings_`… más el símbolo);
  - el orden y el alto de los paneles: `indicator_panels_<símbolo>`, compartido por los marcos de esa moneda.
- **El precio recibe primero** el 65% del alto disponible (de 30% a 85% con el divisor); volumen y paneles se reparten el resto, con un mínimo de 40 y 48 px.
- **Otras ventanas:** el 2.º gráfico y el backtesting global tienen su propia lista, con ajustes aparte. Ver [El 2.º gráfico](pagina:app1.segundo-grafico).
- Cualquier nivel dibujado por un indicador se puede elegir para el análisis de una orden con un clic. Ver [Niveles con papel](pagina:app1.niveles).

> [cuidado] Un indicador es una ayuda de lectura. Casi nada de lo que dibujan estos indicadores ha pasado el backtesting global contra el azar como señal; cada página dice lo que se midió.

[ficha]
- Cada marco tiene su lista de indicadores.
- De fábrica: Volume Delta, Volume Profile, Open Interest y OI-Volume Confluence.
- Ajustes: por moneda, para todos los marcos.
- ▲▼ mueve un panel; su borde cambia el alto.
