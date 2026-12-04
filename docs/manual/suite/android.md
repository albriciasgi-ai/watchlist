---
id: suite.android
app: suite
pantalla: suite:bot/config
tipo: referencia
titulo: La app Android y los celulares
capitulo: 10 · App Android
orden: 1
actualizado: 2026-12-04
captura: suite-celulares.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/MobileDevices.jsx
  - 12.AltagraciaTradingSuite/server/mobile_gate.py
  - 12.AltagraciaTradingSuite/server/mobile_devices.py
  - 12.AltagraciaTradingSuite/server/mobile_events.py
  - 13.AltagraciaMobile/src/screens/Settings.jsx
---

La app Android (carpeta `13.AltagraciaMobile`) sigue los trades del bot desde el celular: posiciones, trades con sus capturas y avisos. **Solo lee**: no puede abrir, cerrar ni mover nada. Entra a la suite por una puerta aparte, con Tailscale, y se empareja en **Bot › Configuración › Celulares**.

[marcas]
1. **La puerta móvil:** apagada (con lo que hay que hacer) o «Puerta móvil en … · escuchando · avisos push: …».
2. **Nombre del celular.**
3. **Emparejar celular…**
4. **Enviar aviso de prueba.**

Con celulares emparejados, una tabla los lista: nombre, estado (activo, o pendiente con su vencimiento), cuándo se emparejó, la última vez, si tiene avisos, y **Revocar…**.

> [nota] «El celular solo lee: posiciones, trades, capturas y avisos. Las claves de Bybit nunca salen de este PC.»

## Encender la puerta móvil

Viene apagada de fábrica. Sin ella, la pantalla dice: «La puerta móvil está apagada. Para encenderla, pon en config/suite.json la dirección por la que entra el celular (la IP de Tailscale de este PC): "mobile_host": "100.x.y.z" y reinicia la suite.»

1. Ten Tailscale conectado en el PC y en el celular.
2. En `config/suite.json`, pon `"mobile_host"` con la IP de Tailscale del PC.
3. Reinicia la suite (bandeja › Reiniciar).
4. La sección dice «Puerta móvil en 100.x.y.z:13002 · escuchando».

Para los avisos push hacen falta, además, la cuenta de servicio de Firebase en `config/suite.json` (`mobile_fcm_credentials`) y el archivo `google-services.json` dentro de la app.

## Emparejar un celular

1. Escribe un nombre (ej: Mi Pixel) y pulsa **Emparejar celular…**. Sale un código QR.
2. En la app: **Ajustes › Suite › Escanear el código** (o pega su contenido y **Emparejar**).
3. Con Tailscale conectado en el celular, queda emparejado y la tarjeta del QR se cierra sola. Sale «Celular "…" emparejado».

> [cuidado] El QR «Vence a los 10 minutos y se muestra una sola vez. Trae el secreto del celular: no lo fotografíes ni lo compartas.» Si se pierde, se revoca y se empareja de nuevo.

## Revocar un celular

1. En su fila, **Revocar…**.
2. Confirma: «Deja de entrar al instante.» «Para volver a usarlo hay que emparejarlo de nuevo.»

Hazlo si pierdes el celular o si el QR se vio de más.

## Lo que muestra la app

- **Inicio:** la cuenta activa (DEMO o REAL), si está en pausa, el P&L abierto, posiciones sin stop, el resumen de 30 días (cerrados, acierto, P&L neto, R promedio) y los últimos avisos. Si el bot no responde: «El bot no responde a la suite.»
- **Posiciones:** una tarjeta por posición con P&L y ROI, tamaño, entrada, marca, stop y objetivo con lo que se perdería o ganaría, liquidación, «Al SL», «Al TP». Sin stop: **SIN STOP**.
- **Trades:** el journal de 30 días; el detalle trae la decisión (nota y lo elegido, numerado) y las capturas. Un toque las abre a tamaño real.
- **Avisos:** cuando el bot abre o cierra una posición, un aviso crítico (posición sin stop, orden sin resultado conocido), pausa o reanudación, y si el bot dejó de responder o volvió. Un toque abre su trade.
- **Ajustes:** el emparejamiento, los avisos y el modo directo.

La app lee el resumen y las posiciones cada 5 s, y los trades y avisos cada 30 s.

## Con el PC apagado: el modo directo

- La app distingue «Sin conexión con la suite (PC apagado o Tailscale sin conectar).» y lee las posiciones **directo de Bybit**.
- Necesita una clave de Bybit creada **solo con permiso de lectura**, guardada en el celular: «no puede operar ni retirar. Nunca pongas aquí las claves del bot.»
- Las capturas y el journal viven en el PC: sin la suite, «Las capturas viven en el PC: se ven con la suite conectada.»

> [dinero] Una clave con permiso de operar en el celular expondría tu cuenta si lo pierdes. Usa siempre una clave de solo lectura, distinta de la del bot.

## Errores comunes

- **«Emparejar celular…» está gris:** la puerta móvil está apagada o falta el nombre.
- **El QR venció:** pasaron 10 minutos; empareja de nuevo.
- **La app no se conecta:** Tailscale apagado en el celular o en el PC, o la suite cerrada. Ver [La app Android no se conecta](diagnostico:suite.android).
- **«Enviar aviso de prueba» gris:** ningún celular tiene los avisos encendidos.

## Cómo funciona por dentro

- La puerta móvil es otra aplicación en su propio puerto (`mobile_port`, 13002 de fábrica), solo en la dirección de `mobile_host`. El servidor (13000) y el bot (5000) siguen cerrados en 127.0.0.1.
- Cada pedido del celular va firmado (HMAC-SHA256 con el secreto del QR, la hora a ±90 s y un número que no se acepta dos veces): un pedido capturado no se puede repetir ni cambiar.
- No hay rutas de claves, configuración ni órdenes. Cerrar una posición desde el celular llegará en la fase 3.
- El vigilante lee el bot cada 5 s y guarda los eventos en `data/mobile/events.jsonl`; con celulares con avisos, los manda por Firebase.
- El APK se arma con Android Studio (pasos en `13.AltagraciaMobile/CLAUDE.md`). Al 21/11 la app solo se había probado en el navegador, contra una puerta de demostración.

[ficha]
- Encender: `"mobile_host"` = IP de Tailscale en `config/suite.json` y reiniciar.
- Emparejar: nombre → QR (10 min, una sola vez) → escanear.
- Solo lee: nada se opera desde el celular.
- Perdido: Revocar.
- Modo directo: clave de Bybit solo de lectura, nunca la del bot.
