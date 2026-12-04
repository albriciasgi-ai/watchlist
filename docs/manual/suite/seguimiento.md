---
id: suite.seguimiento
app: suite
pantalla: suite:seguimiento
tipo: referencia
titulo: El seguimiento del scanner
capitulo: 03 · Watchlist y scanner
orden: 4
actualizado: 2026-12-04
captura: suite-seguimiento.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/FollowView.jsx
  - 12.AltagraciaTradingSuite/server/scan_follow.py
---

Qué pasó después de cada hallazgo del scanner: si la moneda se movió de verdad, hacia dónde, y qué se estaba encendiendo antes. Se compara siempre con un control al azar. Se abre con **Más › Seguimiento del scanner** o con «Seguimiento» en el panel del scanner. Nunca envía nada.

[marcas]
1. **Hallazgos e Informe:** las dos vistas.
2. **Cuatro recuadros:** el estado, los abiertos (24 h), los medidos (14 días) y desde cuándo.
3. **Filtros:** Hallazgos o Control, los días (1, 3, 7 o 14), la lista y «Solo en vivo» o «Solo del arranque».

También:

- **La tabla:** un hallazgo por fila, con su movimiento, su carrera y lo que estaba encendido.

## Qué es un hallazgo

- Una moneda que **entra a En juego, Tendencia o Rápidos sin estar en ninguna**. Volver antes de 2 h es el mismo hallazgo.
- **El control:** en cada vuelta del scanner, 2 candidatas al azar que no entraron a ninguna lista. Sirve para saber si los hallazgos se mueven más que una moneda cualquiera.
- **Del arranque:** las que ya estaban en una lista cuando el scanner empezó a mirar. «Ya venían moviéndose»: su hora no es la del hallazgo.
- Cada uno se mide a las **24 h y 10 min**, con la historia pública de Bybit. Si la suite estuvo cerrada, se mide al abrirla y da lo mismo.

## Leer la tabla

- **Lado:** hacia dónde se movía al entrar.
- **Movimiento de 3 ATR:** la primera vez que se alejó 3 ATR de 1 h del precio del hallazgo, y si siguió o giró.
- **Carrera a 2 ATR:** si llegó antes a 2 ATR a favor del lado o en contra.
- **4 h a favor / en contra:** lo máximo a favor y en contra en 4 h, en ATR.
- **Cierre de 24 h:** dónde quedó, a favor del lado, en ATR.
- **Al hallazgo:** los elementos del probador de App 1 encendidos en la hora antes (+ a favor, − en contra).
- **Volumen** relativo y **Costo** en R.

## Mirar un hallazgo

1. **El gráfico de sus 48 h:** el precio en ATR desde el hallazgo, el volumen, el OI, las cuentas en largo y BTC.
2. **Al hallazgo:** sus variables en ese momento.
3. **Elementos de la hora antes a las 4 h después:** cuándo, cuál, en qué marco y hacia dónde.
4. **Abrir en el gráfico:** en otra pestaña, en 15 min, como las monedas del scanner.

1. Haz clic en su fila. Mientras se mide: «Midiendo el hallazgo con la historia de Bybit…».
2. Pasa el mouse sobre el gráfico para leer cada momento.
3. **Abrir en el gráfico** o **Cerrar**.

## El informe

[marcas suite-seguimiento-informe.png]
1. **Días** (7 a 90) y **Sumar los del arranque.**
2. **Qué pasó en 24 h:** cada grupo (hallazgos y control): cuántos se movieron 3 ATR, cuántos siguieron y en cuánto tiempo.
3. **Los ocho cortes del plan:** cuántos siguen la carrera a 2 ATR con el corte y sin él, en hallazgos y en control.
4. **Elementos al hallazgo** y **Antes del movimiento importante.**

> [cuidado] El informe cuenta cuántas pruebas pasan de ±2 errores estándar y cuántas pasarían por azar: «Con muchas pruebas, alguna pasa sola.» Compara siempre contra el control: si los hallazgos no se separan del control, el scanner no está diciendo nada. No es una regla validada.

## Errores comunes

- **«Todavía ninguno.»:** ninguna moneda entró a una lista desde que se sigue, o el scanner está apagado.
- **«Apagado en este servidor (SUITE_FOLLOW=0 o SUITE_SCANNER=0)»:** se apagó con una variable al arrancar.
- **Una fila con error:** al pasar el mouse dice por qué. Los que Bybit no pudo dar cuentan como «sin datos de Bybit» en el informe.

## Cómo funciona por dentro

- `server/scan_follow.py` lee lo que el scanner anota en `data/scanner` y guarda lo suyo en `data/scanner/follow` (episodes, index y closed, por día).
- Pide a Bybit de 24 h antes a 24 h después: velas, OI, cuentas en largo y prima del funding de 5 min, y velas de 15 min de 35 días para los elementos.
- Los elementos son los de velas del probador de App 1, en 15 min y 1 h.
- Rutas: `/api/follow/status`, `/api/follow/episodes`, `/api/follow/episode/{id}`, `/api/follow/report`.

[ficha]
- Hallazgo: entra a una lista sin estar en ninguna.
- Control: 2 al azar por vuelta, fuera de las listas.
- Se mide a las 24 h y 10 min, en ATR de 1 h.
- Todo se lee contra el control.
- Nunca envía ni graba en vivo.
