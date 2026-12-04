---
id: app1.ind-volumen
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Volumen y perfil (Volume Delta, CVD, Volume Profile, VP fijo y VP Periodic)
capitulo: 04 · Indicadores
orden: 2
actualizado: 2026-12-04
captura: app1-ind-volumen.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VolumeIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/CVDIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VolumeProfileIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VolumeProfileFixedRangeIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VolumeProfilePeriodicIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/FixedRangeProfilesManager.jsx
---

Cinco indicadores leen el volumen: cuánto se negoció, de qué lado y a qué precio.
Unos usan los trades reales del almacén cuando la moneda lo tiene; otros lo estiman con las velas.

[marcas]
1. **Botón VP:** ajustes del Volume Profile de esta moneda. Solo sale con Volume Profile encendido.
2. **Botón VP fijo:** la lista de perfiles de rango fijo.
3. **Volume Profile** a la derecha del precio: barras por precio, área de valor, POC y líneas VAH y VAL.
4. **Panel Volume Delta.**
5. **Panel CVD.**

## Volume Delta

Una barra por vela: arriba lo comprado, abajo lo vendido.

- **Con trades reales:** si el almacén tiene todas las velas pedidas, la barra es el delta real (compras agresivas menos ventas agresivas). El título dice «Delta de volumen · trades reales» (con Nítido) o «Volume Delta (trades reales)».
- **Sin ellos:** la vela verde cuenta todo su volumen como compra y la roja como venta; un doji, cero. El título dice «· tiempo real» o «(Real-time)».
- Encendido de fábrica. No tiene ajustes.

## CVD

La suma del delta vela a vela, que vuelve a cero cada **100 velas**. El título lo dice: «CVD (Real-time, Reset cada 100)».

- Siempre **estimado** con el color de la vela, aunque la moneda tenga almacén.
- Apagado de fábrica. No tiene ajustes en la lista.

> [cuidado] El CVD de este panel no es el delta real. Para el delta real mira Volume Delta con almacén o la tabla de la vela de [Elementos OF](pagina:app1.of-elementos).

## Volume Profile (dinámico)

El perfil de las velas **a la vista**: cambia al mover o acercar el gráfico.

- **POC:** el precio con más volumen. **Área de valor:** el 70% del volumen alrededor del POC; sus bordes son **VAH** y **VAL**.
- Siempre estimado: el volumen de cada vela se reparte entre su mínimo y su máximo.

1. **Modo:** Dynamic (las velas a la vista) o Fixed (un rango de fechas). Con Fixed salen «Fecha inicio», «Fecha final», «Aplicar a todas las monedas» y **Aplicar Rango**.
2. **Posición** (Izquierda, Centro o Derecha) y **Ancho** (20% a 80%).
3. **Las casillas:** Gradiente, Mostrar Labels, «Ocultar cuando hay Fixed Ranges activos», Detectar Clusters (con su Threshold de 1.2x a 3x) y Labels de Volumen.
4. **▶ Avanzado:** Niveles (50 a 200) y Value Area (50% a 90%), más los colores.

Valores de fábrica: Dynamic, a la derecha, ancho 50%, 100 niveles, área de valor 70%, gradiente y etiquetas encendidos, clusters apagados (1.5x).

Errores del modo Fixed: «Por favor selecciona fecha de inicio y fecha final» y «La fecha de inicio debe ser anterior a la fecha final».

## VP fijo (perfiles de rango fijo)

Un perfil que no se mueve, sobre un tramo que tú eliges. Puedes tener varios a la vez.

[marcas app1-ind-volumen-fijo.png]
1. **«VP Fixed Ranges (BTCUSDT)»:** la lista de los perfiles de la moneda, cada uno con su casilla para activarlo, su ajuste y su ✕.
2. **«+ Nuevo Rango»:** abre «Nuevo VP Fixed Range».

### Crear un perfil fijo

1. Pulsa **VP fijo** arriba a la derecha del gráfico.
2. Pulsa **+ Nuevo Rango**.
3. Elige una de dos:
   - **Desde un rectángulo:** «+ Dibujar» (o «Dibujar Rectangulo en el Chart») y dibuja la caja sobre las velas; o **Seleccionar** uno ya dibujado y **Usar**. Un rectángulo que ya tiene perfil dice «Creado».
   - **Por fechas:** «Fecha inicio», «Fecha final» y **Crear Perfil**.
4. Para cambiar sus niveles o colores, pulsa el ajuste del perfil: «Configuracion Range N», con **Aplicar Cambios**.

Valores de fábrica de un perfil fijo: **400 niveles** (de 50 a 1000, de a 10), área de valor 70%, histograma 25% del ancho del rango, gradiente encendido, clusters apagados.

- **Volumen real:** si el almacén cubre el 99% de los minutos del rango, el perfil usa los trades reales y la etiqueta del POC dice «· real». Si no, reparte el volumen de cada vela.
- **Sin futuro:** un rango que termina después de la hora simulada se calcula solo hasta la última vela conocida y crece al avanzar.
- Para borrar uno: ✕ y confirma «Eliminar Range N?».

## VP Periodic

Un perfil por sesión, dibujado dentro de cada sesión.

- **Ajustes** («VP Periodic - BTCUSDT»): Duración de cada perfil (4 horas, 8 horas, 12 horas, **1 día** o 1 semana), Filas del perfil (**50**, de 10 a 200), Área de valor (**70%**, de 50 a 95), Ancho del perfil (**30%** de la sesión, de 5 a 100) y las casillas POC, VAH y VAL, Precio del POC.
- Las sesiones empiezan en hora UTC; la semana, el lunes.
- Usa el volumen real cuando el almacén cubre el 99% de los minutos de la sesión; si no, el estimado.

> [cuidado] Medido en BTC 15m, fase 1: los niveles del perfil por sesión (entrar en el valor, aceptación, fallo y extremo) no dieron ventaja contra un perfil desplazado al azar. El perfil es una ayuda de lectura, no una señal validada.

## Errores comunes

- **Esperar que el CVD use los trades reales:** no los usa.
- **El Volume Profile cambia al mover el gráfico:** es el modo Dynamic. Para uno quieto usa Fixed o un VP fijo.
- **Un perfil fijo no dice «real»:** el almacén no cubre todo el rango. Ver [El almacén de trades](pagina:app1.datos-orderflow).

## Cómo funciona por dentro

- Volume Delta pide el delta real a Order Flow (`realDeltas`) y lo usa solo si llegan todas las velas pedidas.
- El VP fijo pide `/api/orderflow/profile` con `known_until` (la hora simulada). Los perfiles se guardan en `fixedRangeProfiles` del navegador.
- VP Periodic guarda sus ajustes en `vp_periodic_settings_<símbolo>`.
- Los ajustes del Volume Profile dinámico van con la sesión (`vpConfig` de cada marco).

[ficha]
- Volume Delta: real con almacén; si no, por el color de la vela.
- CVD: siempre estimado, vuelve a cero cada 100 velas.
- Volume Profile: 100 niveles, 70%, las velas a la vista.
- VP fijo: 400 niveles; «· real» si el almacén cubre el rango.
- VP Periodic: 1 día, 50 filas, sesiones en UTC.
