---
id: app1.ind-williams-smc
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Bill Williams y Estructura SMC
capitulo: 04 · Indicadores
orden: 5
actualizado: 2026-12-04
captura: app1-ind-williams-smc.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/williams.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/WilliamsIndicators.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/WilliamsSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/smcStructure.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/SMCIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/SMCSettings.jsx
---

Ocho indicadores de *Trading Chaos* de Bill Williams y uno de Smart Money Concepts («Estructura SMC»), con reglas propias escritas a partir de las ideas.
Todos salen de velas cerradas y todos vienen apagados.

[marcas]
1. **Sobre las velas:** el Alligator (mandíbula azul, dientes rojos y labios verdes, con su proyección y la tira de estado), los fractales, los tres sabios numerados con su entrada y su stop, y la Estructura SMC (BOS, CHoCH, order blocks e iguales).
2. **▲▼ del panel AO:** el AO, el AC, el Gator y el MFI van en paneles propios.

## Los de Bill Williams

| Indicador | Qué dibuja | De fábrica |
|---|---|---|
| **Alligator** | Tres medias suavizadas del precio medio (H+L)/2, desplazadas. Tira: verde despierto al alza, roja a la baja, gris dormido | 13/8, 8/5 y 5/3; dormido con menos de 0.5 ATR de abertura |
| **Fractales** | Un máximo con dos máximos menores a cada lado (un mínimo, al revés). En gris los que se supieron dentro de la boca | Hasta 20 velas a la derecha con máximos iguales |
| **Tres sabios** | 1: barra divergente; 2: AO de tres barras; 3: ruptura de fractal. Con su entrada stop y su stop | Los tres encendidos; el sabio breakout (B), apagado |
| **Zonas de Williams** | Velas verdes con el AO y el AC subiendo, rojas con los dos bajando, grises lo demás | Colorea las velas; con los footprints a la vista usa una tira |
| **AO** | Media de 5 menos media de 34 del precio medio, en un panel | 5 y 34 |
| **AC** | El AO menos su media de 5 | 5 |
| **Gator** | Arriba, mandíbula a dientes; abajo, dientes a labios. Verde si crece, roja si se achica | Usa las líneas del Alligator |
| **MFI** | (máximo − mínimo) ÷ volumen contra la vela anterior: Verde, Fade, Fake o Squat | El squat también sobre el precio |

- Un fractal se sabe al cerrar la segunda vela menor de su derecha: antes no aparece.
- La barra divergente (1.er sabio) es un swing: se sabe 2 velas después o más, a 1.3 ATR o más de las líneas, con la boca abierta hacia la tendencia y tras una tendencia de 20 velas o más.
- La vela en formación no lleva MFI: «su volumen sigue creciendo».

Cada uno tiene su modal («Alligator - BTCUSDT», «AO - BTCUSDT»…) con **Restablecer** y **Aplicar y cerrar**. El del AC muestra también el AO que usa, y el del Gator, las líneas del Alligator.

## Estructura SMC

[marcas app1-ind-smc-ajustes.png]
1. **Estructura:** interna (pivote de **5** velas) y mayor (**50** velas, «LuxAlgo usa 50: el pivote se sabe 50 velas después.»), cada una con BOS y CHoCH; etiquetas HH, HL, LH y LL.
2. **Order blocks:** de la estructura interna y de la mayor, **5** activos de cada una; qué vela, qué área, qué los rompe; breakers, línea de la mitad y «POC y delta reales de su vela (almacén de trades)».
3. **Iguales (EQH y EQL):** pivote de **3** velas, distancia máxima **0.1** ATR de 200 velas, el barrido y lo liquidado a 0.15% del nivel.
5. **Restablecer** y **Aplicar y cerrar.**

También:

- **Rango y niveles anteriores:** premium y discount (**apagado**), máximo y mínimo fuertes o débiles (encendido), PDH/PDL, PWH/PWL y PMH/PML (apagados, en UTC).

Cómo leerlo:

- Un **pivote** es el extremo de su tramo cuando las velas siguientes no lo pasan.
- Un cierre más allá del último pivote es **BOS** si sigue la tendencia y **CHoCH** si la da vuelta.
- El **order block** es, de fábrica, la vela del extremo entre el pivote roto y la ruptura, entera. Un **cierre** más allá de su borde lejano lo rompe; roto, queda tenue y pasa a **breaker** del lado contrario.
- Con la tendencia alcista el mínimo es fuerte y el máximo débil: «Máx. débil», «Mín. fuerte».
- Lo que se sabe después de su vela (un pivote, un order block) va **punteado** hasta la vela en que se supo.

## Errores comunes

- **La estructura mayor llega tarde:** con 50 velas, el pivote se sabe 50 velas después. Es lo esperado; baja «Velas del pivote» para verlo antes.
- **Un order block no dice POC · Δ:** la moneda no tiene almacén de trades. Ver [El almacén de trades](pagina:app1.datos-orderflow).
- **Los iguales no dicen lo liquidado:** la fecha queda fuera de las fuentes de liquidaciones. Ver [Liquidaciones](pagina:app1.ind-liquidaciones).

## Cómo funciona por dentro

- La lógica está en `williams.js` y `smcStructure.js`; `backend/williams.py` y `backend/smc.py` la repiten bit a bit para el backtesting global.
- Se calculan por ventanas: velas de calentamiento antes de la vista y bordes en bloques de 200.
- Ajustes en `williams_settings_<símbolo>` (un objeto por indicador) y `smc_settings_<símbolo>`.
- El código de LuxAlgo no se copió (licencia no comercial): las reglas son propias.

> [cuidado] Medido en el backtesting global (fase 1, 4h, siete monedas): ninguna de 12 reglas con sabios, order blocks, breakers, rupturas o iguales le ganó a los dos controles al azar con margen. La ruptura de fractal quedó sobre el azar pero bajo seguir el tramo: su ventaja era la tendencia.

[ficha]
- Alligator 13/8, 8/5, 5/3; AO 5 y 34.
- Un fractal se sabe 2 velas después.
- SMC: interna de 5 velas, mayor de 50 (se sabe 50 velas después).
- Premium/discount apagado de fábrica.
- Ninguna regla de Williams o SMC le ganó al azar.
