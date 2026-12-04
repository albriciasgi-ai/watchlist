---
id: app1.ind-vpa
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Lector VPA de Coulling y Volumen de Respuesta
capitulo: 04 · Indicadores
orden: 6
actualizado: 2026-12-04
captura: app1-ind-vpa.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/vpa.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VPAIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/VPASettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/responseBalance.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/ResponseVolumeIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/ResponseVolumeSettings.jsx
---

Dos lectores de esfuerzo contra resultado: el **Lector VPA** (el *Volume Price Analysis* de Anna Coulling, con reglas propias) y el **Volumen de Respuesta** (un concepto propio: las velas fuertes de la tendencia contra las de la retracción).
Los dos comparan cada vela con lo normal de **su misma hora** en los días anteriores, y los dos vienen apagados.

[marcas]
1. **Sobre las velas:** los signos del VPA (verde fuerza, rojo debilidad; más opaco, más grado) y el rombo y las flechas del Volumen de Respuesta.
2. **Panel «Lector VPA · fuerza y debilidad»** (aquí su ▲▼): el medidor, con sus líneas punteadas en ±1 y la lectura «medidor +0.80 (fuerza) · tramo …».
3. **Panel «Volumen de Respuesta»** (su ▲▼): arriba de cero pesan más las velas principales de compra; abajo, las de venta.

## Lector VPA

Cada vela recibe un **grado de 0 a 100%** en cada lectura, no un sí o no. Todo suma a un **medidor** que se desvanece vela a vela: arriba de cero es fuerza, abajo debilidad. «Ninguna vela decide sola, como pide el libro.»

Los elementos, con su signo:

| Signo | Elemento | De fábrica |
|---|---|---|
| ◆ | Esfuerzo sin resultado (mucho volumen, poco rango) | sí |
| V | Esfuerzo con resultado | no |
| ▲ | Ruptura con volumen | sí |
| ✕ | Ruptura sin volumen | sí |
| ↺ | Retroceso sin volumen | sí |
| T | Prueba de poco volumen | no |
| S | Volumen de frenado o de techo | sí |
| C | Clímax de volumen | sí |
| E | Medidor cruza el umbral | no |
| G | El medidor gira | no |

[marcas app1-ind-vpa-ajustes.png]
1. **Qué es:** la explicación del lector.
2. **Lo normal y el tramo:** Días que se comparan **30**, Días mínimos **5** (antes la vela no se lee), Giro del tramo **2** ATR.
3. **Grados:** volumen bajo de 0.6 a 0.95, alto de 1.2 a 1.8, ultra alto de 2 a 3 y rango ancho de 1.2 a 1.8 veces lo normal; un elemento cuenta desde **0.5**; memoria del medidor **0.75**; umbral **1**.

También:

- **Qué se dibuja:** el histograma abajo del gráfico (apagado, el panel no ocupa lugar y las marcas siguen), el medidor, los elementos sobre las velas, el ancho de vela por volumen (apagado) y una casilla por elemento.
- **Escala del ancho** (sale con el ancho por volumen encendido): **de 0.15 a 2** veces lo normal de su hora. Con el primero o menos, la vela más angosta; con el segundo o más, llena su lugar; en medio crece con el volumen (lo normal queda con el ancho de siempre). Subir el primero, por ejemplo a **1**, angosta todas las velas de volumen flojo y deja anchas solo las de buen volumen: ninguna vela floja queda con un ancho que parezca de buen volumen.
- **La más ancha** (de fábrica **1** vez su lugar): con más, pasado el segundo valor de la escala la vela sigue creciendo hasta ese tope y se dibuja encima de sus vecinas. Con la escala de fábrica y **1.6**: 3 veces el volumen normal da 1.23, y 5 veces o más, 1.6.
- **Medido (fase 1, hasta 2023):** lo que se comprobó.

Elementos: la ruptura mira el rango de las **20** velas anteriores (de alto máximo 6 ATR); el retroceso, **8** velas; la prueba, **20**; el frenado, **3**; el clímax, **6**.

> [cuidado] Lo medido, según el propio modal: la ruptura con volumen dio +0.12 a +0.14 R por trade sobre el azar en 4h, «en el borde de su margen»; el esfuerzo sin resultado no anticipa el giro; la prueba de poco volumen y el cruce del medidor pierden. «Es una ayuda de lectura, no una señal.»

## Volumen de Respuesta

Compara el volumen de las **velas principales** de la tendencia con el de la respuesta (la retracción).

- **Movimiento y velas principales:** Giro del tramo **2** ATR (1 a 6), Ventana **10** velas (5 a 60), Velas principales por lado **5** (1 a 10), «Comparar cada vela con el volumen normal de su hora» encendido.
- **Señal de equilibrio:** la tendencia domina desde **2** veces la respuesta; la señal (el rombo) aparece cuando baja a **1**: la respuesta igualó a la tendencia.
- **Sobre el precio:** flechas en velas de agresión desde **2** veces lo normal de esa hora en los 30 días anteriores; rombo en la señal de equilibrio.

> [cuidado] Medido en BTC con los valores de fábrica, en 2025 y 2026: tras el rombo el precio hizo un nuevo extremo 6 puntos menos en 15m (29% contra 35%) y 11 menos en 1h (21% contra 32%). En 4h no hay muestra suficiente. «Avisa de menos continuidad: no indica hacia dónde va el precio.»

## Errores comunes

- **El VPA no lee las primeras velas:** necesita 5 días de esa misma hora antes.
- **Cambiar un ajuste no se ve:** los dos modales aplican con **Aplicar y cerrar**; **Restablecer** solo llena el modal con los de fábrica.
- **Esperar una dirección del rombo:** solo avisa de menos continuidad.
- **El panel del VPA no se va al apagar «Medidor en el panel»:** esa casilla solo quita las barras; el panel entero se quita con **Histograma abajo del gráfico**.

## Cómo funciona por dentro

- **VPA:** `vpa.js` lee vela cerrada por vela; `backend/vpa.py` repite los mismos números al bit para el backtesting global (elementos QA a QG). Ajustes en `vpa_settings_<símbolo>`.
- El tramo del VPA es el mismo zigzag de 2 ATR del Volumen de Respuesta.
- **Volumen de Respuesta:** `responseBalance.js`; ajustes en `response_balance_settings_<símbolo>`. Un valor fuera de su rango se ajusta al aplicar, y el equilibrio queda siempre por debajo del dominio.
- Los rombos y las flechas se pueden elegir como marcas con nota para el análisis. Ver [Niveles con papel](pagina:app1.niveles).

[ficha]
- VPA: 30 días de la misma hora, tramo de 2 ATR, medidor que se desvanece (0.75).
- Verde fuerza, rojo debilidad; ninguna vela decide sola.
- Volumen de Respuesta: rombo cuando la respuesta iguala a la tendencia.
- El rombo avisa de menos continuidad, no de dirección.
