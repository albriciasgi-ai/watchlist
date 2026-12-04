---
titulo: Volumen y perfil
subtitulo: Volume Delta, CVD, Volume Profile, VP fijo y VP Periodic: cuánto se negoció, de qué lado y a qué precio; qué usa trades reales y qué es estimado; cómo leerlos y lo que se ha medido.
cubre: Guía 1 de 10 · Indicadores: Volume Delta, CVD, Volume Profile (dinámico), VP fijo y VP Periodic.
archivo: GUIA_VOLUMEN_PERFIL.pdf
actualizado: 2026-12-04
---

# Real o estimado

Cinco indicadores leen el volumen. La diferencia más importante entre ellos es **de dónde sale el lado** (compra o venta) y **el precio** de cada operación:

| Indicador | Con almacén de trades | Sin almacén |
|---|---|---|
| Volume Delta | **Delta real** (compra agresiva − venta agresiva), si llegan todas las velas pedidas | Estimado por el color de la vela |
| CVD | **Siempre estimado** | Estimado |
| Volume Profile (dinámico) | **Siempre estimado** | Estimado |
| VP fijo | **Real** si el almacén cubre el 99 % de los minutos del rango («· real» junto al POC) | Estimado |
| VP Periodic | **Real** si el almacén cubre el 99 % de la sesión | Estimado |

- **Estimado por el color:** una vela verde cuenta todo su volumen como compra; una roja, como venta; un doji, cero.
- **Perfil estimado:** el volumen de cada vela se reparte por igual entre su mínimo y su máximo.
- **El almacén** lo traen BTC, ETH, SOL, ARB y GALA; otras monedas, si bajaste sus días en el Panel Order Flow.

> [clave] Antes de leer un delta o un POC, mira el título o la etiqueta: «trades reales» o «· real» quiere decir que viene de los trades; si no, es una aproximación con las velas.

# El panel en el gráfico

[captura vista.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: Volume Delta y CVD en sus paneles, y el Volume Profile dinámico a la derecha del precio.»]

## Volume Delta

- Una barra por vela: arriba lo comprado, abajo lo vendido.
- Con almacén, el título dice «Delta de volumen · trades reales» (con Nítido) o «Volume Delta (trades reales)»; sin él, «· tiempo real».
- Encendido de fábrica. Sin ajustes.

## CVD

- La **suma** del delta vela a vela, que **vuelve a cero cada 100 velas**: «CVD (Real-time, Reset cada 100)».
- Siempre estimado con el color de la vela, aunque la moneda tenga almacén.

> [trampa] **El CVD del panel no es el delta real.** Una vela verde con venta agresiva mayor (absorción) suma como compra. Para el delta real: Volume Delta con almacén o la tabla de la vela de Elementos OF.

> [nota] La cocina usa otro CVD: la suma del delta de las **últimas N velas** (N = el reinicio del indicador, 100), sin el salto a cero (decidido el 29/11).

# Volume Profile (dinámico)

El perfil de las velas **a la vista**: cambia al mover o acercar el gráfico.

- **POC:** el precio con más volumen. **Área de valor:** el **70 %** del volumen alrededor del POC; sus bordes son **VAH** y **VAL**.
- **Modo Dynamic** (de fábrica): las velas a la vista. **Modo Fixed:** un rango de fechas, con «Aplicar a todas las monedas».
- **Clusters** (apagado): resalta los niveles con 1.5 veces (1.2 a 3) el volumen promedio.

Se abre con el botón **VP** del gráfico o el engranaje de la lista.

| Ajuste | De fábrica |
|---|---|
| Modo | Dynamic |
| Posición, ancho | a la derecha, 50 % |
| Niveles | 100 (50 a 200) |
| Área de valor | 70 % (50 a 90) |
| Gradiente, etiquetas | encendidos |
| Clusters | apagados (1.5×) |

> [trampa] **Dynamic se mueve contigo:** al desplazar el gráfico, el POC y el área de valor cambian. No es un nivel: es el perfil de lo que estás mirando. Para un nivel quieto usa el VP fijo.

# VP fijo

Un perfil que no se mueve, sobre un tramo que eliges. Puedes tener varios a la vez.

