---
id: app1.observador
app: app1
pantalla: app1:manual/observador
tipo: referencia
titulo: El Observador y el registro de cada orden
capitulo: 07 · Observador y journal
orden: 1
actualizado: 2026-12-04
captura: app1-observador.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ObserverPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ObserverReading.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ObserverReport.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TradeImages.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/observer.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/observer.py
---

El journal de App 1. Guarda cada orden que mandas, con lo que había en pantalla y lo que leía la regla del laboratorio en ese minuto. Esa lectura queda **oculta hasta que la orden termina**, para que no influya en tu decisión.

[marcas]
1. **Observador:** la pestaña. Entre paréntesis, las órdenes terminadas que no has mirado.
2. **«Ventana aparte»:** para leerlo con más espacio, por ejemplo en la otra pantalla.
3. **«Probador de reglas»:** abre el backtesting global en otra ventana.
4. **«Ver informe»:** todo lo registrado, con filtros.
5. **Las órdenes:** lado, tipo y entrada, estado (Pendiente, Abierta, Cerrada, Cancelada) y el resultado en R. Un clic la abre.

## Qué se guarda solo, sin llenar nada

Al pulsar comprar o vender, la orden queda registrada con:

- **Los hechos:** símbolo, marco, hora simulada, precio, tipo, lado, entrada, stop, objetivo, cantidad, notas, cuenta, si la fecha estaba oculta y si la hiciste tras retroceder.
- **Los indicadores encendidos** y los perfiles de rango fijo que había.
- **Tus dibujos** de las últimas 100 velas: líneas, rectángulos y Fibonacci.
- **Los niveles elegidos** con su papel y su nota. Ver [Niveles con papel](pagina:app1.niveles).
- **Tres imágenes:** la **Decisión** (al crear una Limit o Stop), la **Apertura** (al llenarse) y el **Cierre** (10 velas después de cerrar, para ver qué pasó después).
- **Las medidas** de la vela de 15m cerrada al decidir y al llenarse: contexto, volumen, Volumen de Respuesta, volatilidad, FVG, perfil, OI, delta, hora y, desde el 13/11/2026, el libro de órdenes grabado por la Suite.

## Leer una orden terminada

1. Al cerrarse una orden sale abajo un aviso: **«Trade #N cerrado (+$…). Ver qué leyó la regla»**. Púlsalo, o abre la pestaña **Observador**.
2. Abre la orden. Arriba: fecha (o «Día N»), marco y, si toca, «· hecha tras retroceder». Debajo, tus motivos y tu nota.
3. **Las imágenes:** Decisión, Apertura y Cierre. Un clic las abre grandes, junto a las medidas, con los números de los niveles elegidos encima.
4. **El resultado:** Resultado, Lo mejor y Lo peor (en R), En el trade y Espera.
5. **Las referencias:** cada nivel elegido, su papel, su precio y a cuántos ATR de la entrada («detrás» o «delante»).
6. **«Medidas de la orden»:** la tabla «Al decidir» y «Al llenarse». «Cada columna lee la última vela de 15m cerrada a esa hora.»
7. **Tú contra la regla:** por bloque (Movimiento, Zona, Open Interest, Volumen), lo que marcaste, lo que leía la regla y si **Coincide**.
8. **«Agregar motivos (opcional)»:** contexto de 4h y 1h (Alcista, Bajista, Rango) y motivos: Movimiento con volumen, Nivel de perfil, FVG, Soporte o resistencia, OI creciendo, Footprint, Delta.
9. **«Ver en el gráfico»:** lleva el gráfico a la orden y dibuja su entrada, stop y objetivo, sin mover la hora.

> [nota] Mientras la orden sigue viva dice «Las medidas y la lectura de la regla quedan ocultas hasta que la orden termine.». Si terminó después de la hora simulada (por ejemplo, tras retroceder): «Esta orden terminó después de la hora simulada: su resultado queda oculto.» y **«Ver igual»**.

## El informe

[marcas app1-observador-informe.png]
1. **Qué órdenes:** «Todas las órdenes», «Solo con fecha oculta» o «Solo con fecha visible». Con varias cuentas, otro filtro por cuenta.
2. **«Incluir órdenes hechas tras retroceder»:** de fábrica quedan fuera.
3. **El resumen:** Órdenes, Cerradas, Acierto con su intervalo al 95 % y R promedio neto de costos.
4. **«Descargar registro (CSV)»:** todo el registro de la moneda, para abrirlo en Excel.

Debajo vienen, cuando hay datos: Tú y la regla, Cuánto sigues cada parte de la regla, Entradas cerca de una zona, Tus mejores órdenes contra las peores, Tus marcas, Tus trades por setup, Tú contra el lector VPA y Lo que leía la regla.

> [cuidado] «Muestra pequeña: con menos de 30 órdenes cerradas estas diferencias pueden ser azar. Sirven para ver hábitos, no para concluir.» Nada del informe está validado contra el azar por sí solo: para eso, prueba la idea en el backtesting global.

## Los avisos

- **«Preparando las medidas de este símbolo. Tarda cerca de un minuto.»:** la primera vez de una moneda. El panel vuelve a preguntar cada 5 segundos.
- **«Esta fecha queda fuera de las velas guardadas.»** y **«Este símbolo todavía no tiene velas guardadas.»:** sin velas para medir.
- **«Sin lectura: esa fecha todavía no tiene trades descargados.»:** la regla necesita los trades de ese día.
- **«No se pudo guardar el último evento: …»** o **«No se pudo leer el registro: …»:** el backend no respondió. Mira su ventana. Ver [Algo nuevo no aparece](diagnostico:app1.backend-viejo).
- **Imagen «Oculta: es de otra sesión y mostraría la fecha»** u **«Oculta: muestra velas posteriores a la hora simulada»:** con «Ver igual» se muestra de todos modos.
- **«Ver en el gráfico»** puede responder «Esta orden es de ETHUSDT: abre ese símbolo para verla.», «Con fecha oculta no se muestran órdenes de otras sesiones…» o que la simulación todavía no llegó a su fecha.

## Errores comunes

- **Buscar el resultado de la regla antes de cerrar:** no sale, a propósito.
- **Mirar una imagen con «Ver igual» en una práctica con fecha oculta:** te muestra la época o el futuro. Esa práctica ya no es a ciegas.
- **Muchas órdenes tras retroceder:** no cuentan en el informe salvo que marques la casilla. Es para no premiar lo que ya viste.

## Cómo funciona por dentro

- El registro es `OrderFlowData/observer/journal.jsonl` (la variable `ORDERFLOW_OBSERVER` cambia la carpeta). Una línea por evento: `order`, `fill`, `close`, `cancel`, `marks` y `blind`. Solo se agregan líneas; borrar una sesión no borra su registro.
- El backend (`observer.py`) nunca devuelve la lectura mientras la orden sigue viva: solo la agrega a órdenes cerradas o canceladas.
- Las medidas salen de una tabla por moneda (`OrderFlowData/observer/measures/<símbolo>.npz`), siempre con el mismo cálculo, sin importar qué indicadores tenías encendidos.
- El informe compara cada condición con y sin ella: acierto y R neto de costos (necesita stop). El intervalo del acierto es de Wilson al 95 %.
- Las imágenes se guardan en `backend/screenshots/sessions`. Las órdenes de las estrategias de la cocina también se registran, en su cuenta.

[ficha]
- Cada orden se registra sola: dibujos, niveles, medidas e imágenes.
- La lectura de la regla sale solo al terminar la orden.
- Imágenes: Decisión, Apertura y Cierre (10 velas después).
- Menos de 30 cerradas: el informe solo describe hábitos.
