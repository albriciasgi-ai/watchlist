---
id: app1.tut-orderflow-moneda
app: app1
pantalla: app1:inicio/datos-orderflow
tipo: tutorial
titulo: Descargar una moneda y armar su almacén de order flow
capitulo: 12 · Tutoriales
orden: 5
duracion: 15 minutos (más lo que tarde la descarga)
actualizado: 2026-12-04
archivos:
  - PanelOrderFlow/panel.pyw
  - PanelOrderFlow/LEEME.md
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/footprint_store.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/main.py
---

De una moneda sin datos de trades a sus footprints en la simulación manual y sus fases en el backtesting global. Al terminar la moneda tendrá su almacén (por minuto y precio) y App 1 la verá sin reiniciar.

> [nota] El **Panel Order Flow** es un programa aparte (una ventana de Windows), no una pantalla de App 1: los pasos 1 a 3 no tienen captura. Lo que se ve dentro de App 1 sí.

## Paso 1 · Abre el panel

Doble clic en el ícono **Panel Order Flow** del escritorio (tres velas), o en `Abrir panel.bat` o `panel.pyw` de la carpeta `PanelOrderFlow`. Queda en la pestaña **Descargas de Bybit**.

**Deberías ver:** el cuadro **Ahora**, la tabla **Monedas** (Días bajados, Faltan, Del → al, Almacén App 1…) y **Moneda elegida** con sus botones.

**Si no lo ves:** «El panel ya está abierto en otra ventana.»: búscalo en la barra de tareas. Ver [El Panel Order Flow y el almacén de trades](pagina:app1.datos-orderflow).

**Por qué importa:** cerrar la ventana no detiene ninguna descarga; abrirla dos veces tampoco las duplica.

## Paso 2 · Baja los trades

1. En **Moneda:** escribe el nombre como en Bybit, por ejemplo `SOLUSDT` (o elígela en la tabla).
2. **Desde (opcional):** vacío baja todo lo que publica Bybit; con una fecha (AAAA-MM-DD), solo desde ese día.
3. Marca **Armar el almacén de App 1 al terminar**.
4. Pulsa **Descargar ahora**.

**Deberías ver:** «Consultando … en Bybit…» y, en la tabla, los **Días bajados** subiendo del día más nuevo al más viejo.

**Si no lo ves:** «Bybit no publica trades diarios de … Revisa el nombre.»; «Ya se está bajando … Detenla o agrega … a la cola.»; con la cola activa, **Descargar ahora** queda apagado.

**Por qué importa:** los trades diarios pesan mucho: una moneda entera puede tardar horas. **Pausar** y **Velocidad máxima** dejan usar internet mientras baja.

## Paso 3 · Arma el almacén de App 1

Si no marcaste la casilla, al terminar elige la moneda y pulsa **Armar almacén de App 1**.

**Deberías ver:** «Armando el almacén de App 1 para …. App 1 verá los días nuevos sin reiniciar.» y la columna **Almacén App 1** con sus días.

**Si no lo ves:** un error al armar sale en la pestaña **Errores y días para revisar** de la moneda.

**Por qué importa:** bajar solo deja los `.tape`. Sin armar el almacén, App 1 no ve nada.

## Paso 4 · Ábrela en la simulación manual

[marcas app1-iniciar.png]
1. **Símbolo:** la moneda nueva.
4. **«Inicializar Backtesting».**

En App 1, **Simulación manual**, escribe la moneda y pulsa **«Inicializar Backtesting»** con una fecha que caiga dentro de los días bajados.

**Deberías ver:** la simulación abierta en pausa. La primera vez tarda 1 o 2 minutos: baja las velas de 5 marcos.

**Si no lo ves:** «❌ Fecha muy antigua…» o «❌ Fecha muy reciente…»: elige otra fecha. Ver [Iniciar una simulación](pagina:app1.iniciar).

**Por qué importa:** esta descarga de velas también guarda la copia que usa el backtesting global: desde ahí la moneda sale entre «las de siempre».

## Paso 5 · Mira sus footprints

[marcas app1-of-footprints.png]
1. **Indicadores:** enciende **Order Flow**.
3. **Zoom de 1 día.**
4. **Los footprints.**

En **Indicadores** marca **Order Flow** y acerca el zoom hasta que las velas pasen de 16 px.

**Deberías ver:** las celdas de compra y venta en lugar de la vela, cortadas en la hora simulada.

**Si no lo ves:** «Order Flow: no se pudo leer el almacén de trades», o nada en una fecha fuera de los días bajados. Ver [No veo los footprints](diagnostico:app1.footprints).

**Por qué importa:** si se ven los footprints, el almacén está bien armado. Los Elementos OF y los bloques de order flow de la cocina leen el mismo almacén.

## Paso 6 · Ábrela en el backtesting global

[marcas app1-inicio-global.png]
1. **«Abrir backtesting global de …»** con la moneda.

En el menú de inicio elige **Backtesting global**, escribe la moneda y pulsa el botón.

**Deberías ver:** la moneda arriba a la izquierda y sus tres fases.

**Si no lo ves:** si la moneda no sale en la lista, haz antes el paso 4. Ver [Algo nuevo no aparece o la página se queda «Cargando…»](diagnostico:app1.backend-viejo).

**Por qué importa:** desde aquí la moneda sirve para probar estrategias con order flow, no solo con velas.

## Paso 7 · Revisa qué fases cubre

[marcas app1-global-fases-almacen.png]
1. **La moneda.**
2. **Fase 1.**
3. **Fase 2.**
4. **Fase 3.**

Mira las tres tarjetas de fase.

**Deberías ver:** cada fase con sus fechas. La fase 1 empieza en el primer día del almacén más 31 días de calentamiento.

**Si no lo ves:** una fase gris dice «El almacén de trades no cubre esta fase»: tiene menos de 30 días de datos. Baja días más viejos con **Desde** en el panel. Ver [El backtesting global no deja correr una fase](diagnostico:app1.fase-bloqueada).

**Por qué importa:** con menos de **60 días** de almacén la moneda cuenta como «sin almacén»: solo corre los elementos hechos con velas, y los de order flow salen apagados.

[ficha]
- Panel Order Flow: Descargar ahora, con «Armar el almacén de App 1 al terminar».
- Bajar no basta: hace falta el almacén.
- Una simulación manual de la moneda la pone en el backtesting global.
- Menos de 60 días de almacén = solo velas.