1. Pulsa **VP fijo** (arriba a la derecha del gráfico) y **+ Nuevo Rango**.
2. Desde un **rectángulo** (dibújalo o elige uno) o **por fechas**.
3. Cada perfil tiene su ajuste («Configuracion Range N»): **400 niveles** (50 a 1000), área de valor 70 %, histograma del 25 % del ancho, gradiente.

- **Volumen real** si el almacén cubre el 99 % de los minutos: el POC dice «· real».
- **Sin futuro:** un rango que termina después de la hora simulada se calcula hasta la última vela conocida y crece al avanzar.
- Se guardan en `fixedRangeProfiles` del navegador.

# VP Periodic

Un perfil **por sesión**, dibujado dentro de cada sesión: el perfil de cada día (o de 4 h, 8 h, 12 h o una semana).

[captura periodic.png recorte=200,40,1166,728 pie=«VP Periodic de 1 día: un perfil por sesión, con su POC, VAH y VAL.»]

[captura ajustes-periodic.png recorte=281,48,804,904 ancho=72% pie=«El modal «VP Periodic».»]

| Ajuste | De fábrica | Rango |
|---|---|---|
| Duración de cada perfil | **1 día** | 4 h, 8 h, 12 h, 1 día, 1 semana |
| Filas del perfil | 50 | 10 a 200 |
| Área de valor | 70 % | 50 a 95 |
| Ancho del perfil | 30 % de la sesión | 5 a 100 |
| POC, VAH y VAL, precio del POC | encendidos | |

- Las sesiones empiezan en hora **UTC**; la semana, el lunes.
- Es la base de los elementos de perfil por sesión del backtesting global (`vp_sessions.py`): entrar en el valor, aceptación, fallo y extremo.

# Cómo leerlos

- **Delta y precio de acuerdo:** vela verde con delta positivo grande. El empuje fue real.
- **Delta contra la vela:** vela verde con delta negativo (solo con trades reales). Subió con venta agresiva: alguien absorbió con límite. Es la lectura de «esfuerzo sin resultado» (ver la guía del VPA).
- **POC:** el precio donde más se negoció; el mercado lo considera «justo». **VAH / VAL:** los bordes de lo aceptado.
- **Fuera del área de valor:** el precio está en zona rechazada. La idea clásica es que vuelve al valor o que acepta el nuevo precio y el valor se mueve.

# Lo medido

| Qué | Resultado |
|---|---|
| Los niveles del perfil por sesión (entrar en el valor, aceptación, fallo, extremo), BTC 15m | **No** dieron ventaja contra un perfil desplazado al azar (fase 1). |
| El perfil del día anterior como zona que aguanta (estudio del libro, 27/11) | No aguanta más que un precio al azar del mismo ancho. |
| Zonas de Trader Dale (POC y extremos del perfil) | Ninguna supera a sus zonas desplazadas (21/11). |
| Elementos del perfil por sesión en la galería 5 | Afinados con tu revisión (motores 11 y 16): mejoraron **qué** se marca, no el resultado. |
| CVD de N velas a favor como filtro | Ayudó en la ruptura de caja de 4h en las fases 1-2, pero la regla cayó en la fase 3. |

> [medido] El volumen dice **cuánto** y **dónde**; ninguna lectura del perfil o del delta tuvo ventaja sostenida como señal. La guía de elementos `GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf` muestra los elementos del perfil caso por caso.

# Errores comunes y ficha

- **«El CVD no usa mis trades»:** no los usa nunca.
- **«El Volume Profile cambia al mover el gráfico»:** es el modo Dynamic.
- **«El VP fijo no dice “· real”»:** el almacén no cubre el 99 % del rango.
- **«El botón VP no está»:** solo sale con Volume Profile encendido.

| | Volume Delta | CVD | Volume Profile | VP fijo | VP Periodic |
|---|---|---|---|---|---|
| Datos | Real con almacén | Estimado | Estimado | Real si cubre el 99 % | Real si cubre el 99 % |
| De fábrica | Encendido | Apagado; reinicia cada 100 | Encendido; 100 niveles, 70 % | 400 niveles | 1 día, 50 filas |
| Atención | Mira el título | No es el delta real | Se mueve con la vista | Sin futuro: crece | Sesiones en UTC |
