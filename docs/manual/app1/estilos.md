---
id: app1.estilos
app: app1
pantalla: app1:manual/estilos
tipo: referencia
titulo: Estilo y colores
capitulo: 06 · Estilos
orden: 1
actualizado: 2026-12-04
captura: app1-estilos.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/ThemeSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/uiTheme.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/useUiTheme.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/theme_nitido.css
---

Cambia el aspecto de toda la app: letra, ejes, footprint y colores. Solo cambia lo que se ve: indicadores, órdenes y resultados son los mismos con cualquier estilo.

[marcas]
1. **Nítido** (el de fábrica): una sola letra, color solo en los datos, ejes con números redondos y footprint graduado por volumen. Sus colores no cambian.
2. **Oscuro:** el mismo dibujo con fondo, lienzo y barras oscuros. Sus colores se cambian abajo.
3. **Personalizado:** parte de Nítido y guarda los colores que cambies. Nítido queda como está.
4. **Muhammad:** el dibujo de Nítido con colores del arte islámico. Sus colores se cambian abajo.
5. **Clásico:** el aspecto anterior de App 1, sin ningún cambio.
6. **La nota de Nítido:** «Los colores de Nítido son fijos. Para cambiar colores elige Oscuro, Personalizado o Muhammad: cada uno guarda lo que cambies.»
7. **Los 21 colores,** en seis grupos. Con Nítido quedan grises.
8. **«Volver a los colores de …»:** deshace todos los cambios del estilo activo.

## Cambiar de estilo

1. Pulsa **Estilo** en el encabezado (🎨 con el estilo Clásico).
2. Elige uno de los cinco. El cambio se ve al instante y queda guardado.
3. Pulsa **«Listo»** o Esc para cerrar.

## Cambiar un color

1. Elige **Oscuro**, **Personalizado** o **Muhammad**.
2. Pulsa el cuadro de color que quieras y elige el nuevo. Se ve al instante.
3. Si dice **«casi no se ve sobre el fondo»**, ese color se pierde en el gráfico: elige uno más contrastado.
4. Para volver un solo color: su flecha **«Volver al color de …»**. Para todos: **«Volver a los colores de … (N cambiados)»**.

[marcas app1-estilos-oscuro.png]
1. **Un color:** su cuadro, y a la derecha su nombre.
2. **«Volver a los colores de Oscuro»:** con la cuenta de los cambiados.
3. **«Listo»:** cierra. Lo cambiado ya quedó guardado.

## Los seis grupos de colores

- **Velas y volumen:** Sube, Baja.
- **Footprint:** Compra, Venta, POC, Perfil de la vela.
- **Perfil de volumen:** Área de valor, Fuera del área, Línea del POC, Clusters.
- **Gráfico:** Fondo, Rejilla, Cruz, Etiquetas de la cruz.
- **Interfaz:** Barras, Acento, Texto, Texto secundario.
- **Paneles:** Interés abierto sube, Interés abierto baja, Divergencia.

## Qué cambia con los estilos nuevos

Nítido, Oscuro, Personalizado y Muhammad dibujan igual; solo cambian los colores:

- **Letra:** Segoe UI en la interfaz y en el gráfico.
- **Ejes:** precios redondos y horas redondas en hora de Colombia, con el día en negrita al cambiar.
- **Leyenda:** apertura, máximo, mínimo, cierre, cambio y volumen de la vela bajo la cruz.
- **Último precio:** etiqueta en el eje del color de la vela.
- **Footprint graduado:** cada celda más intensa con más volumen, desequilibrios en negrita, stacked como barra fina.
- **Íconos de línea** en lugar de emojis, y la barra de dibujo con nombres.

## Errores comunes

- **No puedo cambiar un color:** el estilo activo es Nítido o Clásico. Elige Oscuro, Personalizado o Muhammad.
- **Algo no se ve con Oscuro:** baja el contraste de ese color o vuelve a su valor con su flecha.
- **El 2.º gráfico sigue con el estilo anterior:** recarga su pestaña.
- **Otro navegador u otra PC muestra Nítido:** el estilo vive en el navegador, no en el disco.

## Cómo funciona por dentro

- `uiTheme.js` guarda el estilo en `localStorage` (`ui_theme`) y, de cada estilo que se puede cambiar, solo los colores distintos a su paleta: `ui_theme_colors` (Personalizado), `ui_theme_colors_oscuro` y `ui_theme_colors_muhammad`.
- Personalizado vuelve a los colores de Nítido; Oscuro y Muhammad, a los suyos.
- El aviso de contraste sale con menos de 1.8:1 contra el fondo en los colores de datos. Los textos sobre colores (los de las cifras del footprint, por ejemplo) se oscurecen solos para leerse.
- Las capturas de este manual se toman con Nítido.

[ficha]
- Estilo: Nítido (fijo), Oscuro, Personalizado, Muhammad, Clásico.
- Los colores se cambian solo en Oscuro, Personalizado y Muhammad.
- «Volver a los colores de …» deshace todo.
- Vive en el navegador: otro navegador abre con Nítido.
