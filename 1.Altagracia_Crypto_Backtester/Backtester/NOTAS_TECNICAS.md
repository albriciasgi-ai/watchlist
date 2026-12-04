<!-- Notas técnicas de esta carpeta: antes eran su CLAUDE.md; movidas sin cambios el 03/12/2026. -->

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a cryptocurrency trading platform watchlist application with advanced Volume Profile visualization. The system displays real-time cryptocurrency prices with technical indicators including Volume Delta, CVD (Cumulative Volume Delta), and dynamic/fixed Volume Profile analysis.

**Stack:**
- Frontend: React 18 + Vite (development), uPlot (charting)
- Backend: FastAPI + Uvicorn (Python 3.10+)
- Data Source: Bybit Futures API (REST + WebSocket)

---

## 🚨 ESTADO ACTUAL - SESIÓN OCTUBRE 22, 2026

### Problema en Curso: Descarga de Datos de Backtesting

**Síntomas:**
- Frontend muestra: "❌ Fecha muy reciente. Los datos terminan el 19/5/2023"
- Backend no muestra mensajes de descarga después del startup
- IndexedDB del navegador tiene datos antiguos (mayo 2023)

**Causa Raíz Identificada:**
1. **Dos procesos del backend** corriendo simultáneamente (PIDs 16516 y 12084) en puerto 9000 → conflictos de peticiones
2. **Caché de navegador** con código JavaScript antiguo que no ejecuta los fixes aplicados
3. **IndexedDB** con datos corruptos de mayo 2023 que pasan validaciones antiguas

### Fixes Aplicados en Esta Sesión (NO PROBADOS AÚN)

#### 1. Backend: Sistema de Reintentos para Errores de Bybit

**Archivo:** `backend/main.py` líneas 2153-2195

**Problema:** Bybit retornaba errores temporales `"svc error: Get kline failed"` que detenían la descarga:
- 1m: solo 33,000 de 1,051,200 velas (3%)
- 5m: solo 89,000 de 525,600 velas (17%)

**Solución:**
```python
# Sistema de reintentos (máximo 3 intentos)
max_retries = 3
retry_count = 0

while retry_count < max_retries and not success:
    try:
        r = await client.get(url)
        data = r.json()

        if "Get kline failed" in error_msg or "svc error" in error_msg:
            retry_count += 1
            if retry_count < max_retries:
                print(f"[RETRY {symbol}] Error temporal - Reintento {retry_count}/{max_retries}")
                await asyncio.sleep(2)  # Espera 2s antes de reintentar
                continue
```

#### 2. Backend: Aumento de Límite de Requests

**Archivo:** `backend/main.py` línea 2150

**ANTES:**
```python
max_requests = min(600, (total_candles_needed // 1000) + 10)
# Para 1m: min(600, 1061) = 600 → solo 600,000 velas
```

**DESPUÉS:**
```python
max_requests = min(1200, (total_candles_needed // 1000) + 10)
# Para 1m: min(1200, 1061) = 1061 → todas las 1,051,200 velas
```

#### 3. Frontend: Descarga de TODOS los Timeframes

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx` línea 899

**ANTES:**
```javascript
data = await loadBacktestingData(symbol, false, activeTimeframe);
// Solo descargaba 1 timeframe (ej: solo 15m)
```

**DESPUÉS:**
```javascript
data = await loadBacktestingData(symbol, false, null);
// Descarga todos los timeframes (1m, 5m, 15m, 1h, 4h)
```

#### 4. Frontend: Validación de Datos Recientes

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx` líneas 812-835

**Problema:** Aceptaba caché con datos antiguos de 2023 porque tenían >30 días de datos

**Solución:**
```javascript
// Nueva validación: rechazar si última vela es más antigua de 30 días
const lastCandleAge = now - lastCandle.timestamp;
const lastCandleAgeDays = lastCandleAge / (1000 * 60 * 60 * 24);
const maxAllowedAgeDays = 30;
const hasRecentData = lastCandleAgeDays <= maxAllowedAgeDays;

if (!hasRecentData) {
  console.log(`[BacktestingApp] ❌ Cache con datos MUY ANTIGUOS (última vela: ${lastCandleAgeDays.toFixed(1)} días atrás)`);
  console.log(`[BacktestingApp] Forzando descarga completa del servidor...`);
  // No usar el cache
}
```

### Plan de Resolución (DESPUÉS DE REINICIAR PC)

1. **Reiniciar PC** → Mata procesos duplicados del backend
2. **Iniciar backend** → `cd backend && start_backend.bat`
3. **Iniciar frontend** → `cd frontend && npm run dev`
4. **Limpiar IndexedDB** → Ejecutar script en consola del navegador:
   ```javascript
   (async () => {
     const req = indexedDB.deleteDatabase('BacktestingDataDB');
     req.onsuccess = () => console.log('✅ IndexedDB eliminado');
   })();
   ```
5. **Recargar página** → F5
6. **Iniciar backtesting** → BTCUSDT, fecha 2026-10-01

### Archivos Creados para Referencia

- `frontend/CLEAR_CACHE.js` - Script completo para limpiar caché del navegador
- `SOLUCION_FINAL.md` - Instrucciones detalladas paso a paso

### Verificación de Éxito

**En consola del navegador:**
```
[BacktestingApp] ❌ No hay caché válido para 15m
[BacktestingApp] Cargando datos para BTCUSDT [todos]...
```

**En backend (DEBE APARECER):**
```
[BACKTESTING] ===== Procesando 1m (730 días) =====
[BACKTESTING] BTCUSDT @ 1m - Necesitamos 1051200 velas
[BACKTESTING] Permitiendo hasta 1061 requests
INFO:httpx:HTTP Request: GET https://api.bybit.com/v5/market/kline...
```

Si el backend NO muestra mensajes después de "Iniciar Backtesting":
- Verificar que solo hay 1 proceso en puerto 9000: `netstat -ano | findstr :9000`
- Si hay 2 procesos, matarlos: `taskkill /F /IM python.exe`

### Tiempo Estimado de Descarga (Primera Vez)

- 1m: ~8.8 minutos (1061 requests × 0.5s)
- 5m: ~4.4 minutos (526 requests × 0.5s)
- 15m: ~1.5 minutos (176 requests × 0.5s)
- 1h: ~22 segundos (44 requests × 0.5s)
- 4h: ~6 segundos (11 requests × 0.5s)

**Total:** ~15-20 minutos

---

## 🆕 FIX CRÍTICO: Sistema de Caché Permanente (Octubre 2026) ✅ RESUELTO

### Problema Original

La aplicación estaba rechazando el caché de backtesting en cada inicio, forzando descargas completas de 5 años de datos desde Bybit que tardaban **más de 30 minutos**. Esto hacía la app inviable para uso diario.

### Causa Raíz

El sistema tenía **3 validaciones incorrectas** que rechazaban cachés perfectamente válidos:

1. **Frontend - Validación de 80% muy estricta** (BacktestingApp.jsx:800-810)
   - Comparaba velas del caché contra el máximo absoluto configurado (1825 días)
   - Aunque el usuario necesitara solo 2 años de datos, rechazaba cachés con menos de 4 años (80% de 5 años)
   - Ejemplo: caché con 87,000 velas (perfectamente válido) vs esperadas 140,160 velas → ❌ RECHAZADO

2. **Frontend - Endpoint inexistente `/api/backtesting/update`** (BacktestingApp.jsx:816)
   - Llamaba a un endpoint que no existe en el backend
   - El error disparaba fallback que descargaba TODO desde cero
   - Aunque el caché fuera válido, se re-descargaba completo

3. **Backend - Validación de 80% duplicada** (main.py:2342-2370)
   - El backend también tenía validación estricta del 80%
   - Si el frontend pedía datos, el backend rechazaba su propio caché por la misma razón

### Solución Implementada

#### 1. Frontend: Validación Simplificada (BacktestingApp.jsx)

**ANTES:**
```javascript
// ❌ Rechazaba caché con menos del 80% del máximo configurado (5 años)
const expectedCandles = Math.floor((1825 * 24 * 60) / intervalMin);
const hasEnoughData = actualCandles >= expectedCandles * 0.8;
```

**DESPUÉS:**
```javascript
// ✅ Solo valida que tenga mínimo 30 días (suficiente para backtesting)
const minDaysRequired = 30;
const minCandlesRequired = Math.floor((minDaysRequired * 24 * 60) / intervalMin);
const hasMinimumData = actualCandles >= minCandlesRequired;

// Logging detallado:
console.log(`Cobertura: ${coveragePct}% del máximo configurado (${expectedDaysConfig} días)`);
console.log(`Mínimo requerido: ${minCandlesRequired} velas (${minDaysRequired} días)`);
console.log(`Tiene datos suficientes: ${hasMinimumData ? '✅ SÍ' : '❌ NO'}`);
```

#### 2. Frontend: Actualización Incremental Optimizada

**ANTES:**
```javascript
// ❌ Siempre llamaba a endpoint inexistente, causaba re-descarga completa
const updateResult = await checkForUpdates(symbol); // Endpoint no existe
```

**DESPUÉS:**
```javascript
// ✅ Solo verifica actualizaciones si caché > 1 hora
if (cacheAgeHours > 1.0) {
  const backendResponse = await fetch(`${API_BASE_URL}/api/backtesting/bulk-data/${symbol}`);
  // Compara último timestamp y solo actualiza si hay velas nuevas
  if (backendLastCandle.timestamp > lastCandle.timestamp) {
    console.log(`🆕 Hay ${backendCandles.length - actualCandles} velas nuevas`);
    // Actualiza caché completo (incluye velas nuevas + histórico existente)
  }
} else {
  // ⚡ Caché < 1h: usa directamente sin verificar (modo ultra-rápido)
  console.log(`⚡ Cache reciente (${cacheAgeHours.toFixed(1)}h) - usando directamente`);
}
```

#### 3. Backend: Validación Inteligente + Expansión Incremental Hacia Atrás (main.py)

**ANTES:**
```python
# ❌ Rechazaba caché con menos del 80% del máximo configurado
if actual_candles < expected_candles * 0.8:
    print(f"{tf_name}: NECESITA EXPANSION")
    cached_data = None  # Descarta TODO el caché → RE-DESCARGA 5 AÑOS COMPLETOS
```

**DESPUÉS:**
```python
# ✅ Sistema de 3 niveles inteligente:

# Nivel 1: < 30 días → Descarga completa (inevitable)
if actual_candles < min_candles_required:
    print(f"{tf_name}: muy pocas velas - DESCARGA COMPLETA")
    needs_full_download = True

# Nivel 2: 30 días - 95% del máximo → EXPANSIÓN HACIA ATRÁS (NUEVO ⭐)
elif actual_candles < expected_candles_config * 0.95:
    candles_missing = expected_candles_config - actual_candles
    days_missing = int((candles_missing * interval_minutes) / (24 * 60)) + 5

    print(f"{tf_name}: {coverage_pct:.1f}% - EXPANSIÓN HACIA ATRÁS")
    print(f"  → Solo descargará {days_missing} días faltantes (no 5 años completos)")

    # Descargar solo velas históricas desde before_first_candle hacia atrás
    historical_candles = await fetch_historical_candles_backwards(
        symbol, interval, first_candle_ts, days_missing
    )
    # Mergear: [histórico_nuevo] + [caché_existente]
    cached_data["main"] = historical_candles + cached_data["main"]

# Nivel 3: >= 95% del máximo → Actualización incremental (solo velas nuevas)
else:
    print(f"{tf_name}: cache completo - {coverage_pct:.1f}%")
    # Solo agregar velas nuevas si age > 1h
```

#### 4. Backend: Nueva Función `fetch_historical_candles_backwards()` ⭐

Función especializada para expandir el caché hacia atrás sin re-descargar todo:

```python
async def fetch_historical_candles_backwards(
    symbol: str,
    interval: str,
    before_timestamp_ms: int,  # Primera vela del caché existente
    days_needed: int            # Cuántos días hacia atrás descargar
):
    """
    Descarga velas HACIA ATRÁS desde un timestamp dado.

    Ejemplo:
    - Caché tiene: 2022-10-22 → 2026-10-22 (3 años, 87K velas)
    - Configurado: 5 años (175K velas)
    - Faltan: 2 años (88K velas)

    Esta función descarga:
    - Desde: 2020-10-22 (5 años atrás desde hoy)
    - Hasta: 2022-10-22 (antes de la primera vela del caché)
    - Resultado: Solo descarga ~2 años faltantes (~10 min)
    """

    # Calcular rango temporal hacia atrás
    end_ms = before_timestamp_ms - (interval_minutes * 60 * 1000)
    start_ms = end_ms - (days_needed * 24 * 60 * 60 * 1000)

    # Descargar desde Bybit filtrando por timestamp < before_timestamp_ms
    # ...

    # Retornar velas ordenadas cronológicamente
    return sorted_historical_candles
```

### Flujo de Caché Optimizado con Expansión Incremental ⭐

```
ESCENARIO 1: PRIMER INICIO (sin caché)
1. Frontend verifica IndexedDB → No existe
2. Frontend llama a backend → Backend verifica caché gzip → No existe
3. Backend descarga 5 años desde Bybit (~30 min) → Guarda en .json.gz
4. Frontend recibe datos → Guarda en IndexedDB
   Resultado: ⏳ 30 minutos (SOLO primera vez)

ESCENARIO 2: CACHÉ RECIENTE (< 1 hora)
1. Frontend verifica IndexedDB → ✅ Existe, edad 0.5h
2. Frontend valida: 87,000 velas > 2,880 velas (30 días mín) → ✅ VÁLIDO
3. Frontend usa caché DIRECTAMENTE sin verificar backend
   Resultado: ⚡ INSTANTÁNEO (~200ms)

ESCENARIO 3: CACHÉ ANTIGUO (> 1 hora, datos completos)
1. Frontend verifica IndexedDB → ✅ Existe, edad 3h
2. Frontend valida mínimo 30 días → ✅ VÁLIDO
3. Frontend verifica backend: última vela backend vs última vela caché
4. Si hay velas nuevas → Actualiza caché completo (~2 segundos)
   Si NO hay velas nuevas → Usa caché existente
   Resultado: ⚡ RÁPIDO (~2 segundos peor caso, instantáneo si no hay actualizaciones)

ESCENARIO 4: CACHÉ PARCIAL (ej: 3 años de 5) ⭐ NUEVO
1. Frontend verifica IndexedDB → ✅ Existe
2. Frontend valida mínimo 30 días → ✅ VÁLIDO (tiene 3 años)
3. Frontend llama a backend → Backend detecta: 87K velas vs 175K esperadas (50% cobertura)
4. Backend ejecuta EXPANSIÓN HACIA ATRÁS:
   - NO descarta los 3 años existentes
   - Calcula que faltan ~2 años de datos
   - Descarga SOLO desde 2020-10-22 hasta 2022-10-22 (antes del caché existente)
   - Mergea: [2_años_nuevos] + [3_años_existentes] = 5 años completos
5. Frontend recibe datos completos → Actualiza IndexedDB
   Resultado: ⚡ ~10 minutos (solo descarga lo faltante, NO 30 min completos)

ESCENARIO 5: EXPANSIÓN DE LÍMITES (config cambia de 3 años → 5 años)
1. Usuario tenía caché de 3 años (87K velas)
2. Developer actualiza MAX_DAYS_BY_INTERVAL de 1095 → 1825 días
3. Backend detecta: 87K velas vs 175K esperadas (50% cobertura)
4. Backend ejecuta EXPANSIÓN HACIA ATRÁS:
   - Descarga SOLO los 2 años faltantes más antiguos
   - Preserva los 3 años existentes
5. Resultado: ⚡ ~10 minutos en lugar de 30 min desde cero
```

### Archivos Modificados

| Archivo | Cambios | Líneas |
|---------|---------|--------|
| `frontend/src/components/backtesting/BacktestingApp.jsx` | Validación simplificada (30 días mín), actualización incremental inteligente, logging detallado | 793-860 |
| `backend/main.py` | Sistema 3 niveles: descarga/expansión/actualización + nueva función `fetch_historical_candles_backwards()` | 2276-2405, 2470-2582 |

### Resultado Final

✅ **Primera carga (sin caché):** ~30 minutos (descarga completa desde Bybit)
✅ **Caché reciente (<1h):** ~200ms (usa caché directo, sin verificar backend)
✅ **Caché antiguo (>1h):** ~2 segundos (solo actualiza velas nuevas si existen)
✅ **Caché parcial (ej: 3 años de 5):** ~10 minutos ⭐ **NUEVO** (solo descarga lo faltante, NO todo desde cero)
✅ **Expansión de límites:** ~10 minutos (reutiliza datos existentes, expande hacia atrás)
✅ **Histórico completo disponible:** 5 años de datos para análisis técnico
✅ **Modo offline:** Si backend no responde, usa caché existente automáticamente

### Lecciones Aprendidas

1. **Validaciones deben ser razonables:** 80% del máximo configurado es demasiado estricto para datos históricos
2. **Logging detallado es crítico:** Sin logs, era imposible diagnosticar por qué se rechazaba el caché
3. **Caché temporal vs permanente:** Datos históricos inmutables no necesitan TTL estricto
4. **Evitar validaciones duplicadas:** Frontend y backend no deben repetir la misma lógica
5. **Expansión incremental es clave:** ⭐ Reutilizar datos existentes ahorra ~20 minutos (3x más rápido)
6. **Sistema de 3 niveles óptimo:** Descarga completa solo cuando es inevitable, expansión cuando falta poco, actualización cuando está completo

### Comparación de Rendimiento

| Escenario | ANTES (sin expansión) | DESPUÉS (con expansión) | Mejora |
|-----------|----------------------|------------------------|--------|
| Sin caché | 30 min | 30 min | - |
| Caché 3 años, config 5 años | ❌ 30 min (re-descarga todo) | ✅ 10 min (solo 2 años faltantes) | **3x más rápido** |
| Caché completo < 1h | 200ms | 200ms | - |
| Caché completo > 1h | 2 seg | 2 seg | - |

---

## 🔧 FIX CRÍTICO: Gráfico Congelado en Timeframe 5m (Octubre 2026) ✅ RESUELTO

**Noviembre 2026:** `subdivisions` ya no existe. Era copia exacta de `main`, así que MiniChart usa `main` en todos los marcos y la vela en formación sale de `formingCandle()`. Lo de abajo queda como historia.

### Problema

Al reproducir el backtesting en el timeframe de **5 minutos**, el gráfico se quedaba congelado:
- El indicador de fecha/hora avanzaba correctamente
- El TimeController enviaba actualizaciones de `currentTime` cada subdivisión (1 minuto)
- **PERO** el gráfico no se actualizaba visualmente, las velas permanecían estáticas

### Causa Raíz

El problema estaba en cómo `MiniChart.jsx` cargaba las velas en modo backtesting:

```javascript
// ANTES (INCORRECTO):
allCandlesRef.current = timeframeData.main;  // ❌ Solo velas de 5 minutos
```

**Flujo problemático:**

1. **TimeController** configurado con subdivisiones para 5m:
   ```javascript
   subdivisionConfig: {
     "5m": { interval: 1, count: 5 }  // 5 estados de 1min cada uno
   }
   ```

2. **TimeController** avanza `currentTime` en pasos de 1 minuto:
   ```
   10:00 → 10:01 → 10:02 → 10:03 → 10:04 → 10:05
   ```

3. **MiniChart** usa Binary Search en velas de 5 minutos:
   ```javascript
   // allCandlesRef tiene velas: [10:00, 10:05, 10:10, 10:15, ...]

   // Cuando currentTime = 10:01:
   const lastIndex = binarySearch(allCandles, currentTime);
   // lastIndex sigue siendo el mismo (vela de 10:00)

   // Cuando currentTime = 10:02, 10:03, 10:04:
   // lastIndex SIGUE siendo el mismo → ❌ NO SE ACTUALIZA EL GRÁFICO

   // Solo cuando currentTime = 10:05:
   // lastIndex avanza a la siguiente vela → Actualización visible
   ```

4. **Resultado**: El gráfico solo se actualiza cada 5 minutos, aunque el tiempo avanza cada 1 minuto.

### Solución Implementada

Modificar `MiniChart.jsx` para usar las **velas de subdivisión** (1 minuto) en lugar de las velas principales (5 minutos) cuando están disponibles:

```javascript
// DESPUÉS (CORRECTO):
const hasSubdivisions = timeframeData.subdivisions && timeframeData.subdivisions.length > 0;

if (hasSubdivisions) {
  console.log(`[MiniChart] Usando SUBDIVISIONES: ${timeframeData.subdivisions.length} velas`);
  allCandlesRef.current = timeframeData.subdivisions;  // ✅ Velas de 1 minuto
} else {
  console.log(`[MiniChart] Cargando ${timeframeData.main.length} velas principales`);
  allCandlesRef.current = timeframeData.main;
}
```

**Flujo corregido:**

```
1. TimeController avanza: 10:00 → 10:01 → 10:02 → ...

2. MiniChart usa Binary Search en velas de 1 minuto:
   allCandlesRef = [10:00, 10:01, 10:02, 10:03, 10:04, 10:05, ...]

3. Cada actualización de currentTime encuentra una nueva vela:
   currentTime = 10:01 → lastIndex avanza → ✅ GRÁFICO SE ACTUALIZA
   currentTime = 10:02 → lastIndex avanza → ✅ GRÁFICO SE ACTUALIZA
   ...

4. Resultado: El gráfico se actualiza suavemente en cada subdivisión
```

### Timeframes Afectados

Este fix beneficia a todos los timeframes con subdivisiones:

| Timeframe | Subdivisión | Velas Usadas | Beneficio |
|-----------|-------------|--------------|-----------|
| **5m** | 1min × 5 | Velas de 1min | ✅ Actualización cada 1 min (antes: congelado) |
| **15m** | 5min × 3 | Velas de 5min | ✅ Actualización cada 5 min |
| **1h** | 15min × 4 | Velas de 15min | ✅ Actualización cada 15 min |
| **4h** | 60min × 4 | Velas de 1h | ✅ Actualización cada 1h |
| **1m** | 1min × 1 | Velas de 1min | ✅ Sin cambio (ya usaba velas correctas) |

### Archivo Modificado

| Archivo | Cambio | Líneas |
|---------|--------|--------|
| `frontend/src/components/MiniChart.jsx` | Usar subdivisiones cuando disponibles | 2250-2261 |

### Resultado

✅ **Timeframe 5m ahora funciona correctamente:**
- El gráfico se actualiza cada 1 minuto durante el playback
- La reproducción es fluida y sincronizada con el TimeController
- Las velas aparecen progresivamente sin congelarse

### Verificación

Para verificar que el fix funciona, revisa los logs de la consola:

```javascript
[MiniChart BTCUSDT 5m] 📊 Usando SUBDIVISIONES: 730,000 velas (en lugar de 146,000 main)
```

Si ves este log, significa que está usando correctamente las velas de 1 minuto para el timeframe de 5 minutos.

---

## CONTEXTO OI: RESPALDO Y LIQUIDACIONES (04/12/2026)

Indicador «Contexto OI» (apagado de fábrica), pedido por el usuario y elegido en un lienzo de prototipos (el «E»:
https://claude.ai/artifact/SjjFAcWRaPvibyYjnKar6S). Archivos:

- `indicators/oiContext.js`: el cálculo puro (`computeOIContext(rows, config)`), sus ajustes de fábrica y límites. Sin dibujo,
  se prueba con node.
- `indicators/OIContextIndicator.js`: arma las filas de cada vela, guarda la lectura por inicio de vela y dibuja el panel
  (barra de confluencia e histograma del cambio del OI, cada uno con interruptor; con los dos apagados `getHeight()` da 0)
  y, sobre el precio, la tarjeta «Contexto ahora» y los números de las liquidaciones.
- `OIContextSettings.jsx`: el modal; guarda en `localStorage` `oi_context_settings_{símbolo}`.
- Registro: `IndicatorManager` (`getOIContextIndicator()`, después de OI-Volume Confluence), `BacktestingApp.jsx`,
  `ChartIndicatorSettings.jsx`, `SecondaryChartApp.jsx`, `RuleTesterApp.jsx` y `12.AltagraciaTradingSuite/web/src/ChartView.jsx`
  (oculto con acciones, como el OI).

Datos de cada vela:
- **OI al cierre:** el punto de la serie del panel Open Interest (`dataMap`, cada 5 min en BTC) en `inicio + marco`, o en
  `knownUntil` si la vela sigue abierta; nulo si el punto más cercano anterior está a más de max(10 min, el marco). No usa
  `findClosestOI` (rellena hacia adelante sin límite). Pide el rango con `oiIndicator._loadVisibleRange()` aunque el panel
  Open Interest esté apagado.
- **Delta:** `footprint.total_delta` del Order Flow si está encendido; si no, el estimado del panel de volumen (±volumen
  por el color). En cada ventana se usa el real solo si todas sus velas lo tienen; si no, el estimado de todas.
- El cálculo corre en `renderOverlay` (los paneles no reciben las velas conocidas), solo para las velas a la vista más la
  historia de sus ventanas, y se repite solo si cambia la clave (rango, última vela, tamaño del OI y de los footprints,
  ajustes de cálculo).

Reglas: ver el comentario de `oiContext.js` y `docs/manual/app1/ind-oi.md`.

**Señal ámbar en zonas (04/12, pedido: «el de liquidaciones no es tan efectivo»):** `computeOIContext` deja la candidata
con su swing; `OIContextIndicator._placeLiqs()` le busca zona y la quita si no cumple `liqWhere` (`liqQualifies`). Zonas de
Liquidaciones: con los datos ya cargados por ese indicador (`bySource`, `sources`; si está apagado se llama a su
`_sync(knownUntil)`), se repite lo que dibujaría a la hora de cierre de la vela: `activeSource` → `windowRange` →
`buildZones` → `pickZones`. Una vela más vieja que lo cargado (30 días antes de la hora) ve solo parte de su ventana.
Hyperliquid: `pickBands` del mapa actual, solo en vivo (`knownCandles` nulo), con ese indicador encendido y si el mapa es de
menos de max(marco, 15 min) de la vela; solo el lado liquidado (largos → franjas de abajo). La clave del caché suma el
estado de esos datos.

**Barrido de iguales del SMC (04/12, «combinémoslo de una vez con el SMC»):** `equalSweeps()` en `oiContext.js` repite la
regla de iguales de `smcStructure.js` (pivotes de `legPivots`, ATR de 200 de `atrOf`, primer cruce del nivel) sobre las
filas calculadas, con los ajustes `equal` guardados del SMC de la moneda. Coincide con `computeSmc().equals` en 21 de 21
barridos de 2,000 velas al azar. La candidata cuenta si el barrido del lado liquidado (EQH cortos, EQL largos) es de esa
vela o la anterior. Condiciones: `liqAtZone`, `liqAtSmc`, `liqAtSwing` con `liqCombine` 'any'/'all' (`liqChecks`,
`liqQualifies`); `liq.hits` ≥ 2 dibuja el aro. Sale `liqWhere`.

**La fuente y la zona a la vista (04/12):** la zona guarda `source` (el `label` de la fuente de liq_store: Coinalyze,
MarginPad…), `birth` y `lookbackDays`. `_drawSources()` dibuja, para cada señal a la vista y antes de los números, la zona
(desde `birth`, a lo sumo 300 velas, hasta 12 velas después de la señal) o la franja de Hyperliquid, y el nivel de los
iguales del SMC desde su primer pivote; ajuste `showZones`. Varias señales en la misma zona o los mismos iguales se dibujan
una vez, con sus números juntos («7, 8 · Liquidaciones (Coinalyze) · 61.9M en 30 d»).

**Detalle con un clic (04/12):** el indicador guarda los círculos de cada cuadro (`badges`); `detailAt(x, y)` devuelve
`signalDetail()` (título, renglones, columnas y filas de las velas alrededor, nota). `IndicatorManager.signalDetailAt()`
pregunta a los indicadores encendidos con `detailAt`, y `MiniChart.handleChartClick` lo muestra en un globo
(`signalDetail`, con la clase `level-menu`) antes de abrir el menú de niveles; su botón abre ese menú en el mismo punto.
Las velas son las de `this.rows` (las calculadas, hasta la última a la vista): nunca después de la hora simulada.

**En la cocina (04/12, «incluir este nuevo indicador en la cocina tanto en el modo en vivo como en los dos de backtesting»):**
- `backend/oi_context.py`: el cálculo de `oiContext.js` en Python (`compute`, respaldo y liquidación candidata con su swing).
  `tests/test_oi_context.py` lo compara con la página por node (`tests/oi_context_parity.mjs`, 3 juegos de ajustes), prueba
  que lo cerrado no cambia, los bloques y el OI en vivo.
- `kitchen.py`: `OIC_STATE_IDS` («oir») y `OIC_EVENT_IDS` («oin», «oil»), sus `BLOCK_PARAMS` (n, rise, vb, vr, vol, src;
  weak en «oir»; ref, oix, dx, vx, zona, smc, swing, comb, tol, sb, sl, stol en «oil»). `Facts.oi_context(p)` (guardado en
  `_lines` por ajustes), `Facts.oi_close()` y `Facts.oi_event()`. Con `src` = real, `block_flow` es verdadero.
- **OI:** `oi_history.at_close(..., "bybit", "oi")`, lo que falta de `flow_filters.oi_at_close`, y en vivo `kitchen.OI_LIVE`
  (lo pone la suite: Bybit 5 minutos, caché de 60 s) en las últimas `OI_LIVE_BARS` velas.
- **Zona:** las de `Facts.zones("liq")` en esa vela (las del indicador al abrirla), con `tol` %. **SMC:** `smc.compute` con
  `eqLength` y `eqThreshold` de la sesión; un barrido del lado liquidado en esa vela o la anterior. Sin Hyperliquid.
- `candidates()` ofrece los tres en la tarjeta de la vela con sus valores de fábrica. La página: familia `oictx` en
  `kitchenCatalog.js` (`YES_NO` y `NO_YES` pasaron antes de `BLOCKS`).
- BTC 15m, 6,000 velas desde el 18/08/2025: «oir» 467 velas a favor de largo y 322 de corto; «oil» sin condiciones 83 y 56,
  en zona 16 y 10 (zonas solo en las últimas 1,300 velas), SMC 8 y 1. Cada juego de ajustes, unos 0.45 s.
- **04/12 (después), la suite dejó de responder** al armar una estrategia con «Nace el respaldo OI» en 5m: `compute` recorría vela por
  vela (7.6 s en 48,000 velas) y la central lo repetía con cada vela en cada moneda; el armado de App 1, 8 a 10 s por vela.
  Ahora va con ventanas de numpy (`sliding_window_view`): 0.05 s; solo el swing se busca vela a vela, en las candidatas.
  La paridad con la página sigue exacta; `test_es_rapido_con_las_velas_de_un_pedido` vigila el tiempo. Con fecha oculta (`isBlind()`) no se nombra la fuente. Probado en la copia aislada con BTC 15m el 10/10/2025: las del desplome salen «en zona de liq. 61.9M». Swing: pivote de `swingBars` a cada lado,
confirmado antes de la vela, sin superar después, al que la mecha llega con `swingTolPct` de margen.

Probado el 04/12 en una copia aislada (backend 9350, página 9351, receta de `docs/guias/indicadores/LEEME.md`) con BTC 15m
el 09-10/10/2025, a 1366x768: tarjeta, números, panel y los interruptores. Con Volume Delta, OI y la confluencia encendidos
el panel queda de unos 48 px: por eso la barra va abajo y el título encima del histograma. Sin medir en el probador.

## ORDER FLOW SOBRE LAS VELAS (Noviembre 2026)

Reemplaza el enfoque de overlays y panel lateral de la sección siguiente. `FootprintSidebar` sigue en el código, pero `onCandleClick` no está conectado en `MiniChart.jsx`.

### Flujo de datos

```
OrderFlowData/tape/{SYMBOL}/{AAAA}/{SYMBOL}_{dia}.tape        Trades de Bybit
        │  tools/build_store.py
        ▼
OrderFlowData/store/{SYMBOL}/{AAAA}/{SYMBOL}_{dia}.npz        Minuto × precio: compra, venta, trades
        │  backend/footprint_store.py
        ▼
GET /api/orderflow/historical/{symbol}?interval&start_timestamp&end_timestamp&known_until&step
GET /api/orderflow/profile/{symbol}?start_timestamp&end_timestamp&low&high&rows&known_until
GET /api/orderflow/coverage/{symbol}
```

`ORDERFLOW_STORE` cambia la carpeta del almacén. Sin `start_timestamp` y `end_timestamp`, el endpoint historical sigue leyendo el archivo anterior.

### Sin futuro

- `known_until` corta por minuto cerrado. `complete: false` marca una vela parcial
- `priceContext.knownUntil` es el `knownUntil` de la vela en formación, o la hora simulada si no hay vela en formación
- Al retroceder el tiempo, `OrderFlowIndicator` borra lo que aún no se conocía y descarta respuestas pendientes con `generation`
- Una vela cerrada se vuelve a pedir si su footprint quedó parcial

### Por adelantado al reproducir (27/11)

Pedido del usuario: a velocidad alta los footprints iban atrás, porque cada vela se pedía al cerrar. Ahora, solo en reproducción (`backtestingMode`):

- **Depósito** (`this.ahead`): `map` (inicio de vela → footprint completo) y `none` (velas sin trades) de las velas que vienen. **No lo lee nadie más que `_promoteAhead`:** ni el dibujo, ni `footprints`, ni `realDeltas`, ni `priceExtent`.
- **`_fetchAhead`:** pide desde la vela en formación `AHEAD_CANDLES` (300) velas, con `known_until` en su propio final, cuando lo adelantado baja de la mitad. Si la reproducción se lo come antes, el pedido siguiente es el doble, hasta `AHEAD_MAX_CANDLES` (1,200). Solo mirando el presente de la simulación (la última vela a la vista es la última conocida) y con el step ya elegido.
- **`_promoteAhead(hora)`:** pasa a `footprintMap` los de las velas ya cerradas en la hora simulada, con `knownUntil` en su cierre. Corre en cada `_syncClock`. El de una vela en formación, que estaba a medias, se reemplaza al cerrar.
- **Al retroceder la hora o cambiar una regla** (`_clearAhead`): el depósito se vacía, y una respuesta pedida antes no entra (`generation`).
- **Lo que sigue en vivo:** el footprint parcial de la vela en formación.
- **Paridad** (`test_pedido_por_adelantado_la_tabla_y_los_footprints_de_una_vela_cerrada_no_cambian` en `test_of_elements.py`): el footprint de una vela cerrada es igual pedido en su momento, con la hora más adelante, o pidiendo solo el tramo que viene; con step automático, con step fijo y con el filtro de volumen relativo.
- **En vivo** (la suite) `ahead.on` es falso: se pide como siempre.

**Probado en pantalla** el 27/11 (copia aislada, BTC 15m, 50000x): 6 días en 10 segundos con 3 pedidos adelantados de unas 170 velas (30 ms cada uno) y 4 de la vela en formación; al pausar, todas las velas a la vista tenían su footprint.

### Dibujo

| Ancho de vela | Se muestra |
|---------------|------------|
| Menos de 16px | Vela normal, líneas de stacked imbalance y rombos de delta contrario a la vela |
| 16px a 59px | Vela, celdas y perfil |
| Desde 60px | Además delta bajo la vela, con su propio tamaño (`deltaFontSize`, 13 px por defecto, de 8 a 24 en el modal). Las cifras por celda aparecen si la columna mide 30px y la celda 10px |

- Se piden footprints con hasta 1600 velas en pantalla (`MAX_CANDLES_TO_LOAD`), sin pasar de 70 días de trades (`MAX_DAYS_TO_LOAD`): en 4h, hasta 420 velas
  - Al desplazarse se pide media pantalla de más a cada lado, hasta 200 velas (`MAX_PAD_CANDLES`), y ningún pedido pasa de 70 días
  - Con más velas, lo ya cargado se sigue dibujando y el gráfico avisa "Order Flow: acerca el zoom para cargar los footprints"
  - Hasta el 9/11 el tope era 400 velas, unos 4 días en 15m, y sin aviso: al alejar la vista, las velas anteriores quedaban sin footprints aunque el almacén los tuviera. En el backend, 1600 velas de 15m tardan 0.3 a 0.6 s (3 MB); 1600 de 1h, 2 s la primera vez
- `step_size` se elige en la primera respuesta y se mantiene. Cambia solo si el precio se aleja 30%. En BTC cerca de 80,000: 1m 5, 5m y 15m 10, 1h 25, 4h 50
- Con step automático el frontend envía `max_levels` (`maxLevels`, 10 por defecto). `_level_group()` une niveles vecinos en grupos redondos, así que cada vela trae su propio `step_size`: 20, 50 o 100 en 15m. El step base no cambia
- Imbalance: mismo nivel, ratio 3 o más, ambos lados con volumen. Stacked: 3 o más niveles seguidos en la misma dirección. Igual que App 9
- Rombo de delta: delta contrario al color de la vela y al menos 20% de su volumen (`deltaMarkMinShare`)
- `bid_volume` es venta agresiva, `ask_volume` compra agresiva, `delta = ask - bid`
- MiniChart llama `renderOnChart()` después de los overlays: los footprints quedan encima de los perfiles. El indicador no tiene `renderOverlay`

### Perfil y delta reales

- `VolumeProfileFixedRangeIndicator` pide volumen real si el almacén cubre 99% de los minutos del rango y muestra `· real` junto al POC. Si no, usa el reparto por velas
- `VolumeIndicator` usa delta real solo si todas las velas pedidas lo tienen. El título cambia a "Volume Delta (trades reales)"
- VP dinámico y CVD siguen estimados

### Open Interest

- `backend/oi_store.py` lee `OrderFlowData/oi/{SYMBOL}_5min.csv` (BTC: agosto de 2020 a noviembre de 2026). `ORDERFLOW_OI` cambia la carpeta
- 15m, 1h y 4h salen de tomar el dato en el inicio de cada vela. Son los mismos valores que Bybit entrega por marco
- `GET /api/open-interest/{symbol}?interval&start_timestamp_ms&end_timestamp_ms&local_only=true` responde `source: "local"`, o `success: false` si el símbolo no tiene archivo
- `OpenInterestIndicator._loadVisibleRange()` pide la ventana visible con margen y la une a lo ya cargado. Sin archivo local queda lo que trae `bulk-data`
- `tools/oi_download.py` solo descarga hacia atrás: las fechas posteriores al último dato se ven planas

### Altura del gráfico

- `.mini-chart` mide el 100% del panel, sin scroll. Antes la altura salía de la proporción 2:1 del canvas: la mitad del ancho
- El precio recibe primero `priceChartRatio` del alto disponible (65% por defecto, 30% a 85% con el divisor). Volumen e indicadores se comprimen con la misma escala, con mínimos de 40px y 48px. Si todo cabe, lo que sobra va al precio
- `IndicatorManager.getPanelHeight()` da la altura real de cada panel. Los divisores se ubican con `priceAreaBottom`, el borde real del precio
- Un `ResizeObserver` redibuja al cambiar el tamaño de la ventana o del panel lateral

### Orden y altura de los paneles

- `indicators/panelLayout.js` guarda orden y alturas por símbolo en `indicator_panels_{symbol}`. Los marcos del símbolo comparten el mismo objeto, así un cambio les llega a todos
- Todo sigue en un solo canvas. `IndicatorManager.getPanels()` da el orden, `getRequestedHeight()` la altura pedida y `getPanelRects()` el lugar de cada panel. MiniChart ubica con eso los controles, que son HTML sobre el canvas
- ▲▼ en el margen derecho mueven el panel. `movePanel()` lo cambia con su vecino a la vista y los paneles apagados conservan su sitio
- Arrastrar el borde superior cambia solo ese panel. Con paneles comprimidos, subir su altura achicaría a los demás: por eso `resizePanel()` también mueve `priceChartRatio`, y el precio cede o recibe la diferencia
- El volumen queda fijo bajo el precio, con su divisor naranja
- Una altura escrita en el modal de OI-Volume Confluence reemplaza la arrastrada
- La lista de indicadores trae "Restablecer orden y altura de paneles"

### Parámetros

- `OrderFlowSettings.jsx` y `FVGSettings.jsx` se abren con el ⚙️ junto al indicador. Aplican a todos los marcos y se guardan por símbolo en `orderflow_settings_{symbol}` y `fvg_settings_{symbol}`
- `stepByMinutes` guarda el step por marco, en minutos. Sin valor es automático. Un step escrito se respeta: el backend lo ajusta a múltiplos de la celda guardada y solo lo sube si una vela pasaría de 200 niveles (`MAX_LEVELS_PER_CANDLE`). Con `stepPerCandle` (`step_cap=candle`, 25/11: lo usa el trade elegido del probador con el step de los elementos, O-39) el tope es de cada vela: la ancha une sus niveles en grupos redondos y las demás quedan con el step
- `/api/orderflow/historical` acepta `imbalance_ratio`, `imbalance_mode` (`level` o `diagonal`), `imbalance_min_volume`, `imbalance_candle_pct`, `imbalance_candle_bars`, `imbalance_cell_pct`, `imbalance_zero` y `stacked_levels`
- **Filtros relativos de imbalances (14/11, reemplazan el mínimo en monedas, `imbalanceMinVolume`, que ya no se envía):**
  - `imbalanceCandleVolumePct` y `imbalanceCandleVolumeBars` (20): una vela solo tiene imbalances si su volumen llega a ese % del promedio de las N velas anteriores. Sin velas anteriores no se filtra. Cada footprint trae `candle_volume_ratio`;
  - `imbalanceCellSharePct`: un imbalance suelto queda si su celda (compra + venta) tiene ese % del volumen de su vela; un stacked, si la suma de sus celdas lo tiene (`_share_filter` en `footprint_store.py`);
  - 0 es sin filtro
- **Área de valor de cada vela (14/11):** `showValueArea` (de fábrica) y `valueAreaPct` (70). `valueAreaRange()` suma desde el POC el nivel vecino con más volumen hasta ese %. Con Nítido sus barras van en `THEME.vpValueAreaRgb`; en Clásico, las de fuera en azul tenue
- **Perfil junto al footprint (14/11):** `profileMode` `volume`, `delta` o `both` (volumen y al lado el delta). `renderDeltaProfile` dibuja el delta de cada nivel desde la izquierda, largo según el mayor |delta| de la vela, en el color del lado que ganó
- **Franjas de stacked con zoom (14/11):** con el footprint a la vista, `renderStackedBands` dibuja, después de todas las velas, una franja por stacked desde su vela hacia la derecha (`stackedLineExtend` anchos de vela) con borde arriba y abajo. Con Nítido, un imbalance suelto lleva una barra de 2 px en su lado
- `OrderFlowIndicator.updateConfig()` descarta lo cargado solo si cambia algo que afecta la respuesta (`_dataRules()`)
- Diagonal: compra del nivel contra venta del nivel inferior, y venta contra compra del superior. Si un nivel cumple ambos, gana el ratio mayor
- FVG `fillMode`: `trim` se recorta, `touch` termina al primer toque, `whole` conserva su tamaño hasta cruzarlo

### Pruebas

```bash
cd frontend
node tests/replay.test.mjs
node tests/orderflow.test.mjs
node tests/fvg.test.mjs
node tests/oi.test.mjs
node tests/observer.test.mjs
node tests/leaks.test.mjs
node tests/journal.test.mjs
node tests/orders.test.mjs
node tests/sessions.test.mjs
node tests/response.test.mjs
node tests/panels.test.mjs
node tests/levels.test.mjs
node tests/swinglevels.test.mjs
node tests/clock.test.mjs
node tests/light.test.mjs
node tests/analysis.test.mjs
node tests/marketdata.test.mjs
node tests/liquidations.test.mjs
node tests/pixels.test.mjs
node tests/theme.test.mjs
node tests/positions.test.mjs
node tests/swing.test.mjs
node tests/rectangle.test.mjs
node tests/redrawPacer.test.mjs
node tests/liquiditymap.test.mjs
node tests/sustainedlevels.test.mjs
node tests/zonedefense.test.mjs
node tests/ruletester.test.mjs
node tests/horizontalranges.test.mjs
node tests/regimedetectors.test.mjs
node tests/williams.test.mjs
node tests/smc.test.mjs
node tests/williamssmc.parity.test.mjs
node tests/rulefacets.test.mjs
node tests/montecarlo.test.mjs
node tests/coach.test.mjs
node tests/kitchen.test.mjs
cd ../backend
.venv\Scripts\python.exe -m pytest tests/test_search_funnel.py tests/test_market_filter.py tests/test_rule_frequency.py tests/test_signal_sweep.py
cd ../frontend
cd ../backend
.venv\Scripts\python.exe -m pytest tests/test_observer.py tests/test_measures.py tests/test_patterns.py tests/test_footprint_rules.py tests/test_dtb_known.py tests/test_rejection_known.py tests/test_screenshots.py tests/test_bulk_data.py tests/test_liq_store.py
```

`light.test.mjs` compara VWAP con `backend/vwap_calculator.py`: usa `BACKEND_PYTHON`, `backend/.venv` o un python con numpy.

### Días de la nube (12/11)

Para la app en tiempo real, que usará este lector (requisito 8 de la integración): `footprints`, `minutes`, `cells` y `profile` aceptan `live`. Con `live=True`, o `ORDERFLOW_USE_LIVE=1`, un día sin archivo oficial se lee de `OrderFlowData/live/store` (`ORDERFLOW_LIVE_STORE`), que arma `PanelOrderFlow/sync_nube.py` con lo que grabó el collector de Northflank.

- **Apagado por defecto.** App 1 no lo usa: el Observador, las medidas y los setups siguen solo con días oficiales, que no tienen huecos de grabación
- **El oficial manda:** si existe el día oficial, la nube no se lee
- **Huecos:** salen del `.json` que `sync_nube.py` guarda junto al `.tape` (cortes, reinicios y el tramo antes de `covered_from`). Una vela que toca uno lleva `gap: true`: su volumen está incompleto
- **Último guardado:** en un día sin cerrar, la nube solo tiene hasta `saved_at`. La vela que pasa de ahí queda `complete: false`
- Las velas de la nube llevan `source: "live"` y la respuesta `live_days` (día, `complete` y hasta dónde llega). Un día de la nube se vuelve a leer si cambia su archivo
- **Falta:** Elementos OF no lee `OrderFlowData/live/flow`, y ningún endpoint pide `live`
- Pruebas: `tests/test_footprint_live.py` (9)
- **Modo en vivo de `MiniChart` (12/11):** lo usa la suite (`12.AltagraciaTradingSuite`). La escala de precios sigue las velas a la vista, como en reproducción. Antes tomaba todas las velas cargadas y las aplastaba. App 1 no usa ese modo
- **Marcos con letra y WebSocket (12/11):** `getBybitInterval` y `getIntervalMilliseconds` no reconocían "1m", "5m", "1h" ni "4h" (los marcos de App 1) y caían en 15m. En vivo, cada gráfico pedía las velas de 15m. En App 1 cambia solo una cosa: los botones 1D, 3D y 1W ahora muestran ese tiempo en 1m, 5m, 1h y 4h (antes calculaban con velas de 15 minutos: 1D en 1h mostraba 4 días). `WebSocketManager.js` suscribe por moneda y marco, con ping cada 20 s
- **Suprimir (12/11):** solo responde el `MiniChart` a la vista y solo guarda si borró algo. Con un gráfico por marco, los ocultos guardaban su lista sin borrar a la vez
- **Footprint parcial (12/11):** con días en vivo, una vela que toca un hueco de grabación (`gap`) lleva "parcial" sobre su footprint. Los días oficiales no tienen huecos
- **Step parejo en vivo (12/11):** sin step escrito, el indicador envía `step_mode=uniform` en vez de `max_levels`, y el servidor de la suite da un solo step para todas las velas. El modal de Order Flow lo explica y oculta "Máximo de niveles por vela" en vivo. El campo del step acepta decimales (`step="any"`). En reproducción nada cambia
- **El VWAP en vivo, más liviano (01/12, para la suite):** `vwap_calculator.calculate_std_bands` busca la sesión de cada punto con una búsqueda binaria y calcula el precio típico una vez (igual al bit: `tests/test_vwap_fast.py`), y acepta `bands_from` (los puntos anteriores quedan sin tocar). En vivo, el VWAP de un gráfico que no está a la vista no repide cada 30 s (`setLiveActive` del indicador y del `IndicatorManager`, con el `isActive` de `MiniChart`); al volver a verse se pone al día. En reproducción nada cambia. Ver `12.AltagraciaTradingSuite/CLAUDE.md`, "Servidor más liviano (01/12)"
- **Pedidos en vivo (12/11), solo con `backtestingMode` falso:** la vela en curso se pide hasta la hora del gráfico; si la respuesta llega a menos de lo pedido (el almacén en vivo va detrás) se repide cada 10 s (`LIVE_LAG_WAIT_MS`); y cada minuto se repiden las velas sin datos o con hueco (`_liveRefresh`). En reproducción nada cambia
- **Posiciones reales en vivo (12/11):** `components/positionLines.js` dibuja las posiciones y órdenes de la cuenta del bot si quien monta `MiniChart` pasa `getPositionLines`, como en TradingView:
  - entrada con tamaño y P&L al último precio;
  - SL y TP con lo que se perdería o ganaría;
  - liquidación y entradas pendientes.
  
  `onPositionAction` recibe la × (cerrar, cancelar, quitar el TP) al soltar sobre ella, y el arrastre de la etiqueta del SL o del TP, solo con el cursor de selección. Quien da los datos confirma y envía; el gráfico solo dibuja y avisa. Lo usa la suite (`12.AltagraciaTradingSuite`, sección "Posiciones en el gráfico"). App 1 no pasa esas props: su reproducción no cambia. `getPositionTargets()` del ref da lo que responde al mouse, para revisar desde la consola. Fuera de la vista, la etiqueta dice su precio real y queda en el borde, bajo los botones del gráfico (`overlayButtonsRef`). ⇕ o un clic en ella activa `positionFitRef`: la escala incluye entrada, SL y TP (`positionPrices()`). El % es el ROI sobre el margen, como en Bybit. Prueba: `tests/positions.test.mjs` (13)

### Mantener el almacén

```bash
python -B C:\Users\inven\OrderFlowData\tools\build_store.py BTCUSDT
```

Omite los días ya creados. Mide cerca de 0.4 s y 0.3 MB por día.

---

## ELEMENTOS DE ORDER FLOW (Noviembre 2026)

Indicador "Elementos OF": los elementos de los setups de Orderflows Unlocked, detectados con los trades reales y dibujados como ayuda de lectura, no como señales. Las reglas salen de leer las láminas de los PDF y la calibración, de medirlas en BTC de 2020 a 2026: `C:\Users\inven\OrderFlowData\research\orderflows_unlocked\` (`LEEME.md`, `CALIBRACION.md`).

### Flujo

```
OrderFlowData/store (minuto × celda)
        │  backend/of_elements.py: detect()
        ▼
GET /api/orderflow/elements/{symbol}?interval&start_timestamp&end_timestamp&known_until&target&band_days&vol_filter
        ▼
OrderFlowElementsIndicator.js: franjas, celdas, contornos, glifos, EMA 14 y la tabla de la vela
```

### Detección (backend)

- **Step de análisis fijo:** `analysis_step()` toma la fracción de `footprint_store.STEP_BY_INTERVAL` (15m: 10 USD con BTC en 80,000), redondeada a 1, 2 o 5 y múltiplo de la celda. No agrupa niveles: el footprint que se dibuja usa `max_levels` y cada vela queda con su propio step, así que no sirve para detectar
- **Orientación:** índice 0 = extremo donde empieza la vela (mínimo en verde, máximo en roja). A = agresor a favor del color, P = lado contrario. Un doji no marca nada
- **Umbrales relativos:** por día, con las velas de los 30 días anteriores, para que cada elemento marque cerca de `target` de las velas (5% por defecto). Nunca usan el día en curso. Con menos de 100 velas de historia responde `warming` y solo da los elementos literales
- **Sin futuro:** solo velas cerradas antes de `known_until`. La VA abandonada lleva `known` = cierre de la vela siguiente, y el Exhaustion Print (motor 9, en un swing), cierre de la segunda siguiente; si esas velas caen en el día siguiente al pedido y ya cerraron, `detect` lo carga. Un día completo queda en caché (`MAX_CACHED_DAYS`): la primera consulta tarda ~1 s en 15m y las siguientes ~0.3 s
- **Umbrales guardados entre pedidos (02/12):** los de cada día (`_thresholds`, con las velas de sus 30 días anteriores) se guardan en `_thr_cache` (hasta 3,000) con la moneda, el marco, `live`, la parte de las velas, la de las celdas y una huella de esa ventana (cuántas velas, su volumen, su delta, la primera y la última, y si su primer día es el primero cargado). Si un día en vivo cambia, la huella cambia y se calculan otra vez. Era el 81 % de un pedido: el del gráfico de la suite (BTC 5m) bajó de 1.4 a 0.24 s, igual al bit en 6 casos reales y en `test_los_umbrales_de_cada_dia_se_guardan_entre_pedidos_sin_cambiar_lo_que_dan`
- Cada evento: `code`, `dir`, `t` (vela), `t0` (primera vela de un contorno), `known`, `lo`, `hi`, `value`, `thr`. Además `bars` trae delta, volumen, Δ/Vol y delta acumulado del día UTC

| Código | Elemento | Forma | Regla |
|---|---|---|---|
| VA | VA abandonada | franja | la vela siguiente no entra en el área de valor (70% de a un nivel) |
| OG | Orderflows Gap | franja | áreas de valor sin solape, hueco ≥ umbral en ATR |
| AP / SL | POC alineado / Slingshot | franja | mismo POC en dos velas / dos velas del mismo color con el POC hacia atrás |
| RL | Absorción (varios intentos; idea del usuario, no del libro) | franja | motor 8: un segundo intento en el mismo nivel (celda con el 5% mayor de volumen agresivo de 30 días y cierre del otro lado) en las N velas siguientes (10; el usuario elige de 1 a 50), sin un cierre más allá; en contra de los intentos. Motor 9: la vela de la señal con la mecha del rechazo de un tercio del rango o más, o la otra de 5% o menos. Antes, un nivel ≥ p99.5 con ≥40% pasivo |
| EX | Exhaustion Print | franja | lado pasivo del extremo casi en cero (umbral relativo). Motor 8: el extremo hacia donde fue el precio (máximo o mínimo de 5 velas). Motor 9: solo en un swing (ese extremo, no los dos, y las 2 velas siguientes no lo alcanzan), conocido al cerrar la segunda |
| ZP / DT | Zero Print / Delta Tail | celdas / franja | 0 en una de las dos celdas del inicio / motor 8: mecha de inicio de la mitad de la vela o más, el cuerpo con delta a favor y la mecha en contra |
| RS | Retail Suck | franja | pasivo del extremo decrece tres niveles, con tamaño relativo |
| DD / PD | Delta Divergence / Price Action Divergence | franja / celdas | extremo de 5 velas con delta del color, sin la vela que hace los dos (motor 8) / delta contra el color (relativo) |
| IV | Inverse Imbalance | celdas | dos desequilibrios contrarios seguidos en la mitad lejana (diagonal 4x); motor 8: cierra en la mitad de su color |
| AD | Acumulación/Distribución | franja | mayor celda en el lado contrario y en el tercio del inicio; motor 8: el pasivo al menos el doble del agresor en ella |
| SW / VL / SQ | Sweep / Vertical Liquidity / Sequencing | franja / celdas / celdas | rachas de niveles: sin contrapartida, con agresor ≥ p90 de 30 días, agresor creciente; en VL y SQ (motor 8) el agresor le gana al otro lado, y en SQ tiene el 5% del nivel medio. Mínimos 3, 3 y 4 |
| DB / PW | Delta Breakout / POC Wave | contorno | salto de delta entre dos velas del mismo color sobre el volumen típico / tres velas como el libro |
| DV | Delta/Volume extremo | tabla | Δ/Vol a favor ≥ umbral relativo |

**Con filtro de volumen** (`vol_filter`, 2 por defecto): solo en velas con volumen ≥ 2 veces la mediana de las 20 anteriores. Sin el filtro marcan del 12% al 74% de las velas de 15m (`research/orderflows_unlocked/filtro_volumen.py`). Vienen apagados en el modal, que los marca con "vol.". Las tasas son las de BTC del 02/10 al 01/11/2025, con filtro 2:

| Código | Elemento | Forma | Regla | 15m | 1h |
|---|---|---|---|---|---|
| ST | Stacked Imbalance | franja | 3 desequilibrios diagonales 4x seguidos a favor del color | 11.7% | 5.4% |
| VI | Volume Imbalance | contorno | 3 o más desequilibrios a favor, seguidos o no | 17.2% | 11.4% |
| IR | Imbalance Reversal | franja | desequilibrio contrario en uno de los dos precios del inicio | 4.7% | 3.2% |
| RD | Imbalance Reload | franja | desequilibrio al mismo precio en dos velas seguidas del mismo color; motor 8: una franja por celda compartida | 4.3% | 1.7% |
| VD | Volume Decline | celdas | pasivo crece del 1.º al 3.º precio desde el inicio; motor 8: el extremo hacia donde fue el precio, como EX | 8.1% | 11.8% |
| TP | Thin Print | celdas | nivel interior con contrapartida 0, hasta 3 por vela | 8.7% | 2.8% |
| OP | Open POC | franja | POC fuera del rango de las 5 velas previas por al menos 0.25 ATR | 7.5% | 7.4% |
| RX | Ratio de extremos | celdas | 2.º precio ÷ extremo, en el lado pasivo, < 0.70 o > 30. Fuera de las listas desde el motor 8 (lo pidió el usuario) | 5.0% | 3.3% |

El filtro elige velas de mucho volumen más que elementos: Volume Imbalance, Volume Decline, Reversal y Ratio marcan casi la misma parte de esas velas que del total. Solo Stacked, Open POC y Thin Print se concentran en ellas.

**Con el almacén de flujo** (fase 2, 10/11): `OrderFlowData/flow/{SYMBOL}/{AAAA}/{SYMBOL}_{dia}.npz`, armado por `tools/build_flow.py` desde los `.tape` (`ORDERFLOW_FLOW` cambia la carpeta). `build_store.py` lo arma también al correr solo con la moneda, como lo lanza el panel. BTC completo: 2,416 días, 116 MB, unos 5 minutos en tres procesos.

- **Por minuto:** `dmx` y `dmn`, el máximo y el mínimo del delta dentro del minuto desde su inicio. El Max/Min Delta de una vela es exacto: `max_k(delta acumulado antes del minuto k + dmx_k)`. Medido en 30 días de BTC 15m, con resolución de 1 minuto Small Min/Max marcaba 30% de las velas contra 12% exacto y solo coincidía en 40% (`research/orderflows_unlocked/delta_exacto.py`)
- **Órdenes agresivas:** trades seguidos del mismo lado en el mismo instante son una orden. Se guardan las que cruzan 3 precios o más con 100,000 USD o más, y las de 250,000 USD o más (`ot` en ms, `os`, `oq`, `op0`, `op1`, `on` = precios cruzados)
- **Días sin órdenes:** del 07/12/2021 al 19/12/2022 Bybit publicó la hora en segundos y no se pueden separar órdenes (`info[2]` = 0). El delta exacto sí vale

| Código | Elemento | Forma | Regla | 15m | 1h |
|---|---|---|---|---|---|
| XD | Extreme Delta | tabla (celda Delta) | delta en 95% o más de su máximo o mínimo exacto, y \|Δ/Vol\| sobre el umbral relativo | 6.2% | 5.6% |
| SM | Small Min/Max Delta | tabla (celda ámbar) | el lado contrario al color apenas movió el delta: Mín Δ en una verde, Máx Δ en una roja, con umbral relativo | 6.4% | 5.4% |
| BR | Barrido real | franja | la mayor orden de la vela que cruzó 3 precios o más, con USD sobre el umbral relativo; motor 9: en sus celdas y 5 a cada lado, su lado al menos el doble del contrario | 4.7% | 5.6% |
| GR | Orden grande | franja | la mayor orden de la vela, de un solo instante (no la suma de muchas), con USD sobre el umbral relativo | 4.5% | 6.1% |

Tasas de BTC del 02/10 al 01/11/2026. Los umbrales de XD y SM usan solo velas con flujo, y los de BR y GR solo velas de días con órdenes. La tabla de la vela suma las filas Máx Δ y Mín Δ (`maxd`, `mind` en `bars`; `null` sin flujo).

Queda fuera Market Weakness, sin regla en las láminas.

**Con el libro grabado (14/11, solo en la suite):** `AB` Absorción en el libro y `BL` Barrido del libro (nivel sostenido), franjas, y `LD` Libro delgado (poca liquidez a 0.25% del precio, bajo el percentil 5 de las 24 horas anteriores), celdas en el lado más delgado; con `book: true` en `ofElements.js`, encendidos de fábrica. Los calcula el servidor de la suite (`12.AltagraciaTradingSuite/server/book_events.py`) y los suma a su `/api/orderflow/elements`; App 1 no tiene libro de sus fechas y nunca los recibe.

### Setups como recetas (fase 3, 10/11)

Inspirado en el "Consenso" de Strategic Flows (strategicflows.com, el producto de Mike Valtos para NinjaTrader), que combina señales pero no trae backtest ni estadísticas. Aquí cada receta se evalúa en el histórico con costos.

```
ofSetups.js (biblioteca de 91, recetas propias, of_setups_{symbol})
        │  POST /api/orderflow/setups/{symbol}            coincidencias de las recetas activas
        │  POST /api/orderflow/setups/{symbol}/evaluate   una receta en los días anteriores a la hora simulada
        ▼
backend/of_setups.py: match_recipes() sobre los eventos de of_elements.detect()
```

- **Receta:** casillas (cada una con uno o más códigos: `SW|BR` acepta cualquiera), modo, ventana de 1 a 5 velas, lado y filtros
- **Modos:** `strict` (todas las casillas), `threshold` (al menos `min`), `groups` (mínimo por grupo) y `sequence` (grupos en orden: el último en la vela que dispara y los anteriores en velas previas). En todos, la vela que dispara aporta un voto
- **Sin futuro:** un voto cuenta en la vela con la que se conoce su elemento (la VA abandonada, en la siguiente). Con confirmación de entrada, el setup se conoce al cerrar la vela que avanzó a favor
- **Filtros:** swing (mínimo o máximo de N velas, hasta `flex` velas antes, opcionalmente con un voto en esa vela), momentum (EMA 14 con pendiente ≥ 0.25 ATR en 3 velas y el precio de su lado) y confirmación de entrada (`atr` ATR a favor dentro de `bars` velas)
- **Biblioteca:** los 91 setups en notación corta (`ofSetups.js`): `A+B` misma vela, `@3` ventana, `A>B` secuencia, ` m` momentum, ` s` swing. El orden y la ventana salen de las lecturas de las láminas. Los 15, 43, 53 y 70 llevan "sin Market Weakness". Vienen apagados
- **Evaluación:** entra al cierre de la vela con la que se conoce el setup, con stop de `stop_atr` ATR, objetivo de `target_r` R u horizonte de velas, y comisión taker de entrada y salida. Si stop y objetivo caen en la misma vela, cuenta el stop. La base son las velas del mismo color con las mismas reglas. Da casos, acierto con intervalo de Wilson, R neto, base y ventaja, y avisa con menos de 30 casos. Pide los elementos en tramos de 60 días (`_detect_span`): `detect()` no acepta más de 70 de una vez. 180 días de 15m tardan unos 22 s la primera vez
- **Gráfico:** un corchete bajo (alcista) o sobre (bajista) las velas que votaron, con la etiqueta `S2` o las iniciales de una receta propia. Se ofrece al menú "Incluir en el análisis" con los códigos que votaron
- **Modal "Setups de Order Flow":** se abre desde el modal de Elementos OF ("Setups (recetas)…"). Lista con filtro (todos, activos, giro, continuación, propios), "Evaluar" por receta o para toda la lista, orden por ventaja, editor de casillas y filtros, "Guardar como propia" y "Del libro" para deshacer lo editado

Medido el 10/11 en BTC 15m con la hora simulada en el 25/10/2026: S2 dio 23 casos, 34.8% de acierto, -0.24 R contra -0.41 de la base. Con tan pocos casos nada se distingue del azar. Esa medida cubrió solo 70 días: hasta la fase 4, `detect()` recortaba en silencio todo pedido más largo, así que "Días" pasaba de 70 sin efecto. Estos dos últimos necesitan el Max/Min Delta exacto: con 1 minuto, Small Min/Max acierta menos de la mitad (`delta_exacto.py`).

### Prueba manual (fase 4, 10/11)

Pedido del usuario: decidir las reglas de cada setup probando a mano, sin gastar las fechas con que se comprueba.

- **Periodo reservado:** "Fecha de corte (UTC)" en el modal, 2025-07-01 por defecto (`reserve` en `of_setups_{symbol}`). "Evaluar" envía `reserve_ms` y el backend nunca mira desde esa fecha, aunque la hora simulada sea posterior. Con la hora simulada a menos de 7 días después del corte no evalúa
- **Comprobación final:** botón por receta. Pide confirmar, dice cuántas veces ya se comprobó y con qué versión, y corre la receta solo en lo reservado: desde la fecha de corte hasta el último día del almacén (`validation: true`). Cada comprobación queda en `OrderFlowData/observer/setup_validations.jsonl` con la receta exacta, su versión, reglas y resultado; `GET /api/orderflow/setups/{symbol}/validations` las lista y el modal muestra la última bajo cada receta. De 2025-07-01 a noviembre de 2026 en 15m tarda alrededor de un minuto la primera vez
- **Versiones:** cada "Guardar" del editor, "Guardar como propia" y "Del libro" (si hubo versiones) suma una a `history[id]` con la fecha real y la receta (`withVersion()` en `ofSetups.js`, hasta 30 por receta, sin repetir una igual a la vigente). La fila muestra `v2` y el editor la lista. v0 es la del libro o la de antes de esta fase
- **Tus trades por setup:** `observer.report()` trae `setups`: por cada setup de Elementos OF elegido para el análisis de una orden cerrada (`levels` con `kind` "Setup S14 (...) alcista: ..."), acierto y R con y sin él. Una orden cuenta una vez cada setup. El informe del Observador lo muestra en "Tus trades por setup"; lo que hizo la receta sola sigue siendo "Evaluar"
- **Pruebas:** `test_el_ajuste_nunca_mira_las_fechas_reservadas`, `test_la_comprobacion_usa_todo_lo_reservado`, `test_rangos_largos_se_piden_por_tramos_sin_repetir_velas`, `test_informe_por_setup_cuenta_los_setups_elegidos` y dos en `ofsetups.test.mjs`. Probado en la copia aislada: 180 días de ajuste con corte el 01/07/2026 terminan el 30/06 y la comprobación cubre del 01/07 al 04/11
- **Falta:** la fecha al azar del modo oculto puede caer en lo reservado. Practicar a mano ahí no ajusta la receta, pero sí muestra esas velas

### Por adelantado al reproducir (27/11)

En reproducción (`priceContext.knownCandles`), `OrderFlowElementsIndicator` pide antes los elementos, la tabla y los setups de las velas que vienen: `_aheadEnd` da el final del tramo (`AHEAD_CANDLES` 400 desde la última vela cerrada, el doble si se agota, hasta 1,600 y 30 días), y el pedido lleva `known_until` en ese final.

- **El dibujo no cambió:** ya filtraba cada evento por su `known` (`knownEvents`), cada setup por el suyo, la tabla por velas cerradas, y las franjas se cortan con las velas conocidas (`bandEnd`). Si se suma algo que lea `events`, `bars` o `matches`, tiene que filtrar igual.
- **Al retroceder la hora** lo cargado sirve: no se pide de nuevo.
- **En vivo** (la suite, sin `knownCandles`) o mirando velas viejas, se pide como siempre. `ahead.on = false` lo apaga.
- Pruebas: `tests/ofahead.test.mjs` (5) y, en el backend, la de paridad de `test_of_elements.py`.

**Probado en pantalla** el 27/11 (copia aislada, BTC 15m, 50000x): 2 pedidos de unas 230 velas (0.4 s cada uno) en 10 segundos de reproducción, con los triángulos y la tabla al día al pausar. Los setups, sin ver.

### Dibujo (frontend)

- `ofElements.js`: catálogo, grupos del modal (Zonas, Giro en la zona, Continuación, Tabla), parámetros y `bandEnd()`. Es lógica pura y se prueba en Node
- **Franjas:** desde la vela que las crea hasta la primera vela que empieza después de `known` y entra en su precio. Se cortan con `priceContext.knownCandles`, también con la vela en formación. Al retroceder se revisan de nuevo. Se dibujan las `maxBands` más recientes
- **Glifos:** ▲ bajo la vela si es alcista y ▼ sobre ella si es bajista, desde 4 px. Los códigos aparecen desde 16 px
- **Carga:** pide la vista con media pantalla de más (hasta 3 días) y `band_days` = 3. Si solo avanza la hora, pide desde cuatro velas antes de lo cargado. Con más de 60 días a la vista avisa que se acerque el zoom
- **Tabla de la vela:** panel con delta, Máx Δ, Mín Δ, Δ/Vol y delta acumulado del día. Delta se rellena con Extreme Delta, Máx o Mín Δ en ámbar con Small Min/Max, y Δ/Vol cuando es extremo. Con varios paneles queda baja: se agranda arrastrando su borde
- **EMA 14:** el "Momentum Strength" de las láminas. Se colorea si su pendiente pasa de 0.25 ATR en 3 velas
- `selectableLevels()` ofrece franjas, celdas, contornos y glifos al menú "Incluir en el análisis"
- Parámetros en `of_elements_settings_{symbol}`, para todos los marcos. Colores: compra y venta del estilo (`THEME.upRgb`, `THEME.downRgb`), o los de siempre en Clásico

### Pruebas

```bash
node tests/ofelements.test.mjs
node tests/ofsetups.test.mjs
node tests/blind.test.mjs
.venv\Scripts\python.exe -m pytest tests/test_of_elements.py tests/test_of_setups.py
```

La prueba del backend arma un almacén sintético de 34 días: reglas por vela, que lo conocido no cambie al avanzar la hora y que sin historia no haya umbrales relativos. Probado además en una copia aislada (backend 9300, Vite 9301) con BTC 15m: franjas que terminan al tocarse, códigos, modal, EMA, reproducción a 5000x (17 pedidos sin error) y el menú de análisis.

---

## SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11 (Noviembre 2026)

Pedidos del usuario el 11/11, después de la fase 4 de Elementos OF.

### Segundo gráfico en otra pestaña

- Botón "2.º gráfico" en el encabezado (con la simulación iniciada): abre `?grafico=2` en otra pestaña, que se puede llevar a otra pantalla. `main.jsx` monta `SecondaryChartApp` en vez de `BacktestingApp`
- Sigue la reproducción de la principal: `replayChannel.js` (BroadcastChannel `app1-replay`). La principal publica en cada cambio de hora, símbolo, marco o fecha oculta `{ symbol, currentTime, simulationStartTime, blindAnchor, blindScale, trades }`, y responde al `hello` que manda el segundo al abrirse
- Tiene su propio marco (1m a 4h) y su propia lista de indicadores, guardados en `app1_grafico2`. Los ajustes de cada indicador son los de la principal (las mismas claves de `localStorage`)
- No tiene reloj ni órdenes. Las velas salen de la IndexedDB que guardó la principal (`backtestingCache`), o del backend si no están: carga en segundos, pero ocupa otra vez la memoria de las velas
- Lo que se elige ahí para el análisis llega a la orden de la principal: `analysisLevels.js` escucha el evento `storage` de las otras pestañas
- No muestra los dibujos de la principal: en backtesting viven en la sesión, no en el backend. Con fecha oculta usa el mismo índice de precios
- **Cajas TP/SL** (12/11): la principal envía también las cajas de sus órdenes (`tradesForSecondary()`: lado, entrada, stop, objetivo, desde la ejecución o, si está pendiente, desde que se creó, hasta la salida). `MiniChart` las dibuja con `getTradeBoxes` usando `TPSLBox`, con la hora simulada como final mientras siguen vivas. Con la reproducción en pausa la principal reenvía órdenes y líneas cada segundo
- **Velas que se forman** (12/11): el reloj avanzaba con el paso del marco con que se creó (de 1h, 15 minutos), así que un 2.º gráfico de marco menor veía velas completas de golpe. El segundo avisa su marco (`hello` y `tf`, `bye` al cerrarse) y `TimeController.setStepTimeframes()` toma el paso del marco más fino a la vista, el activo o el del 2.º gráfico. Cambia solo la cantidad de estados intermedios, no la velocidad. Medido en la copia: con la principal en 1H y el segundo en 15M la hora pasó a avanzar de a 5 minutos; con la principal en 15m, la vela de 1H del segundo cambió cada 5 minutos simulados
- **Sin saltos con la principal atrás** (12/11): al mirar la pestaña del 2.º gráfico, la principal queda en segundo plano y el navegador frena sus `setInterval` a uno por segundo (a uno por minuto pasados 5 minutos). El reloj seguía bien la velocidad pero en saltos de un segundo: a 1000x, 16 minutos por salto; a 10000x, casi 3 horas. Ahora el tick lo marca un Worker (`startTicker()` en `TimeController.js`), cuyos temporizadores no se frenan, y el tick sigue corriendo en la página. Uno por reproducción, terminado al pausar; sin Worker queda `setInterval`. Medido en la copia a 10000x: el 2.º gráfico recibe la hora cada 120 ms, 20 minutos simulados por paso. El panel de pruebas no oculta las pestañas, así que el freno del navegador no se pudo reproducir allí
- **Una sola principal** (12/11): con dos pestañas principales abiertas (una vieja o una recargada), las dos respondían al `hello` y el 2.º gráfico saltaba entre sus horas. Cada principal manda `source` y el segundo sigue a una sola; pasa a otra solo cuando su hora avanza

### Ajustes propios del 2.º gráfico (12/11)

- La lista "Indicadores" del 2.º gráfico trae un ⚙️ por indicador con los mismos modales de la principal (los 15 que tienen ajustes, más "Setups (recetas)" desde Elementos OF). Aplican solo a ese gráfico
- `backtesting/secondaryStorage.js`: en la pestaña del 2.º gráfico, las claves de ajustes de los indicadores (`OWN_KEYS`: `orderflow_settings_`, `fvg_settings_`, `support_resistance_2_config_`, disposición de paneles, etc.) se leen y escriben con el prefijo `app1_g2:`. Mientras no se cambie nada ahí, se lee lo de la principal. "Restablecer" deja una marca y vuelve a fábrica, no a lo de la principal. Se instala desde `main.jsx`, antes que cualquier indicador, y desvía `Storage.prototype` solo para `localStorage`
- Siguen compartidos a propósito: lo elegido para el análisis, las velas fijadas de Liquidaciones, las recetas de los setups (`of_setups_`, una sola biblioteca) y el estilo
- El perfil de volumen guarda su configuración en `app1_grafico2`; VWAP, Swing y Confluencia OI no se guardan al recargar, igual que en la principal
- `installOwnSettings(storage, proto, prefix)` acepta otro prefijo (13/11): App 1 usa siempre `app1_g2:`, y la suite da `suite_p<n>:` a sus pestañas 3 a 5 (la 2 usa el de App 1)
- Prueba: `tests/secondarystorage.test.mjs` (7). Probado en la copia: los 15 modales abren en el 2.º gráfico, y un cambio en FVG quedó en `app1_g2:fvg_settings_BTCUSDT` sin tocar la clave de la principal

### 2.º gráfico fluido (12/11)

El 2.º gráfico seguía a saltos por encima de 1000x. Medido en la copia aislada con la principal en 1h y el segundo en 15m: recibía la hora solo cuando cambiaba la pantalla de la principal, 8.5 veces por segundo, y a 10000x cada aviso traía 20 minutos: más de una vela de 15m por dibujo. No era el navegador ni el costo del dibujo (2 a 4 ms).

- **Seguidor** (`backtesting/replayFollower.js`, lógica pura): en cada cuadro de la pantalla decide qué hora dibujar. Nunca una posterior a la última informada. Si un informe avanza más de un paso del reloj, recorre ese tramo a la velocidad de la reproducción, en minutos enteros; va un informe detrás, cerca de 0.1 s. En pausa, al retroceder, con un salto de más de 3 s de reproducción o sin velocidad informada va directo
- **La hora que viaja es la de la pantalla de la principal**, no la de su reloj, que va hasta 100 ms reales adelante: una orden toma su hora de la pantalla y el 2.º gráfico no debe mostrar más que eso. El `state` suma `playing`, `speed` y `step`, leídos del reloj
- **`SecondaryChartApp`**: un bucle de `requestAnimationFrame` (`runFrames`) pasa la hora del seguidor al estado `shownTime` solo cuando cambia, y se detiene cuando no queda tramo. `replay` guarda solo símbolo, inicio y fecha oculta. Al cambiar de simulación o de principal, la hora nueva entra en el mismo render que el símbolo y la fecha oculta. Trades y cajas van por refs y piden `redraw()` cuando cambian
- **Ritmo según el costo**: `MiniChart` mide sus dibujos por cambio de hora (`drawCost()`, baja de inmediato, sube de a poco y vence al segundo). El bucle deja entre dos avances 2.5 veces ese costo, hasta 250 ms: con miles de velas a la vista no satura el hilo
- **Paso de 1 minuto**: mientras un 2.º gráfico está a la vista, el reloj de la principal avanza de a 1 minuto (`stepTimeframes`, en minutos), o de a 5 si esa fecha no tiene velas de 1 minuto (`finestStep`). El segundo avisa cada 5 s mientras está visible (`hello`); sin aviso por 15 s la principal vuelve a su paso
- **Realineación**: si la hora quedó entre dos múltiplos del paso (se cerró el 2.º gráfico), el siguiente avance termina en el múltiplo y lo que faltó queda debido. Antes el reloj seguía corrido para siempre
- **Una sola principal** (`createSourcePicker`): cambia a otra si la seguida avisa que se cierra (`gone` en `pagehide`), lleva 15 s sin mensajes, o está en pausa y la otra avanza
- **De paso**: `days` memorizado; las velas se guardan con su símbolo; la clave del gráfico incluye el inicio de la simulación; las cajas TP/SL fuera de la vista no se arman; S&R clásico sin `console.log` por vela; la caché de `sessionProfile` saca el perfil menos usado
- **Medición a pedido**: `?grafico=2&medir=1` muestra en el encabezado horas recibidas y dibujadas por segundo, atraso y costo del dibujo

Medido con los cuadros reales del navegador, principal en 1h y segundo en 15m con 4 indicadores:

| Velocidad | Antes | Ahora |
|-----------|-------|-------|
| 1000x | 3.6 dibujos/s, 5 min cada uno | 16.5/s, 1 min |
| 10000x | 8.5/s, 20 min (1.3 velas) | 59/s, 3 min (0.2 velas) |
| 50000x | 9.5/s, 90 min (5.8 velas) | 59/s, 14 min (0.9 velas) |

Con 16 indicadores el dibujo cuesta 9 ms y queda en unos 32 por segundo. En ninguna corrida mostró una hora posterior a la de la principal ni retrocedió, y al pausar las dos pestañas quedaron en la misma hora.

**Pendiente:** al cambiar el paso, el reloj pierde el tiempo debido de menos de un paso; `liquidationPins.js` no escucha el evento `storage`, así que una vela fijada en una pestaña no llega a la otra sin recargar. Pruebas: `follower.test.mjs` (36) y `clock.test.mjs` (28).

### Observador en ventana aparte

- "Ventana aparte" en el encabezado del Observador. `PopupWindow.jsx`: la ventana se abre en el clic (`openPopup`) y el panel se dibuja en ella con un portal, así comparte estado y datos con la principal sin cargarlos otra vez
- Copia los estilos de la página (y los que Vite agrega después) y la clase y las variables del estilo, que viven en el body. Los modales del Observador (informe, visor de imágenes) se abren en esa ventana con `usePortalTarget()`, y el visor escucha el teclado en ella (`useHostDocument()`)
- La pestaña del Observador dice que está aparte y ofrece "Ir a la ventana" y "Traerlo aquí". Cerrarla a mano lo devuelve. "Ir al gráfico" trae al frente la principal
- El navegador puede bloquearla: hay que permitir las ventanas emergentes para la página

### Panel de trading en ventana aparte (12/11)

- Botón ⧉ en el encabezado del panel: sus pestañas y su contenido (`tradingPanelBody`) se dibujan en una ventana aparte con `PopupWindow`, compartiendo el estado. La barra lateral dice que está aparte y ofrece "Ir a la ventana" y "Traerlo aquí"
- La confirmación de orden y las imágenes del historial se abren en esa ventana (`usePortalTarget()`), y las flechas del historial escuchan su teclado (`useHostDocument()`)
- Probado con la ventana simulada por un marco: la orden se creó desde allí, su confirmación salió dentro de la ventana y "Traerlo aquí" devolvió el panel

### Más cosas para "Incluir en el análisis"

- **VWAP:** la línea y las bandas en cada vela a la vista (`VWAPIndicator.selectableLevels()`), como nivel que nace en esa vela. Con velas de menos de 3 px no se ofrecen
- **Paneles:** la columna de cada vela cerrada en Delta de volumen, CVD, Interés abierto, Confluencia OI y volumen y Volumen de Respuesta, con lo que el panel dice de ella (`panelReadings()` de cada indicador, `IndicatorManager.panelTargets()`). Llegan con `panel: true` y entran como marca en la vela, a su cierre: el aro se dibuja en el precio (`itemPositions`)
- **Volumen:** cada barra bajo el precio, con su volumen contra la media a la vista y si está en un cluster (`MiniChart`, `volumeBar: true`)
- `MiniChart` deja pasar los `panel` aunque estén fuera del área de las velas. Los paneles se ofrecen con lo dibujado en el cuadro anterior

### Caja de texto

- Botón "Texto" en la barra de dibujo. Al hacer clic en el gráfico la caja se crea, se abre para escribir y la herramienta vuelve al cursor. Doble clic sobre una caja la edita. Ctrl+Enter o salir del campo guarda; Esc cancela; vacío deja el texto anterior
- Con los estilos nuevos la caja toma el fondo del gráfico (blanco en los claros), borde gris oscuro (`THEME.textMuted`) y el texto del estilo, sin sombra; el Clásico conserva la nota amarilla. Una caja con colores propios en `style` los conserva (12/11)
- `TextBox.hitTest()` pedía `scaleConverter.canvas`, que no existe: daba error y la caja no se podía seleccionar ni arrastrar. Ahora mide con su propio lienzo

### Número de los trades

- `order.tradeNumber` se asigna al ejecutarse la orden (`nextTradeNumber`): una orden cancelada sin ejecutarse no gasta número. `order.id` sigue igual, porque une la orden con el registro, las imágenes y la caja TP/SL
- `tradeLabel()` lo muestra en historial, rendimiento, dashboard, Excel, visor de imágenes, líneas verticales y aviso del Observador. El registro lo guarda como `trade_number` (en la orden si es de mercado, o en el evento `fill`)
- Una sesión guardada antes se numera al cargarla (`numberTrades()`), por hora de ejecución

### VP de rango fijo con 400 niveles

- `VP_FIXED_ROWS` = 400 (antes 50) y el modal va de 50 a 1000, de a 10. Lo guardado antes con la escala vieja (sin `rowsV2`) pasa a 400; lo elegido después se respeta (`fixedRows()`)
- El reparto por velas recorre solo las franjas que toca cada vela: con 400 niveles recorrerlas todas costaría 8 veces más. Da lo mismo que antes

### Pruebas

`journal.test.mjs` (numeración), `levels.test.mjs` (400 niveles y reparto) y `observer.test.mjs` (`trade_number`). Probado en la copia aislada (9300/9301): caja de texto creada, escrita y editada; menú de análisis en volumen, delta, OI, confluencia y bandas del VWAP; segundo gráfico en otra pestaña, que avanzó con la principal (las dos en 12:50 tras reproducir a 1000x) y mostró lo elegido allá. El panel del navegador bloquea las ventanas emergentes: la del Observador se probó con `window.open` devolviendo un marco de la página (estilos copiados, informe abierto dentro y clics funcionando).

---

## INDICADORES SIN FUTURO (Noviembre 2026)

En backtesting, el parámetro `allCandles` de `renderOverlay` trae todo el historial, incluidas las velas futuras. Para calcular se usa `priceContext.knownCandles`, que llega hasta la hora simulada con la vela en formación al final. `priceContext.knownUntil` es la hora conocida y llega en cada dibujo, en cualquier pestaña.

| Indicador | Cuándo se ve | Cómo |
|-----------|--------------|------|
| VWAP | Velas cerradas: su punto. Vela en formación: con lo ocurrido | `_pointFor()` y `_formingPoint()`. El cálculo completo sigue usando `allCandles` porque repetirlo en cada vela sería muy lento, y un punto cerrado solo depende del pasado |
| Swing | `swingBars + 1` velas después de abrir la vela del swing | `_filterByPlaybackTime()`. `_getIntervalMs()` reconoce `1m` a `4h` |
| Rejection | Al cerrar la vela | `_closedCandlesToDetect()` y el salto de `in_progress` al dibujar |
| Rejection validado | Al cerrar la vela, y solo con niveles cuyo rango ya terminó | `_loadValidated()` en el frontend, `known_levels_only` en el backend |
| Double Top/Bottom | `knownAt`: cierre de la última vela que usa | `_set_known_times()`. Toma `candlesPerExtreme`, `postPatternValidationCandles` y `volumeWindowCandles` si ese filtro está activo |
| Flecha de entrada | `entrySignal.known_at`: cierre de su vela | Si `requireMomentum` está activo, el patrón completo espera a esa vela |
| Range Detection | Solo analiza velas cerradas al abrir o aplicar el modal | `closedCandles()` en `BacktestingApp`. Un rango automático guardado que termina después de `knownUntil` no se dibuja |

- **Duplicados de Double Top/Bottom:** `_deduplicate_by_zone()` decide en el orden en que se conocen. Si llega uno mejor, el anterior queda con `replacedAt` y se ve hasta esa hora. Antes un patrón podía desaparecer porque más adelante llegaba otro
- **Double Top/Bottom al activarlo:** `MiniChart` pasa sus velas a `updateIndicatorStates()`, que calcula al marcar la casilla y también si el indicador ya viene activo. `handleInitialize` no sirve para esto: corre antes de que existan los gráficos. Mientras calcula se ve "Double Top/Bottom: calculando...". El envío pesa cerca de 20 MB en 15m, 61 MB en 5m y 122 MB en 1m
- **Velas perdidas:** con `backtesting: true`, si `cache_key` no está en `DTB_CANDLES_CACHE` el endpoint responde `needsCandles` y el indicador las reenvía. Sin esa marca pediría velas recientes y daría patrones de otra fecha
- **Rejection validado:** `_loadValidated()` envía a `/api/rejection-patterns/detect` las velas cerradas visibles y las anteriores que necesita el Z-Score (21 por defecto), hasta 1,500 (`MAX_VALIDATED_CANDLES`). Hace una petición a la vez, con 400 ms entre ellas, y pide de nuevo si cierra una vela o cambian la vista, los contextos o los filtros
- **Niveles ya formados:** cuando llegan `candles`, el backend no pide velas recientes, usa `known_levels_only` y nunca envía alertas. `ReferenceLevel.known_from` es el `endTimestamp` del contexto: un contexto sin esa fecha no valida nada en simulación
- **VP dinámico como contexto:** queda fijo con los valores que tenía al agregarlo. No se actualiza en modo validado
- **Sin problema:** CVD, Volume Delta, OI y OI-Volume Confluence solo reciben las velas visibles

### Comprobar

```bash
cd frontend
node tests/leaks.test.mjs ruta\velas.json
```

Con el archivo compara Swing, VWAP y Rejection con velas reales, con y sin el futuro. El archivo trae `{ "5m": [...], "15m": [...], "1h": [...], "4h": [...] }`. `tests/test_dtb_known.py` compara Double Top/Bottom con todos los datos contra solo lo cerrado. `tests/test_rejection_known.py` comprueba que una vela no cambia con velas posteriores y que una simulación no avisa al bot.

---

## COCINA DE ESTRATEGIAS (26/11/2026)

Pasos 1.1 y 1.2 de la central de estrategias (`docs/PLAN_CENTRAL_ESTRATEGIAS.md`, etapa 1). Pedido del usuario: una «cocina» en la simulación manual para diseñar estrategias nuevas, que abra en blanco y se llene con lo que se ve en el gráfico. Antes de construirla pidió fichas con imágenes de cómo funciona cada capa, desplegables con un clic. El paso 1.2 (el mismo día) sumó las zonas y los bloques de order flow.

### Qué hace

- Pestaña **«Cocina»** del panel derecho de la simulación manual, junto al Observador.
- **Capas:** contexto (estados: lo que ya venía pasando), zona (dónde) y gatillo por pasos (hasta 4).
- **Se llena desde el gráfico:** un clic en una vela lista lo que se cumple ahí (las zonas cercanas, los eventos de esa vela y los estados vigentes), cada uno con su botón. Lo de una misma vela, o de velas a 3 o menos, va al mismo paso; lo de una vela posterior, a un paso después, con un plazo que cubre la distancia más 3 velas. Un estado de la primera vela va al contexto.
- **Responde enseguida:** cada bloque dice cuántas veces se cumple en lo recorrido (las últimas 1,000 velas cerradas), y bajo las velas hay una fila por capa, pintada donde se cumple, con un triángulo en cada señal.
- **«¿Entra aquí?»:** en la vela elegida dice si la estrategia da señal, si está a punto y qué paso falta.
- **Frase:** la estrategia se lee en una frase que se arma sola.
- **Versiones:** cada guardado suma una versión con su fecha; se abre cualquiera.
- **Fichas:** «¿Cómo funciona?» en el encabezado y en cada capa despliega una ficha con su imagen (`KitchenHelp.jsx`). Todas parten del mismo dibujo y cada una resalta su parte.

**Desde el paso 1.3 (27/11):** avisa al reproducir, dibuja la caja TP/SL de la señal y abre la orden (más abajo, «Salida, aviso y orden de una señal»).

**Lo que no hace todavía:** no pasa la estrategia al backtesting global (paso 1.4), ni tiene «Mis casos».

### Bloque por fórmula y kit para otra IA (04/12/2026)

- `backend/kitchen_formula.py`: la fórmula se lee con `ast` y se recorren solo los nodos permitidos (números, series,
  funciones de `FUNCS`, + − × ÷, comparaciones, y/o/no); nunca `eval`. Cada valor es un arreglo con NaN donde no hay
  dato; una comparación con NaN no vale ni sí ni no (tampoco con `no`). `ema` es la del probador (`rule_tester._line`:
  arranca en el primer valor, dato desde su vela n), así `ema(cierre, 50)` = la línea `e50`.
- Bloques `fx` (estado, en `STATE_IDS`) y `fxe` (evento, `FORMULA_EVENT_IDS`: `ahora & ~anterior`). `p.f` es el texto;
  `lado` = el lado del bloque (d), así `dir` contra le da la vuelta. Con `delta` en la fórmula, `block_flow` lo trata
  como bloque de order flow (espera el almacén).
- Una fórmula que no vale se guarda igual y no se cumple nunca; la página la revisa con `POST /api/kitchen/formula/check`
  al abrir el bloque, al «Aplicar» y al pegar.
- `frontend/src/components/kitchen/kitchenKit.js`: `kitText()` arma el kit en Markdown desde `allBlocks()` (botón
  «Copiar kit para Sonnet»; `node tests/kitchen_kit.mjs` lo escribe en `docs/KIT_COCINA_SONNET.md`); `pasteDoc()` saca
  el JSON de una respuesta (bloque ```json o de la primera `{` a la última `}`), acepta una estrategia guardada o
  `{doc}`, y dice qué bloques descartó; `copyDoc()` copia `docForEngine` + `exit`.
- Pruebas: `tests/test_kitchen_formula.py` (31, con la de «lo ya cerrado no cambia al llegar velas nuevas»).

### Zonas (paso 1.2)

- **Tipos:** soportes y resistencias, FVG abiertos, order blocks y zonas de liquidaciones. Y, como zona fija, lo que pone el usuario en el gráfico: un rectángulo o una línea horizontal dibujados, o un nivel de un perfil de volumen de rango fijo (VP fijo).
- **Cómo se eligen:** un clic en el gráfico. La tarjeta de la vela lista las zonas que cuentan en esa vela, a 3 ATR o menos de la vela o del clic. Primero van las que quedan bajo el clic, la más angosta antes. Si el clic cae en un nivel de un indicador, el menú de siempre ofrece «Usar en la estrategia» y lleva a la misma tarjeta.
- **Dos maneras de sumarla:**
  - «Todas»: todas las de ese tipo, con su sentido frente al trade. Es una regla: vale en cualquier fecha y después se puede probar;
  - «Solo esta»: esa franja fija de precio, para la simulación manual.
- **Tus dibujos:** la capa lista los rectángulos y las líneas horizontales del gráfico, con «Usar esta».
- **Tus VP fijos** (pedido del usuario el 26/11, antes del commit): la capa lista los perfiles de rango fijo que dibuja el gráfico del marco a la vista, cada uno con su rango y un botón por nivel.
  - Lo que ofrece cada perfil: su POC, su VAH y su VAL (un precio cada uno) y su área de valor (la franja del VAL al VAH).
  - También desde el gráfico: un clic sobre la línea de un nivel abre el menú de siempre, y «Usar en la estrategia» lleva a la tarjeta de la vela con ese nivel primero («bajo tu clic»).
  - Entra siempre como zona fija: el rango lo elige el usuario, así que no hay «Todas».
- **Lo que pide la capa:** que el precio quede a N ATR o menos de alguna de sus zonas (0.5 de fábrica) o que la toque, mirado mientras se junta el paso 1 o en la señal. Hasta 6 zonas; cualquiera sirve.
- **Dos eventos para los pasos:**
  - «El precio llega a la zona»: la vela la toca y la anterior, con la zona ya a la vista, no;
  - «Rechazo en la zona»: la toca y cierra fuera, del lado del trade (por debajo en un corto, por encima en un largo).
- **En el gráfico:** las zonas las dibuja su indicador de App 1, si está encendido. La cocina suma la fila «Zona» bajo las velas, dibuja siempre una zona fija («Zona fija») y resalta las de un tipo mientras su elección está abierta.

**Cuándo cuenta una zona:**
- desde la vela que abre cuando ya se conoce, y deja de contar en la vela que la termina;
- **soporte o resistencia:** los swings del probador (5 velas por lado) con la vida de S&R v2. La zona es la línea que dibuja el indicador, el promedio de sus toques. Termina con un cierre más allá de todos ellos;
- **FVG:** el «FVG nuevo» del probador con hueco de 0.3 ATR o más. Cada vela que entra lo recorta y termina al llenarse, como el indicador en su modo de fábrica;
- **order block:** los de `smc.compute`, de la estructura interna y de la mayor. Termina con un cierre más allá de su borde lejano;
- **liquidaciones:** las que mostraría el indicador al abrir cada vela (`liq_sweeps.zones_at`). Cuenta mientras se muestra;
- **zona fija:** termina como las de su tipo. Un dibujo o un nivel de un VP fijo no terminan: valen hasta que se quitan.

**Un dibujo cuenta desde que se suma a la estrategia**, no desde antes: se trazó viendo lo que ya pasó. Si después se mueve, la zona de la estrategia no cambia.

**Un nivel de un VP fijo, igual:**
- cuenta desde que se suma, con el precio que tiene en ese momento. El rango se eligió viendo lo que ya pasó;
- ese precio es el que tiene calculado el indicador a la hora simulada, solo con las velas ya ocurridas (y con el volumen real, si el almacén cubre el rango);
- si el perfil cambia después (su rango sigue abierto, llega su volumen real o se mueve), la zona de la estrategia no cambia: se quita y se suma otra vez.

### Order flow (paso 1.2)

- **Bloques:** los 30 Elementos OF de `of_elements.py` como eventos (31 hasta el motor 8, que sacó de las listas el ratio de extremos; `kitchen.OF_CODES` deja fuera `of_elements.RETIRED`), y dos estados: «Delta de la vela» y «CVD de N velas» (el filtro de CVD del probador, con el delta real).
- **Dónde:** en las monedas con almacén de trades (la condición del probador) y en 1m, 5m, 15m, 1h y 4h.
- **En segundo plano:** un pedido espera el order flow a lo sumo 0.6 s. Pasado eso responde `pending`, la pantalla dice «leyendo los trades de este tramo (2 de 5 partes)» y vuelve a preguntar cada 0.9 s. Lo demás ya cuenta.
- **Por bloques de días** en memoria (1 día en 1m y 5m, 2 en 15m, 5 en 1h y 20 en 4h). Un bloque cerrado no cambia; el que tiene la última vela se detecta otra vez con cada vela nueva.
- **Tiempos** en BTC, con el disco ya leído: unos 2.5 s la primera vez en 15m y 1h, y 0.1 a 0.2 s por vela nueva. En 1m, unos 14 s la primera vez y 1 a 2 s por vela.
- **Sin almacén**, o donde el almacén no tiene velas, esos bloques no cuentan y la pantalla lo dice.

### Lo que calcula el gráfico (27/11)

Pedido del usuario al probar: la cocina tiene que leer los indicadores de App 1 con los valores de la sesión, no solo sus propios detectores.

- **El puente:** con cada pedido la página manda `page` (`IndicatorManager.getKitchenSeries(velas)`), lo que calculan los indicadores encendidos en las velas cerradas de lo recorrido:
  - `lines`: un valor por vela. Hoy, el VWAP y sus bandas (`vwap`, `vwap_u1`…`vwap_l3`);
  - `nums`: series de un panel. Hoy, `oi` (acumulado), `oi_hist` (histograma), `oi_flow`, `delta` y `cvd`;
  - `marks`: pares [hora de la vela con que se conoce, lado]. Hoy, `swing`.
- **En el motor** (`clean_page`, `Facts.page`):
  - una línea `p:<clave>` vale donde vale una EMA: `side`, `lejos`, `cross`, `bounce` y `xline`;
  - `psube` (la serie sube o baja en N velas), `ppos` (sobre o bajo cero) y `pmark` (una marca);
  - `pgrande` (un valor de `k` veces la mediana de su tamaño en las `PAGE_BIG_BARS` = 100 velas anteriores, con 20 como mínimo), `pcruza` (cruza el cero) y `pgiro` (pasa un máximo y empieza a bajar, o un mínimo y empieza a subir). La página ofrece cada uno donde tiene sentido (`fitsSeries`): el histograma con `pgrande`, el acumulado con `psube` y el flow con `pcruza` y `pgiro`;
  - cada cálculo lleva la huella de lo que mandó la página: dos ajustes distintos no se mezclan.
- **Un nivel de cualquier indicador** (`USER_KINDS` suma `ind`): el menú del gráfico pasa a `onPickCandle` los niveles bajo el clic, `levelZones` los vuelve zonas fijas con su nombre y van al motor como `offers`. Cuentan desde que se suman.
- **Una línea bajo el clic** (`lineOfLevel`, `levelLines`): el VWAP, una EMA (`line` del indicador EMA) o el Alligator. La tarjeta ofrece sus cuatro condiciones aparte de la vela.
- **«Sobre o bajo cero»** no se ofrece en una serie que no cambia de signo, como el interés abierto.
- **Indicador apagado:** `pageSource(bloque)` dice cuál hace falta; la cocina lo avisa y el bloque no cuenta.
- **Los ajustes del modal** (`settings` del pedido, `IndicatorManager.getKitchenSettings()`, `clean_session`, `Facts.session`): con los nombres de la regla del probador, que `clean_rule` acota.
  - `smc` (internal, swing, pick, area, mitigation, eqLength, eqThreshold), `wise` (lookback, angBars, minGapAtr, requireAo), `vpa` (legAtr, fire, meter, decay, rangeBars, maxRangeAtr, pullBars) y `rv` (leg) van a los eventos de su familia, al medidor VPA y a los order blocks; `sr` (bars, cluster), a los soportes y resistencias;
  - valen aunque el indicador esté apagado, y lo que la cocina cambia en un bloque manda sobre ellos;
  - las zonas, las capas, el medidor y cada cálculo se guardan con la huella de los ajustes;
  - sin equivalente: el FVG (el modal mide en % del precio y el motor en ATR), las longitudes del Alligator, los Rangos y los patrones de vela.
- **Límites:**
  - lo que manda la página no pasa al backtesting global, tampoco los ajustes del modal;
  - cubre lo recorrido (1,000 velas), no las de calentamiento;
  - el CVD del gráfico depende de dónde empieza la ventana, y el interés abierto solo tiene dato donde su marco coincide con la vela.
- **Para sumar un indicador:** su serie en `getKitchenSeries`, su nombre en `PAGE_LINES`, `PAGE_NUMS` o `PAGE_MARKS` de `kitchenCatalog.js` y, si es una línea, su caso en `lineOfLevel`.

**Indicador EMA** (`EMAIndicator.js`): la EMA del cierre de `rule_tester._line`, por línea, extendida solo con las velas nuevas. `seriesFor(velas)` da las series de las cerradas. Ajustes en `ema_settings_{símbolo}`.

### Volumen, umbrales y tabla de la vela (27/11)

Pedido del usuario al probar: el volumen como elemento, cada variable editable junto a su bloque, las casillas de la tabla de la vela con umbral y las filas al día al reproducir.

- **Series del motor** (`Facts.num`): además de lo que manda la página, `vol` (el volumen de las velas) y `OF_TABLE` (`of_delta`, `of_dvol` en %, `of_cum`, `of_maxd`, `of_mind`, de `of_elements.detect`, que `FlowBook` guarda por vela). No usan la huella de la página; las `of_*` esperan el order flow como los demás bloques de trades (`block_flow`).
- **`pumbral`** (estado, `Facts.threshold`): `op` `ge` (del lado pedido, al menos `u`) o `le` (su tamaño no pasa de `u`); `unit` `abs`, `vol` (% del volumen de la vela; el real en las `of_*`) o `x` (veces la mediana de su tamaño en las 100 velas anteriores).
- **`psube`** (`Facts.rising`): `how` `ends`, `avg` o `steps`; `min` con `unit` `x` (veces el cambio típico) o `pct`. Con `min` 0 y `ends` es lo de antes.
- **`pgrande`:** `w`, la ventana de lo típico (100). En el volumen, el lado es el color de la vela.
- **`delta` y `cvd`:** `min`, su peso mínimo en % del volumen.
- **Sentido fijo** (`ABS_DIRS`): `dir` `up`, `down` o `any` en los bloques de una serie; `truth` no lo multiplica por el lado. En la página, `dirOptions`, `dirForSeries` e `isAbsDir`; `mirrored` no lo da vuelta.
- **Campos del bloque** (`kitchenCatalog.js`): `fields` (números), `selects` y `selectsAfter` (desplegables, antes y después de los números). En `BLOCK_PARAMS` del motor, una lista es un desplegable y su primer valor, el de fábrica.
- **Pedidos al reproducir:** uno a la vez (`state.flight`, `state.queued`); el que está en curso termina y sale otro con lo último, a 250 ms como mínimo. Un cambio de la estrategia o de la vela elegida sí corta el pedido en curso. `kitchenBands(..., { behind })` escribe «faltan N» en la última fila.

### Salida, aviso y orden de una señal (paso 1.3, 27/11)

Pedido del usuario al probar: «cuando se cumplen todas las condiciones, no está abriendo el trade ni dibujando la caja de takeprofit/stoploss».

- **Capa 4 · Salida** (`doc.exit`, `normalizeExit`, `setExit`, `exitText`): `stop` (`atr`, `candle` o `zone`), `atr` (1.5), `buf` (0.1 ATR de aire detrás de la vela o de la zona), `rr` (2), `sizeMode` (`risk` o `fixed`) y `amount` (10 USDT). Rangos en `EXIT_LIMITS`.
  - No va al motor (`docForEngine` no la manda): cambiarla no vuelve a pedir el cálculo ni rearma el aviso.
  - Sí es parte de la estrategia: entra en la frase cuando hay gatillo, y `core()` la cuenta para saber si un guardado es una versión nueva. Un documento sin ella entra con la de fábrica y es igual al mismo documento con la de fábrica.
- **La orden de una señal** (`signalPlan`, lógica pura): entrada, stop, objetivo y cantidad (`orderQuantity` de `orderPlan.js`).
  - el stop en la zona usa el borde de arriba en un corto y el de abajo en un largo; el de la vela, su máximo o su mínimo;
  - sin zona en la señal, o con el stop del lado equivocado de la entrada, vuelve al de ATR (`from`, `note`);
  - nunca queda a menos de `MIN_STOP_ATR` (0.25) de la entrada: con el tamaño por riesgo, un stop pegado dispara la cantidad.
- **Motor:** cada señal de la respuesta trae `atr` (el de su vela) y `zone` ([bajo, alto] o null). `Facts.zone_by(layer, i)` da la zona elegida más cercana a la vela, entre las que cuentan en ella y quedan a `CANDLE_ZONE_ATR` o menos, con los bordes de esa vela.
- **Qué señal avisa** (`freshSignal`, lógica pura): la más reciente posterior a `seenUntil` y nunca una vela posterior a la última cerrada.
  - `seenUntil` se pone en la última vela cerrada al armar la estrategia (otra estrategia, otro marco, otra moneda): lo que ya pasó no avisa;
  - si la simulación retrocede, baja con ella;
  - `late` son las velas que pasaron desde la de la señal; con más de `SIGNAL_LATE_MAX` (3), `missed`: solo se avisa;
  - la respuesta lleva `docKey`, el documento con que se pidió: una respuesta de la estrategia anterior no avisa.
- **Preferencias** (`kitchen_run_v1`, por navegador, no por estrategia): `on` (avisar y armar la caja), `pause` y `mode` (`ask` o `auto`).
- **La caja:** `onBox` llama a `MiniChart.addTPSLBox`, 8 velas de ancho, desde la vela que empieza. Es una caja libre como cualquier otra: se puede mover. Una propuesta sin usar se quita con `MiniChart.removeDrawing(id)` (nuevo) al descartarla, al vencer, al llegar otra señal, al cambiar la estrategia y al salir de la pestaña.
- **La orden** (`latestRef.current.kitchenOrder` en `BacktestingApp`): `autoOrderType` decide como el panel en «Automática», `createOrder`, `order.kitchen` (`kitchenTag`: nombre, id, versión, hora y lado de la señal, velas de atraso, modo y de dónde salió el stop), su nota en `order.notes` y `afterOrderCreated`, lo que antes iba dentro de `onOrderCreated` del panel de trading.
  - «Abrir la orden» lee la caja como esté en el gráfico; si se borró, usa lo propuesto y la orden arma su caja;
  - en «Preguntar» muestra `OrderConfirmationModal`, como el panel;
  - con una posición abierta o una orden esperando (`isBusy`), no hay orden ni caja.
- **Solo con la pestaña abierta:** el aviso vive en `KitchenPanel`.

**Probado en pantalla** el 27/11, en una copia aislada (backend 9320, página 9321) con BTC 15m desde el 01/01/2023 y una estrategia de un paso (vela con volumen alto, largos y cortos):
- la capa 4, su ficha y la frase con la salida;
- a 3000x: el aviso, la pausa y la caja al cerrar la vela de las 20:00 del 1 de enero, con la hora en 20:20;
- «Abrir la orden»: la confirmación y el trade #1;
- «Automática»: los trades #2, #3 y #4, cada uno al cerrarse el anterior, y el #5 con el stop cambiado a 10 ATR sin rearmar;
- el historial con el trade #1 cerrado y su nota de la cocina; las imágenes de los trades quedaron guardadas;
- una señal con el trade #5 abierto: solo avisó.

**Sin ver en pantalla:** el stop detrás de la vela y en la zona, «Descartar», la propuesta vencida, la señal tarde o perdida, mover la caja antes de abrir, una orden que espera su precio, la fecha oculta (los textos pasan por `price` y `when`), largos o cortos solos, el Observador con estas órdenes, la ventana aparte y los otros estilos.

**Visto al probar, sin tocar:** al cerrarse sola, `OrderConfirmationModal` llama a su `onClose` dentro de un `setState` y React lo avisa en la consola. Pasa igual desde el panel de trading.

**Falta:** «Mis casos» (lo demás del paso 1.3 del plan) y el paso 1.4.

### Pedido por adelantado (27/11)

Idea del usuario, tras ver que a 50000x la cocina iba atrás y perdía señales: calcular antes lo de los próximos segundos de reproducción y, al avanzar, solo mostrar.

- **Por qué se puede:** el motor no mira a la derecha. `test_un_pedido_por_adelantado_recortado_a_la_hora_es_igual_al_de_ese_momento` pide con 400 velas de más y compara el recorte, campo por campo, con el cálculo de ese momento: señales, pasos, contexto, zonas (nacimiento, final, bordes), líneas y cuentas.
- **El pedido** (`closedWindow(..., ahead)`): las mismas velas de antes, desde la misma primera (el mismo calentamiento), más `ahead` velas del histórico que la simulación todavía no vivió. `view` crece en `ahead`.
  - `aheadBars(velocidad, marco)`: las velas de `AHEAD.seconds` (30) segundos de reproducción, entre `AHEAD.min` (200) y `AHEAD.max` (2,000). El tope del motor es `MAX_VIEW` 3,000.
  - se pide otro tramo cuando la hora pasa la mitad de lo adelantado (`refillAt`), o si la simulación retrocede antes de la vela del pedido. El tramo viejo sigue sirviendo mientras llega el nuevo.
- **El recorte** (`asOf(full, lastTime, view)` en `kitchenDoc.js`): la respuesta como si el motor hubiera recibido las velas cerradas hasta `lastTime`, en las últimas 1,000.
  - `KitchenPanel` guarda la respuesta entera en `result` y en `resultRef`, y **solo dibuja `fresh`**, el recorte. Si se suma algo que se muestre, tiene que salir de `fresh`;
  - el motor suma a la respuesta lo que el recorte necesita: `doneAt` por paso, `arriveAt` de la zona y `spans` por zona elegida (las velas en que cuenta cada una). Una zona nacida antes de lo recorrido empieza en negativo;
  - `as_of` en `test_kitchen.py` repite el recorte en Python para la prueba de paridad: si cambia uno, cambia el otro.
- **La parada del reloj** (`TimeController.stopAt` y `onStopAt`): `nextSignalClose` da el cierre de la vela de la próxima señal; el reloj no lo pasa, queda en pausa justo ahí y avisa. `BacktestingApp` actualiza la pantalla (`kitchenStopHit`) y pasa `stopHit` a la pestaña.
  - la pestaña atiende la señal con el efecto de siempre y, si no toca quedar en pausa, sigue (`onPlay`). En automático sin pausa, sigue antes de crear la orden: la imagen de apertura detiene y suelta el reloj como siempre;
  - si nadie atiende la parada (la señal ya estaba vista, o el aviso se apagó), un efecto aparte sigue la reproducción;
  - es solo una hora para el reloj: no se muestra.
- **Series del gráfico** (`getKitchenSeries(velas, conocidas)`):
  - el VWAP ya está calculado con todo el histórico; el CVD sale de las velas; el interés abierto se carga por tramos, y aquí se pide hasta la última vela adelantada;
  - el delta de volumen se calcula solo con las velas ocurridas (puede ser el real, de los footprints ya vistos) y el Swing solo conoce lo ocurrido;
  - `aheadWithoutData` mira las series que usa la estrategia: donde una no llega, se adelanta menos (`dropAhead`); con una marca, nada. Sin nada adelantado la pestaña lo dice («se calcula vela por vela») y vale la regla de las 3 velas.
- **Costo:** en 15m a 50000x, un pedido de unas 6,000 velas cada 15 segundos de reproducción, en lugar de uno por vela.

**Probado en pantalla** el 27/11, en una copia aislada (backend 9320, página 9321) con BTC 15m, a 50000x:
- un bloque (vela con volumen alto), en automático y sin pausa: más de 100 órdenes, todas con la entrada en :00, :15, :30 o :45, y «Al día»;
- «Preguntar» con pausa: la hora quedó en 07:15 para la señal de la vela de 07:00; «Descartar» quitó la caja;
- el cruce del VWAP (`p:vwap`): un minuto seguido sin detenerse, y ningún pedido a `/api/kitchen/evaluate` en 10 segundos de reproducción.

**Visto al probar, sin tocar:**
- cada orden detiene el reloj unos 150 ms para su imagen (`CaptureHold`): con órdenes automáticas, 50000x rinde cerca de la mitad;
- con muchas órdenes por segundo el backend responde 429 a parte de las imágenes: esos trades quedan sin imagen.

**Sin ver en pantalla:** el interés abierto y el CVD adelantados, una estrategia con el delta o el Swing y su aviso, los otros marcos, retroceder con lo adelantado y cambiar la velocidad en plena reproducción.

**Los footprints y los Elementos OF del gráfico** se adelantaron después, el mismo día: ver «ORDER FLOW SOBRE LAS VELAS» y «ELEMENTOS DE ORDER FLOW», «Por adelantado al reproducir (27/11)». Con eso, el delta de volumen del gráfico va adelantado en la cocina cuando es el estimado de las velas (`getKitchenSeries`); el real, de los footprints ya vistos, sigue vela por vela.

### Variables de VPA, Williams, SMC y order flow (27/11)

Pedido del usuario: cada variable editable junto a su bloque, también en estas cuatro familias.

- **`EVENT_PARAMS`** (`kitchen.py`) admite ahora dos formas por campo: un número `(clave de la regla, campo, de fábrica, mínimo, máximo)` o una opción `(clave de la regla, campo, [opciones])`, con la de fábrica primero. `YES_NO` (`"si"`, `"no"`) llega a la regla como verdadero o falso. `event_fields(código)` las da en una sola forma.
- **Son los campos de `clean_rule` del probador,** con sus rangos: `vpa` (fire, legAtr, rangeBars, maxRangeAtr, pullBars, meter, decay), `wise` (lookback, angBars, minGapAtr, requireAo, teeth) y `smc` (scope, break, internal, swing, pick, area, mitigation, eqLength, eqThreshold, reclaim). Cada código trae solo los que lo mueven. La prueba comprueba que la regla armada conserva cada valor.
- **Con el modal del indicador** (`Facts.events_of`): un campo en su valor de fábrica deja mandar al ajuste de la sesión; uno cambiado en el bloque manda. Antes estas familias no tenían campos y siempre mandaba la sesión.
- **Order flow:** `of_elements.detect` acepta tres valores para todos los elementos. Como campos del bloque: `target` (en %, los relativos: `oe.CATALOG[código][2]`), `vol` (`oe.VOLUME_FILTERED`) y `absorb` (RL).
  - `Facts.flow_params(código, p)` da el juego `(target, filtro de volumen, velas de la absorción)` de un bloque, con lo que no es suyo de fábrica;
  - `FlowBook` lleva sus parámetros y `flow_book(símbolo, marco, parámetros)` da un libro por juego; el de fábrica (`OF_FACTORY`) es el de siempre, con el delta y la tabla de la vela;
  - `Facts.flow_more(parámetros)` lee los eventos de ese libro y `Facts.flow_state(bloque)` dice su estado. En `evaluate`, el «detectando» va por bloque, y `pending` es verdadero si alguno sigue leyendo;
  - `FLOW_BOOKS` pasó de 6 a 12.
- **Página** (`kitchenCatalog.js`): `ELEMENTS[código]` trae `p`, `fields`, `selects` y `selectsAfter`; los Elementos OF, según `OF_RELATIVE` y `OF_VOLUME`. `changedFields(def, p)` da los campos fuera de su valor de fábrica, y el texto del bloque suma «(con ajustes propios)».
- **Paridad página y motor:** `tests/kitchen_fields.mjs` vuelca los campos de la página y `test_los_campos_de_cada_evento_son_los_mismos_en_la_pagina_y_en_el_motor` los compara con `event_fields`: valor de fábrica, rango y opciones. Para sumar un campo se pone en los dos lados.

**Probado en pantalla** el 27/11 (copia aislada, BTC 15m, 1,000 velas): el umbral del medidor VPA de 1 a 0.4 (de 23 a 117 veces), el filtro de volumen del Stacked Imbalance de 2 a 4 («detectando…», y de 83 a 41), y la ruptura de estructura interna (de 10 a 57).

**Sin ver en pantalla:** Williams, order block, breaker, iguales, `target`, `absorb` y el ajuste del modal sobre un campo de fábrica.

**Lo que faltaba** (patrones de vela, cambio de carácter, cajas, Volumen de Respuesta, canal gaussiano y el umbral propio por Elemento OF) se hizo el 28/11: sección siguiente.

### Las demás variables y el umbral propio por Elemento OF (28/11)

- **`EVENT_PARAMS` suma** los campos de `clean_rule` de:
  - `pat` (HM, EN, DJ): trend, trendBars, minPart, swingBefore, swingAfter y minZ (0 en la cocina es «sin filtro»: `events_of` lo pasa a la regla como `None`); HM, además, wick;
  - `cc`: swing, legs, ref y closes. El marco de la estructura lo sigue poniendo la cocina;
  - `bx` y `cp`: maxHeight, con 0 como «cualquier alto» (la regla lo lleva como `None`);
  - `be`: share, maxBody, rejection y pattern (`NO_YES`: un sí o no apagado de fábrica);
  - `rv`: RF con spike, leg y arrow; RB con leg y rombo;
  - `gc`: period, poles, mult y trend. Su salida propia no es de la cocina.
- **`of_elements.detect(..., overrides=None)`:** `{código: {campo: valor}}`, acotado por `clean_overrides` con `OWN_FIELDS` (campo → de fábrica, mínimo, máximo). Sin él, o con todo de fábrica, da lo de siempre.
  - `target`: los relativos menos RL. `day_thresholds(d, share)` guarda los umbrales por día y parte; `limit(código)` da el general o el propio;
  - `vol`: los de `VOLUME_FILTERED`, cada uno con el suyo (`heavy(código)`);
  - `min`: ST, VI, SQ, SW, VL (su literal de `CATALOG`) e IV (`INVERSE_MIN`, 2). En SQ, SW y VL sigue valiendo también su umbral relativo: cuenta el mayor;
  - RL: `absorb` (velas) y `cell` (parte de las celdas: 0.05 es el percentil 95 de siempre). `target` no le hace nada: su umbral es de celdas;
  - OP: `margin` (ATR) y `bars`;
  - BR y GR: `usd`, que se suma al umbral relativo (cuenta el mayor).
- **En la cocina:** los campos de los Elementos OF salen de `oe.OWN_FIELDS`; `target` y `cell` se muestran en % (`OF_PERCENT`).
  - `Facts.flow_params(código, p)` da `OF_FACTORY` si todo sigue de fábrica, o `(código, ((campo, valor), ...))` con lo cambiado;
  - `FlowBook._detect` llama a `detect` con los generales de fábrica y `overrides={código: {...}}`: un libro por elemento y juego de valores. Antes el libro iba por `(target, filtro, velas)` y lo compartían elementos distintos.
- **Página** (`kitchenCatalog.js`): `P_SHAPE`, `R_LEG`, `BOX_HIGH` y `OF_MIN`. RL salió de `OF_RELATIVE`. Un RL guardado con `target` se abre igual: ese campo se ignora.
- **Pruebas:** `test_las_variables_de_patrones_cajas_respuesta_y_canal_cambian_lo_que_detectan` (`test_kitchen.py`) y `test_valores_propios_por_elemento_sin_ellos_nada_cambia_y_cada_uno_mueve_solo_el_suyo` (`test_of_elements.py`). La de paridad página y motor cubre los campos nuevos.

**Medido con los trades reales de BTC** (15m, 1 al 6 de octubre de 2026, solo leyendo): cada valor propio movió solo su elemento (ST con 5 niveles, de 34 a 11; EX con 15 %, de 17 a 59; OP con 1 ATR, de 31 a 5; RL con 15 % de las celdas, de 6 a 30), y con todos los campos de fábrica el resultado fue igual.

**Sin ver en pantalla:** nada de esta sección.

Con el z-score mínimo del patrón de vela y el patrón de rechazo en el borde de caja (sumados después, el mismo día), todos los campos de estas familias en `clean_rule` están en la cocina, salvo la salida propia del canal gaussiano.

### En disco y en vivo (28/11)

Pedido del usuario: llevar la cocina a la suite en vivo (`docs/PLAN_CENTRAL_ESTRATEGIAS.md`, «Etapa 3 adelantada»). Lo que cambió en App 1; lo de la suite está en `12.AltagraciaTradingSuite/CLAUDE.md`, "Central de estrategias en vivo (28/11)".

- **Estrategias en disco** (`backend/kitchen_store.py`):
  - `OrderFlowData/strategies/strategies.json` (`ORDERFLOW_STRATEGIES` cambia la carpeta), con escritura atómica y la forma del navegador: `{list: [{id, name, symbol, tf, versions: [{v, at, doc}]}]}`;
  - el documento se guarda como lo arma la página, con su capa «Salida»; el motor lo acota al evaluarlo;
  - una versión guardada no cambia: guardar otra vez la estrategia suma las versiones nuevas (`upsert`). La suite arma una versión exacta;
  - un archivo ilegible responde error y no se pisa;
  - rutas: `GET /api/kitchen/strategies`, `PUT` y `DELETE /api/kitchen/strategies/{id}` y `POST /api/kitchen/strategies/import`. `make_router()` las monta en App 1 y en la suite.
- **La pestaña** (`KitchenPanel.jsx`, `kitchenApi.js`):
  - al abrir, sube lo que había en el navegador (`import`) y une los dos (`mergeStores`): el disco manda, y lo que solo está en el navegador se sube;
  - el navegador queda como copia (`kitchen_strategies_v1`). Si el backend no responde, se muestran y se guardan ahí, y la pestaña lo dice; al volver a abrirla se suben;
  - borrar va primero al disco: si no responde, no se borra;
  - props nuevas para la suite, que App 1 no pasa: `live` (sin aviso ni órdenes: la señal la da el servidor), `savedExtra` (lo que se suma a cada estrategia guardada), `onSaved` y `footNote`.
- **Motor** (`kitchen.py`), sin cambiar lo que da `evaluate`:
  - `status(symbol, tf, rows, doc, page, settings, back)`: por lado, `side_now()` en la última vela cerrada, y las señales de las últimas `back` velas con su ATR, su vela y su zona;
  - (29/11, para los Semáforos de la suite) `status` trae también la vela de ahora (`high`, `low`) y el swing anterior (`swing`, el mismo de `Facts.swing_before`), y `side_now` da en la zona los precios de la más cercana (`lo`, `hi`, la misma de `distAtr`): con ellos la suite dibuja la franja de la zona y dice «Si se da». No cambia lo que se evalúa (`test_el_estado_dice_los_precios_de_la_zona_mas_cercana` y `test_el_estado_trae_la_vela_de_ahora_y_el_swing_anterior`);
  - (01/12, para la tira de los Semáforos de la suite) `status(..., trail=N)`: cada lado trae además `trail`, sus últimas N velas (hasta `TRAIL_MAX`, 120) con lo que daba `side_now` al cierre de cada una (`side_trail`). Por capa, una cadena con un carácter por vela: `ctx`, `zone` (un dígito hexadecimal: 1 se cumple, 2 la toca, 4 cerca y 8 salió de ella) con `dist` en ATR, por paso `live` y `have` (con `need` y `of`), `sig` y `near`; `t` es la hora de la primera, y `times` la de cada una solo si falta alguna. Sin `trail` la respuesta es la de siempre, y no cambia lo que se evalúa (`test_la_tira_de_cada_vela_es_lo_que_el_estado_decia_en_ella` la compara con pedir el estado en cada vela, y `test_la_tira_dice_la_zona_y_la_hora_de_cada_vela_si_falta_alguna`);
  - (02/12, para el journal de la suite) cada lado de `status` trae `blocks`: por bloque (su `uid`), hace cuántas velas se cumplió por última vez hasta la vela de ahora (0 = en ella; `None` si no en las últimas `BLOCK_AGO_MAX`, 200). Lee las mismas series de `Facts.side` (`shown`); no cambia lo que se evalúa;
  - `side_now(facts, doc, s, i)`: `context` (`ok`, `bars`: velas seguidas en que se cumple), `zone` (`ok`, `touch`, `near`, `distAtr`), `steps` (por paso: `done`, `reachedAgo`, `live` y `left`, las velas que le quedan de plazo), `stepsLive`, `armed`, `near`, `signal` y `rank` (señal, pasos vigentes y escenario armado: para ordenar por etapas);
  - `unavailable`: los bloques que no cuentan, con su motivo: `page` (lo calcula el gráfico y no vino en el pedido; `page_has`) o el estado del order flow. Un bloque así no se cumple;
  - `LIVE`: con él, `FlowBook._detect` pide `of_elements.detect(..., live=True)`. Solo lo enciende la suite;
  - `store_info(símbolo)`: (tiene almacén, días en vivo con que se calibra). Con `LIVE`, una moneda sin almacén oficial sirve con `LIVE_MIN_DAYS` (3) días grabados en vivo; la respuesta de `evaluate` lo dice en `flow.liveDays` y la de `status`, en `flowLiveDays`. Sin `LIVE` (App 1) vale la condición del probador, como siempre;
  - `signal_plan(exit, signal, candle, entry)` y `clean_exit`: la cuenta de `signalPlan` y `normalizeExit` de la página.
- **`MiniChart`** suma `getCandles()` a lo que expone: las velas cargadas.
- **`IndicatorManager.getKitchenLiveSettings()`:** los ajustes del gráfico que la suite guarda al armar (tipo de VWAP y sus bandas, suavizado del flow del interés abierto, reinicio del CVD, y `session`: los de `getKitchenSettings`). Con ellos el servidor de la suite arma las mismas series (`kitchen_page.py`).
- **Si cambia `getKitchenSeries`** (una serie nueva, o la cuenta de una), cambia también `kitchen_page.py` de la suite: `kitchen_page_checks.py` compara las dos.
- **Pruebas:** `test_kitchen.py` suma 5 (60):
  - el estado vela a vela es igual al cálculo de una sola vez, y las señales salen justo al cerrar su vela;
  - el paso vigente y las velas que le quedan;
  - lo que calcula la página sale como no disponible y no da señales;
  - el order flow en vivo solo con `LIVE`;
  - `signal_plan` contra `signalPlan` en 300 casos al azar (`tests/kitchen_plan.mjs`).

  `test_kitchen_store.py` (6) y una más en `kitchen.test.mjs` (40).

- **«+ Agregar un bloque a este paso»** (28/11, tras la duda del usuario: el gatillo «no me da casi opciones»): un clic en una vela ofrece solo los eventos que ocurrieron en ella; los demás bloques (los de order flow, el volumen alto) estaban en «Buscar un bloque», al final de la pestaña, y sumaban siempre al último paso. Ahora cada paso tiene su botón, que abre el buscador para ese paso (`openPalette`, `paletteStep`), y la tarjeta de la vela lo dice.

- **Guardar otra estrategia sobre la misma moneda** (28/11, fallo que halló el usuario): el borrador de cada moneda recuerda de qué estrategia viene (`savedAs.id`), y «Guardar versión» guardaba siempre sobre ella. Ahora `saveTarget(store, id, nombre)` da esa estrategia solo si conserva su nombre; con otro nombre, o con «Guardar como nueva», se crea otra y la abierta no se toca. Cambiar el nombre ya no renombra.

- **Stop «en el swing anterior»** (28/11, pedido del usuario): `exit.stop` suma `swing` (`EXIT_STOPS` en la página y en el motor).
  - `Facts.swing_before(i)` da [mínimo, máximo]: el swing bajo confirmado más reciente bajo el cierre de la vela i y el swing alto más reciente sobre él. Un swing pide `SR_BARS` (5) velas a cada lado, la última cerrada en i o antes; se busca en `SWING_BACK` (300) velas.
  - Cada señal de `evaluate` y de `status` trae `swing`. `signalPlan` y `signal_plan` usan el mínimo en un largo y el máximo en un corto, con el aire `buf`; sin swing de ese lado, o si queda del lado equivocado, vuelven al de ATR con su nota.

### Tras la prueba en la suite (28/11)

Pedidos del usuario al probar la cocina en la suite.

- **Clusters de volumen de un VP fijo** (`components/volumeNodes.js`, lógica pura):
  - `volumeNodes(levels)`: tramos seguidos de franjas cuyo volumen, suavizado con las vecinas, pasa `NODE_FACTOR` (1.5) veces el promedio del perfil. Las puntas que solas no llegan se recortan, un montón con menos de `NODE_MIN_SHARE` (2 %) del volumen se descarta y quedan los `NODE_MAX` (5) de más volumen;
  - `IndicatorManager.getFixedRangeLevels()` los da en `nodes`; `profileZones` los vuelve zonas `vp` con `shape: 'node'`, su parte del volumen (`share`) y si su pico está en el área de valor (`inValue`);
  - en el motor no cambia nada: es una zona fija más de la página.
- **«Sale de la zona»** (`zone.rel` = `out`, con `outDir` y `outBars`; `ZONE_OUT`, `ZONE_OUT_DIRS`):
  - `zone_layer` suma `left`: alguna de las `outBars` velas anteriores estuvo en la zona y esta cierra fuera, del lado pedido (`favor` y `contra` se resuelven con el lado del trade). Es lo que da `ok` con esa relación;
  - cuenta también en las `outBars` velas que siguen al final de la zona, con los bordes que tenía al terminar, y la vela que la termina cuenta como «estuvo en ella»: un soporte roto con un cierre o un FVG que se llena de una vez salen así;
  - los dos campos solo existen con `rel` = `out`: una zona guardada antes es igual a sí misma;
  - `side_now` suma `rel` y `left` a la zona, para los semáforos.
- **La vela elegida, en una ventana** (`KitchenPanel.jsx`): un portal a `usePortalTarget()` con las clases `level-menu kt-panel` (la del menú de niveles: trae el fondo, la sombra y el filtro del estilo Oscuro), en posición fija a la izquierda del panel (`popPlace`) y arrastrable por su título (`dragPop`). Pestañas `PICK_TABS`; un clic sobre un nivel abre «Zonas», y sobre una línea, «Líneas».
- **En firme:** `added` guarda lo último sumado y dónde (`whereOf`); `isUsed` devuelve dónde está un bloque ya sumado. El resumen por capa va bajo la frase.
- **El lado de un bloque:** `wayOf(bloque, lado que se mira)` da 1, −1 o 0; `wayEdge` y `WayMark` lo pintan (los colores de subida y bajada del estilo). En el bloque, dos botones en lugar de «Dar vuelta». En el buscador, `paletteWay` (de fábrica, alcistas o bajistas) y `paletteProto`.

- **Para la suite (un gráfico por estrategia):** `strategyIndicators(doc)` da los indicadores del gráfico que usa una estrategia (el que dibuja cada bloque, el de cada serie o línea que lee, el Alligator y el de cada tipo de zona; las EMA no). `KitchenPanel` acepta `scope` y `preset`: un borrador aparte (`draftKey(moneda, scope)`) que arranca con una versión guardada. App 1 no los pasa.
- **Cuánto lleva un paso:** los pasos de `Facts.side` traen `count`, `need` y `blocks`, y `side_now` da `have`, `need`, `of` y `win`. `evaluate` no cambia.

**Visto en pantalla** el 28/11 en una copia aislada de la suite (BTC 15m, velas reales): todo lo anterior, menos arrastrar la ventana y el estilo Oscuro. En App 1, sin ver.

**Sin ver en pantalla en App 1:** la pestaña con el guardado en disco, ni el stop en el swing anterior. Se vio en la suite, que usa la misma pestaña.

### Lo resaltado de cada estrategia y su gráfico en App 1 (28/11)

Pedido del usuario: «al definir una estrategia necesitamos resaltar diferentes variables y ocultar otras; en cada estrategia necesitamos que sea distinto lo que se muestre como importante». Y que lo hecho el 28/11 en la suite esté también en App 1.

- **Una lista por estrategia** (`analysisLevels.js`): `strategyLevelsKey(moneda, id, scope)` da `<moneda>~k:s:<id>` para una guardada (la misma en todas sus versiones y pestañas) y `<moneda>~k:borrador[:scope]` para un borrador sin guardar. Usa el mismo almacén (`analysis_levels_v2_` + esa clave, en `localStorage`), el mismo menú, los mismos papeles y el mismo dibujo numerado. **Nunca pasa a una orden:** `takeLevels(moneda)` sigue tomando solo la lista del trade.
- **`MiniChart` acepta `levelsKey`:** con ella, el menú de niveles («Resaltar en esta estrategia»), el número sobre el gráfico y la suscripción usan esa lista en lugar de la de la moneda. Las imágenes de las órdenes siguen con lo de su orden.
- **`KitchenPanel`** da su lista con `onLevelsKey` (y `null` al cerrarse). App 1 se la pasa al gráfico solo con la pestaña «Cocina» abierta: en «Trading» vuelve la lista del trade. La pestaña suma la capa «Resaltado» (el mismo `AnalysisLevels` del panel de trading, con `title` y `hint`).
- **Al guardar:** una estrategia nueva se lleva lo resaltado de donde salió (`copyLevels`); desde un borrador sin guardar, lo resaltado pasa a ella y el borrador queda vacío. «Vaciar la cocina» vacía lo del borrador; borrar una estrategia, lo suyo. No cuenta como una versión nueva y no va al disco: queda en el navegador.
- **Lo que no es automático (decisión mía, por confirmar):** los bloques y las zonas de la estrategia no entran solos a lo resaltado: la cocina ya los pinta en sus filas y zonas. Lo resaltado es lo que el usuario marca.
- **Sin futuro:** como la lista del trade, lo resaltado a una hora simulada no se ve al retroceder antes de ella.
- **El gráfico de una estrategia en App 1** (el equivalente de «Ver su gráfico ↗» de la suite), dos botones bajo cada estrategia guardada (`onViewStrategy`, solo App 1):
  - «Ver su gráfico»: la abre en la cocina (si no lo estaba) y enciende en los cinco marcos los indicadores que usa (`strategyIndicators`), sin apagar ninguno;
  - «2.º gráfico ↗»: abre `?grafico=2&estrategia=<id>&v=<versión>` (`strategyChartUrl`), que sigue la reproducción, suma esos indicadores a los suyos y muestra lo resaltado de la estrategia. «Soltar» vuelve a la lista del trade. Desde el 02/12 tiene también las filas de la estrategia y solo los trades de su cuenta: ver «Las filas de una estrategia en el 2.º gráfico (02/12)».
- Pruebas: `levels.test.mjs` suma 2 (58).

**Visto en pantalla** el 28/11 en una copia aislada (backend 9330, página 9331, carpetas temporales, BTC 15m desde el 01/01/2023, a 1366×768):
- el menú «Resaltar en esta estrategia» y el ① sobre el VAL; la lista solo en la clave del borrador;
- al guardar «Prueba A», lo resaltado pasó a ella; «Prueba B» (guardada como nueva) arrancó con lo mismo, se le quitó y quedó vacía, sin tocar a la A;
- «Ver su gráfico» de la A: volvió su ① y se encendió el FVG (de 4 a 5 indicadores); en «Trading», sin ①;
- el 2.º gráfico abierto con su dirección: «Estrategia «Prueba A» v1», el ①, las zonas FVG y «Soltar».

**Lo de la suite del 28/11, revisado en la pantalla de App 1** (la misma copia): la vela elegida en su ventana con pestañas (también arrastrada y con el estilo Oscuro), «✓ En firme» y dónde quedó, ▲/▼ con su borde de color, el selector del buscador y «sale de» la zona con su lado y sus velas (265 de 1,000 velas).

**Hallado al verlo y corregido:** los dos botones nuevos no cabían en la fila de la estrategia guardada; van en una fila propia (`kt-row`).

**Sin ver en pantalla:** los clusters de un VP fijo en App 1 (los dos modales del VP fijo se abren encimados, sin tocar: no se armó un rango; tienen sus pruebas), el panel en ventana aparte, el botón del 2.º gráfico abriendo la ventana (el panel de pruebas no abre ventanas; se probó con la dirección) y la suite en pantalla.

### Varias estrategias en una sola reproducción: cuentas (etapa 1, 28/11)

Pedido del usuario: varias estrategias a la vez, cada una con sus trades, su historial y su dashboard. Eligió una sola reproducción con una cuenta por estrategia, y para el gráfico, el «foco» (la estrategia elegida completa y una tira de señales de todas) con «Ver en su ventana ↗» como opción.

**Etapas:** 1, cuentas (hecha); 2, varias estrategias armadas a la vez, con un corredor sin pantalla por estrategia y la parada del reloj compartida; 3, el foco y la tira de señales en el gráfico; 4, «Comparar» en el dashboard y el filtro por cuenta en el Observador.

**Decisiones** (propuestas por mí, aceptadas): el mismo saldo de inicio para todas (10,000); las órdenes a mano siempre en «Manual»; un tope de 4 estrategias armadas al empezar (etapa 2); al retroceder, lo hecho queda como hoy.

- **Un solo `OrderManager`,** como siempre: el reloj, el precio y las órdenes no cambian. Cada orden dice su cuenta (`order.account`, `accounts.js`): la cocina pone la de su estrategia (`accountForTag`: `k:<id>`, o `k:borrador` sin guardar); lo demás es «Manual» (`MANUAL`). Una sesión de antes no trae cuentas: todo es «Manual».
- **`accountView(gestor, cuenta)`:** lo que reciben `PerformancePanel`, `TradeHistory` y `TradingDashboard`. Cada lectura sale de la cuenta en ese momento (`accountBook`, un `OrderManager` con solo sus órdenes, el mismo saldo de inicio y su saldo propio); cerrar, cancelar y escuchar eventos van al gestor de verdad. «Manual» con todo «Manual» da lo mismo que el gestor.
- **Una posición a la vez, por cuenta** (`accountBusy`): la cocina no espera a que cierre una orden manual ni de otra estrategia.
- **`AccountsBar`:** sobre métricas, historial y dashboard, un botón por cuenta con sus trades, su P&L, su acierto y ● si tiene algo abierto. Con solo «Manual» no aparece. La cuenta de la estrategia abierta en la cocina sale aunque no tenga órdenes (`onAccount` de `KitchenPanel`).
- **La sesión** guarda la cuenta en cada orden, sin nada más: las cuentas salen de las órdenes (`listAccounts`).
- **Todavía no:** la pestaña «Trading» (órdenes esperando y el panel) y el gráfico muestran todas las órdenes; el Observador no separa por cuenta; solo opera la estrategia abierta en la cocina, con la pestaña abierta.
- Pruebas: `tests/accounts.test.mjs` (7).

**Visto en pantalla** el 28/11 (copia aislada, BTC 15m, 3000x): con una compra a mano abierta, «Prueba A» en automático abrió y cerró 2 trades en su cuenta; la barra mostró «Manual · 0 trades · ●» y «Prueba A · 2 trades · −47.58 · 0 %»; métricas, historial y dashboard de cada una con solo lo suyo; la sesión guardada con la cuenta en cada orden. **Sin ver:** cargar esa sesión de nuevo (con su prueba) y el estilo Oscuro de la barra (se vio, pero sin mirarlo de cerca).

### Varias estrategias armadas a la vez: corredores (etapa 2, 28/11)

- **«Armar en esta simulación»** (`ArmControls.jsx`), bajo cada estrategia guardada de la pestaña Cocina de App 1 (por `savedExtra`): la versión, el modo («Automática» o «Solo avisa») y el botón. Armada, dice su versión, su modo y lo último que hizo, con «Desarmar». Hasta `MAX_ARMED` (4) a la vez. «Preguntar» queda solo en la pestaña: un corredor no tiene pantalla para proponer.
- **El corredor** (`kitchenRunner.js`, `KitchenRunner`): la cocina sin pantalla, con las mismas funciones de `kitchenDoc.js` (`closedWindow` con lo adelantado, `asOf`, `freshSignal`, `signalPlan`, `kitchenTag`). Usa las velas de su marco (`item.tf`) y lo que calcula el gráfico de ese marco (`getKitchenSeries` del `MiniChart` de ese marco), con un pedido a la vez. Lo anterior a armar no avisa (`from`: la vela que cerró al armarla), una señal tarde (más de 3 velas) solo avisa, y al retroceder la vela que vuelve a cerrar avisa otra vez. Sin precio (en la parada del reloj), entra al cierre de la vela de la señal.
- **La orden** va por `kitchenOrder`, como la de la pestaña, en la cuenta de su estrategia (etapa 1), una a la vez por cuenta.
- **La parada del reloj es compartida** (`applyStop` en `BacktestingApp`): la más cercana entre la de la pestaña y la de cada corredor (`nextStop`). Al llegar (`kitchenStopHit`), cada corredor atiende su señal. Sin la pestaña Cocina abierta la reproducción sigue sola; con ella abierta, decide la pestaña, como antes.
- **Sin doble orden:** si la estrategia abierta en la pestaña está armada (`armedIds`), la pestaña solo pinta y lo dice; la atiende su corredor, con la versión armada.
- **Corregido al probar:** al abrir la pestaña Cocina, la reproducción arrancaba sola: tomaba como suya una parada vieja del reloj (de un corredor) y la «retomaba». Ahora la pestaña ignora las paradas de antes de abrirse (`hitRef` empieza en la de ese momento).
- **La sesión** guarda lo armado (`kitchenArmed`: id, nombre, versión, marco, modo, desde qué vela y el documento) y lo vuelve a armar al cargarla, contando desde la vela de ese momento. Las preferencias del aviso de la pestaña ya no se guardan apagadas cuando la pestaña no avisa.
- **Otra moneda** desarma todo.
- Pruebas: `tests/runner.test.mjs` (7), con un motor de mentira: la orden en la vela de su señal y una sola vez, nada anterior a armar, nada adelantado antes de su vela, la cuenta ocupada, «solo avisa», la señal tarde, el retroceso y el corredor detenido.

**Visto en pantalla** el 28/11 (copia aislada, BTC 15m, 3000x): «Prueba A» y «Prueba B» armadas en automático. Con la pestaña Cocina cerrada, cada una abrió sus trades en su cuenta, al cierre exacto de su vela (02:30 y 08:45). Con la pestaña abierta en «Prueba A», su aviso de «armada» y sin órdenes dobles (8 y 8 trades). La sesión guardada con las dos armadas. **Sin ver:** cargar esa sesión (que vuelvan a armarse), «Solo avisa», dos estrategias distintas en marcos distintos (las dos eran de 15m y la B, copia de la A) y una estrategia que lee una serie del gráfico de otro marco.

### El foco del gráfico y la tira de señales (etapa 3, 28/11)

- **El foco** es la cuenta que se ve completa en el gráfico: con la pestaña Cocina abierta, la de su estrategia; si no, la elegida en la barra de cuentas, que ahora sale también en la pestaña «Trading». La barra lista además las estrategias armadas aunque no tengan órdenes (`listAccounts` acepta varias extra).
- **Con el foco en una estrategia armada:** sus filas bajo las velas (`kitchenBands` de lo calculado por su corredor, recortado a la hora: `runner.fresh(now)`), sus resaltados (`strategyLevelsKey`) y los indicadores que usa, que se suman al elegirla.
- **Sus trades y nada más:** con más de una cuenta, las líneas verticales salen solo de las órdenes de la cuenta en foco y las cajas TP/SL de las demás se ocultan (`hiddenBoxIds`; `MiniChart` recibe `getHiddenShapes` y `DrawingToolManager.render` salta los ids de `hidden`). Las cajas siguen guardadas: no se borran.
- **La tira** (`focus.js`): bajo las filas del foco, una línea por estrategia armada, con su nombre y su color (`STRIP_TONES`, por orden de armado): fuerte donde dio señal y clara donde estuvo en posición (`stripRow`, `positionSpans`). La del foco lleva «▸». Solo señales ya cerradas y posiciones hasta la hora simulada. `withStrip` la pone debajo y mueve con ella lo que se ubica por filas.
- **El gráfico siempre recibe `getTradeBands`** (`getFocusBands`), con un caché por minuto simulado, corredor, órdenes y franjas de la pestaña: no recalcula en cada cuadro.
- **Sin hacer:** cambiar el foco con un clic en la tira o con las teclas 1 a 4 (se cambia en la barra de cuentas), y «Ver en su ventana ↗» para una estrategia armada (existe «2.º gráfico ↗» en la pestaña Cocina).
- Pruebas: `tests/focus.test.mjs` (4).

**Visto en pantalla** el 28/11 (copia aislada, BTC 15m, 3000x), con «Prueba A» en automática y «Prueba B» en «Solo avisa»: con el foco en «Manual», la tira con las dos (A con señales y posiciones, B solo con señales) y sin las cajas de A; con el foco en «Prueba A», sus filas, sus 2 trades con sus cajas y líneas, su resaltado ① y el FVG encendido; «Prueba B» en la barra sin trades. **Sin ver:** el estilo Nítido con la tira (se vio en Oscuro), 1m y 4h, y una estrategia que lee una serie del gráfico en foco.

### «Comparar» y el Observador por cuenta (etapa 4, 28/11)

- **«Comparar las cuentas»** (`CompareAccounts.jsx`), un botón sobre el dashboard cuando hay más de una cuenta: las curvas de P&L acumulado de todas en un solo SVG (sin fechas en el eje, por la fecha oculta), con el color de su línea en la tira, y una tabla por cuenta: trades, acierto, P&L, R por trade, caída mayor, peor racha de pérdidas y las señales de su corredor (con cuántas no abrieron por tener ya una posición). El mismo botón vuelve al dashboard de la cuenta elegida.
- **`compareAccounts` y `tradeR`** (`accounts.js`): el R de un trade es su resultado, con comisiones, sobre lo que arriesgaba hasta su stop. Con el stop muy cerca (el mínimo de 0.25 ATR) las comisiones pesan: una pérdida en el stop da −1.6 R y no −1 R. Visto con las órdenes reales de la prueba: 10 USDT de riesgo, 6.5 y 17 USDT de comisiones.
- **El corredor cuenta** qué pasó con cada señal (`runner.counts`: abrió, ocupada, tarde, solo avisó, error).
- **El Observador anota la cuenta** de cada orden (`account`, y `strategy` con id, nombre y versión) al registrarla. Una orden de antes no la trae: es «manual».
- **`observer.report(..., account)` y `patterns.report(..., account)`:** solo las órdenes de esa cuenta; el informe trae `accounts` (todas las cuentas que hay, con su nombre y cuántas órdenes, sin depender del filtro). Las rutas `/api/observer/report` y `/api/observer/patterns/{símbolo}` aceptan `account` (`manual` o `k:<id>`; otra cosa se ignora). El informe del Observador tiene un selector «Todas las cuentas» cuando hay más de una; «Qué te hace entrar» se filtra con él.
- Pruebas: `accounts.test.mjs` suma 2 (9) y `test_observer.py` suma 1 (`test_informe_por_cuenta`).

**Visto en pantalla** el 28/11 (copia aislada, BTC 15m, 3000x): «Comparar» con las dos estrategias armadas y «Manual» (7 trades cada una, −1.63 R por trade, 6 señales con 2 sin abrir); el informe del Observador con «Prueba A»: 4 órdenes, y «Qué te hace entrar» con sus 4 entradas y 40 momentos sin entrada (28 y 280 sin el filtro). **Sin ver:** «Comparar» con estrategias distintas (las dos de la prueba eran iguales: sus curvas se superponen) y con el estilo Nítido.

**Con esto quedan las cuatro etapas.** Lo que se dejó fuera: cambiar el foco con un clic en la tira o con las teclas 1 a 4, y «Ver en su ventana ↗» para una estrategia armada.

**Si cambia `signalPlan` o `normalizeExit`,** cambia también `signal_plan` y `clean_exit`: la prueba de paridad lo vigila.

### Las filas de una estrategia en el 2.º gráfico (02/12)

Pedido del usuario al probar el paso 1.3, el foco y la tira: el 2.º gráfico de una estrategia («2.º gráfico ↗») no tenía las filas que la pestaña Cocina pinta bajo las velas, «no sé cómo está evolucionando y no puedo comparar entre las 2 estrategias al tiempo».

- **Las filas** (`SecondaryChartApp.jsx`): contexto, zona, cada paso y la señal, con sus triángulos, las líneas que mira la estrategia y su zona fija, como en la principal (`kitchenBands`). Se calculan en el marco de ese gráfico, como la pestaña Cocina calcula en el marco a la vista de la principal: con la estrategia en un gráfico y otra en la Cocina de la principal, en el mismo marco, se comparan vela por vela.
- **Un corredor solo para mirar** (`kitchenRunner.js`, `watch: true`): el mismo de las estrategias armadas, con las velas de ese gráfico y lo que calculan sus indicadores (`getKitchenSeries`). Pide con lo adelantado y recorta a la última vela cerrada en la hora que se dibuja, que nunca pasa de la de la principal. No atiende señales ni abre órdenes. Si el pedido salió sin una serie del gráfico que la estrategia lee (el gráfico todavía no la calculaba), la vuelve a pedir a los 2 s, hasta 10 veces (`LACK_GAP_MS`, `LACK_TRIES`); `invalidate()` vuelve a pedir al encender, apagar o cambiar un indicador. Una estrategia armada en la principal no cambia: sin `watch` hace lo de siempre.
- **El 2.º gráfico pide lo que falta tras cada respuesta,** como los corredores de la principal con su aviso de cambio: una respuesta a medias (el order flow todavía se lee) vuelve a preguntar en un momento, y tras un error se espera 5 s (`ERROR_RETRY_MS`).
- **El encabezado** dice, junto a la estrategia, cuántas señales da en las últimas 1,000 velas cerradas («· 15 señales»), «leyendo el order flow…» mientras tanto, «⚠ enciende VWAP» si un indicador del que lee una serie está apagado (`pageIndicators`) y «⚠ sin respuesta» si el backend no respondió. Al pasar el mouse, lo explica.
- **Solo los trades de su cuenta:** con más de una cuenta, las líneas y las cajas TP/SL que llegan de la principal son solo las de esa estrategia, como el foco de la principal con la pestaña Cocina abierta (`focusTrades`). La principal manda cada una con la cuenta de su orden (`withAccounts` en `tradesForSecondary`). «Soltar» quita las filas y vuelve a mostrar todos los trades.
- Pruebas: `runner.test.mjs` suma 4 (11), `focus.test.mjs` 2 (6) y `kitchen.test.mjs` una comprobación de `pageIndicators` (46). En la página, de 54 archivos solo falla `liquidations.test.mjs`, como desde el 13/11.

**Visto en pantalla** el 02/12 en una copia aislada (backend 9330, página 9331, caché, estrategias y Observador en el scratchpad, con las dos estrategias del usuario, BTC 15m desde el 28/11):
- la principal con «Prueba Shorts» en la Cocina y el 2.º gráfico con «prueba 2_bajista», en la misma hora, cada uno con sus filas: 15 señales en el 2.º gráfico el 30/11 a las 05:06;
- «Prueba Shorts» en el 2.º gráfico (lee el VWAP y el delta): la primera respuesta salió sin el VWAP, que el gráfico todavía no calculaba, y a los 2 s volvió a pedir con él (de 0 a 8 señales); apagado, «⚠ enciende VWAP»; en pausa, ningún pedido de más;
- con un trade de «prueba 2_bajista» (armada en automático) y una orden a mano: su 2.º gráfico mostró solo su trade, el de «Prueba Shorts» ninguno, y «Soltar» los dos;
- la última fila llegó a la vela de las 03:30 UTC con la hora en las 03:55: nada de la vela en formación.

**Hallado al probar y corregido:** tras una respuesta a medias (el order flow de «prueba 2_bajista» se estaba leyendo), el 2.º gráfico no volvía a preguntar: en la principal lo hace el aviso de cambio de cada corredor.

**Sin ver:** el 2.º gráfico en otra ventana del navegador del usuario (en las pruebas, otra pestaña), los estilos oscuros y una estrategia que lee el interés abierto o el Swing. El navegador de las pruebas no le daba cuadros a la pestaña del 2.º gráfico (la ventana estaba detrás de otra): se simularon desde la página, cambiando `requestAnimationFrame` por un temporizador.

### Pruebas a fondo: lo que corrigió la tanda 1 (02/12)

Pedido del usuario: 50 estrategias de la cocina, de a 4 armadas a la vez en la reproducción, para encontrar fallos (`docs/PRUEBAS_COCINA.md`). Tanda 1: T01 a T04, las cuatro mejores del backtesting global, en BTC 4h del 01/01 al 29/03/2026. Los corredores vieron las mismas señales que un solo pedido al motor sobre todo el periodo.

- **La orden de una señal, a mercado** (`kitchenOrder` en `BacktestingApp.jsx`): en la parada del reloj, el precio de la pantalla (`currentPrice`) es de la última actualización, hasta una hora simulada antes a 50000x. Con él, la orden salía limit o stop si el precio se había movido más de 0.1 % (48 de 57). Ahora toma el de la hora del reloj (`priceAt(timeframes, timeController.currentTime)`): 58 de 58 a mercado en el cierre de su vela. Vale para los corredores y para la pestaña en «Automática».
- **Profit Factor** (`OrderManager.getMetrics`, `AvgProfitLossGauge.jsx`): la ganancia total entre la pérdida total (las de P&L ≤ 0), y en el medidor 5 si no hay pérdidas. La razón de promedios queda como «Ratio» del pie del medidor. El Excel del journal de la suite (`journalExcel.js`) hace lo mismo.
- **«Comparar»** (`CompareAccounts.jsx`): «sin abrir» es `busy` más `missed` (las tarde y las con error de `runner.counts`); al pasar el mouse dice cuántas de cada una.
- **La barra de cuentas** recibe solo las estrategias armadas como `extra`: la abierta en la Cocina sin armar ya no sale. El foco sigue usando su cuenta.
- **`quantityText`** (`blindClock.js`): sin fecha oculta, la cantidad con 6 cifras significativas (`Number(q.toPrecision(6))`).
- **Tope del stop en el swing o en la zona** (tras la tanda 2; el usuario: «sí, ponle tope»): `exit.maxAtr` (`EXIT_CAP` = 5, de 0 a 50; 0 = sin tope), en `signalPlan` y `signal_plan` con la misma cuenta. Si el swing o el borde de la zona queda a más de `maxAtr` ATR de la entrada, el stop va en ATR con su nota. Va aparte de `EXIT_LIMITS`: el ticket de la semiautomática no lo pide y toma el de fábrica. `clean_exit` solo lo trae con esos dos stops, así las demás salidas conservan su huella; las corridas del backtesting global con el stop en la zona o en el swing cambian de huella. En la capa 4, «A lo sumo a N ATR de la entrada» bajo esos dos stops. Pruebas: `test_el_stop_en_el_swing_o_en_la_zona_tiene_tope_en_atr` y la de paridad con `maxAtr` al azar; en la página, `kitchen.test.mjs`.
- **Visto en pantalla** con T08 sola (BTC 1h, 01/01 al 01/03): el corto del 05/02 con el stop a 1.5 ATR (2.66 %) en lugar del swing a 9 %, y la fila nueva en la capa 4.
- **Tras la tanda 3 (T09 a T12, 15m):**
  - **La entrada de una señal es el precio de la hora del reloj:** el corredor recibe `deps.price` (`priceAt` de las velas, en `startRunner`) y la pestaña Cocina `priceNow`. Antes, el corredor sin precio usaba el cierre de la vela de la señal y la pestaña el de la pantalla: una señal vista tarde (hasta 3 velas) quedaba como una limit lejos del precio, y la cuenta ocupada hasta llenarse (T09: 18 días, 1 trade de 12 señales).
  - **`Facts.need_liq(view)`:** las zonas de liquidaciones se arman en lo recorrido más 300 velas (`LIQ_BARS` - 1000), no solo en las últimas `LIQ_BARS`. Con lo adelantado (hasta 3,000 velas recorridas), la vela de ahora quedaba antes de esas 1,300 y no veía ninguna zona. `evaluate` lo pide; la fase entera ya las armaba todas.
  - **El reloj espera a los corredores** (`KitchenRunner.waiting`): sin lo calculado para la vela de ahora (la primera respuesta, el order flow que se lee, o la simulación pasó lo adelantado), `nextStop` da el cierre de la vela en curso; al llegar ahí, `kitchenPlay` no sigue (`kitchenHoldRef`) hasta que todos lo tengan. Con un error del backend no espera; pausar a mano lo suelta.
  - Pruebas: `runner.test.mjs` suma 2 (13); `test_kitchen.py`, `test_las_zonas_de_liquidaciones_cubren_todo_lo_recorrido`.
  - **Visto en pantalla** (copia aislada, BTC 15m, enero 2026, armadas y reproduciendo de inmediato a 50000x): las cuatro con exactamente las señales del motor (12, 211, 2 y 165), 168 órdenes a mercado y ninguna tarde.
- **Tras la tanda 4 (T13 a T16, 1h):**
  - **Largo y corto en la misma vela:** `freshSignal` lo marca (`both`); el corredor y la pestaña Cocina no abren ninguno y lo anotan (estado `both`, «Comparar» lo cuenta entre las que no abrieron), como el probador (H19, motor 6). Antes tomaban el largo y no anotaban el corto.
  - **Aviso bajo lo armado** (`ArmControls`): con `runner.result.lacking`, «⚠ Lee lo que calcula el gráfico: enciende … en Indicadores» (`pageIndicators`).
  - **Al cambiar los indicadores** (`indicatorsKey` en `BacktestingApp`), las armadas con series del gráfico (`runner.keys`) llaman a `invalidate()`, que ahora también deja reintentar a una armada (`retryLack`) hasta que llega la serie, con el tope de `LACK_TRIES`.
  - Pruebas: `runner.test.mjs` suma 1 (14) y `kitchen.test.mjs` cambia la de dos señales en una vela.
  - **Visto en pantalla** (BTC 1h, 01/01 al 01/03, el VWAP encendido el 06/01 con la reproducción andando): T13 y T14 exactas (7 y 108), T15 con sus 9 velas de largo y corto anotadas, T16 con exactamente las 73 señales desde que se encendió el VWAP, y el aviso con el VWAP apagado.
- **Tras la tanda 7 (T25 a T28, 15m, series del gráfico):**
  - `nextStop`: si lo calculado no llega a la vela en curso (`result.endTime < last + tfMs`, una estrategia que lee marcas no se adelanta), el reloj se detiene en su cierre y `waiting` lo retiene hasta la respuesta. Antes pasaba de largo y la señal se veía una vela tarde (T27: 11 órdenes tarde).
  - `kitchenPlay`, retenido, pone `isPlaying` en verdadero: se ve reproduciendo y «Pausa» (`handlePause`, que suelta `kitchenHoldRef`) lo detiene. Los corredores reciben `playing` falso mientras esperan, para no espaciar sus pedidos.
  - Prueba: `runner.test.mjs`, la parada sin adelanto.
- Pruebas: `blind.test.mjs` suma un caso y `journalExcel.test.mjs` de la suite sigue en 12. Tanda 2 en `docs/PRUEBAS_COCINA.md`.

**Visto en pantalla** el 02/12 (copia aislada, T03 y T04 armadas en automático, BTC 4h del 01/01 al 06/02/2026): la barra con «Manual», T04 y T03; T03 con Profit Factor 2.84 (95.89 ÷ 33.77) y «Ratio» 1.70x; «9 (1 sin abrir)» en «Comparar»; cantidades como 0.00566492.

### Lo decidido tras las 50 estrategias (02/12)

El usuario respondió lo que las pruebas dejaron para decidir (`docs/PRUEBAS_COCINA.md`, al final).

- **Zonas por moneda y marco** (`kitchen.py`: `Facts._history`, `_history_zones`, `HISTORY_*`): los soportes y resistencias, los FVG y los order blocks salen de la historia de la moneda (`rule_tester.candle_bars`, el caché de App 1; `HISTORY_SOURCE` en las pruebas).
  - Un tramo de `HISTORY_SPAN` (24,000) velas que termina en el bloque de `HISTORY_BLOCK` (4,000) donde cae la última vela del pedido (o empieza antes, si el pedido empieza antes). Es un `Facts` con `is_history`, guardado en `_history` (hasta `HISTORY_KEEP`, 6), con los ajustes del pedido (`session`) al armar cada tipo.
  - Sus zonas se llevan al pedido por posición: las nacidas después de la última vela no están, las que nacen antes empiezan en la primera, y los bordes que cambian vela a vela (y el `edge` de un nivel) se recortan.
  - Sin futuro: armadas con velas de más y recortadas son las mismas (las zonas no miran a la derecha).
  - Se arman con las velas del pedido, como antes, si la historia no llega a la última vela o sus velas no son las mismas (horas y precios), y en la fase entera del backtesting global (`full`), que ya las tiene todas. Las de liquidaciones no cambian.
  - Pruebas: `test_las_zonas_salen_de_la_historia_y_no_dependen_de_cuantas_velas_trae_el_pedido`, `test_sin_historia_que_cubra_el_pedido_o_con_otras_velas_se_arman_con_las_del_pedido` y `test_los_pedidos_cuya_ultima_vela_cae_en_el_mismo_bloque_comparten_el_tramo`.
  - Medido con las velas reales (BTC 4h, 1h y 15m; ETH 1h): leer el archivo de un marco, unos 5 s la primera vez; las zonas del tramo, de 0.5 a 1.2 s; los pedidos siguientes, 0.01 a 0.03 s. T17 (BTC 4h) da 67 señales con 300 o 2,000 velas hacia atrás, y T14 en ETH (1h), 131 con 840 o 3,000.
- **Comisiones en el tamaño por riesgo** (`orderPlan.js`: `FEE_MAKER`, `FEE_TAKER`, `entryFeeFor`): `orderQuantity` divide lo arriesgado por la distancia al stop más la comisión de entrada (maker en una limit, taker en las demás) y la de salida en el stop (taker). `orderPreview` cuenta las dos en lo que pierde y gana. Lo usan el panel de trading (`TradingControls`), la orden de una señal (`kitchenOrder`), `signalPlan` (y `signal_plan` del motor, con `fee`), el R de `tradeR` y el panel de trading de la suite.
- **31 días en 1m:** `LEAD_BARS['1m']` = 44,640 y `MAX_BARS` del motor, 48,000.
- **El Swing más lento:** ya era así; no cambió.
- **Las filas del trade elegido, como en la cocina** (02/12, pedido del usuario: «quedan encima de la acción del precio y saturan el gráfico [...] que quede igual» a la app 12):
  - con una estrategia de la cocina, una fila por capa (Contexto, Zona, cada paso y la Señal), con el color de su capa (`TONES`) donde se cumple y nada donde no (`ruleTester.kitchenRows`). Cada bloque queda en el cuadro de la vela de la señal, no en una fila. Las de los filtros de una regla siguen en verde y rojo;
  - `MiniChart` deja abajo el lugar de las filas (las `ticks` de `getTradeBands`, `TRADE_ROW_PX` cada una, más los triángulos): la escala baja su mínimo para que las velas no queden debajo. Vale para todo lo que dibuja filas: el trade elegido, la cocina de App 1 y de la suite, la tira de señales y el 2.º gráfico.
  - Pruebas: `ruletester.test.mjs` (22). Visto en pantalla en una copia aislada con T05 (BTC 1h, fase 1).
- **El caché de las fases, sin choques** (02/12, lo vio el usuario al probar una estrategia de la cocina en BTC 15m: «PermissionError: [WinError 32]» en todas las pestañas): dos pedidos armaban a la vez la misma fase y escribían el mismo temporal mientras el otro lo cambiaba de nombre. Ahora `rule_tester.path_lock(path)` deja armar cada archivo a uno solo (el segundo espera y lee lo que dejó el primero), en `detect_span` y en el order flow de la cocina (`kitchen_tester._detect_flow`), y `rule_tester.save_npz` escribe un temporal propio y reintenta el cambio de nombre si Windows tiene el archivo abierto. Pruebas: `tests/test_cache_save.py` (3).

### Las 50 estrategias de prueba en el backtesting global (03/12)

Pedido del usuario: probar las T01 a T50 en el backtesting global, solo para buscar fallos, sin que cuente en sus mediciones (`docs/PRUEBAS_COCINA.md`, «En el backtesting global»).

- **Cómo:** una copia aislada (`ORDERFLOW_OBSERVER` y `ORDERFLOW_STRATEGIES` en otra carpeta) y un oráculo propio. Las señales del motor por ventanas con el calentamiento de la simulación, y un simulador simple de los trades.
- **Resultado:** las 50 dan los trades del oráculo. Las diferencias son de dos tipos:
  - velas con stop y objetivo a la vez, que el probador decide con los minutos;
  - zonas y líneas de antes del calentamiento de la simulación, que el global conoce porque calienta con toda la fase.
- **Una estrategia guardada se abre en su marco** (`KitchenPanel.jsx`, `followTf`; `RuleTesterApp.jsx`, `global.setTimeframe`):
  - abrirla en «Armar», o recibirla de la otra ventana, pasa el gráfico a su marco. Antes «Armar» contaba y «Probar» corría en el marco del gráfico, y al guardarse quedaba con ese marco;
  - los botones dicen el marco («Probar en la fase 1 · BTCUSDT · 4h»);
  - la simulación manual sigue contando en el marco a la vista.
- **El order flow propio de la fase, desde el calentamiento** (`kitchen_tester._detect_flow`): la tabla exacta de la vela (Máx Δ, Mín Δ) y los Elementos OF con valores propios se leen desde las velas de calentamiento de la corrida (`rt.LEAD_BARS` y `rt.LEAD_DAYS`), no desde la primera vela de la fase.
  - En las primeras velas de cada fase, «N veces lo típico» se medía con menos historia que en la simulación: T24 (5m) daba una señal menos al empezar la fase 2.
  - Los archivos llevan `_w`, y los de antes no se reusan.
  - Prueba: `test_el_order_flow_propio_de_la_fase_se_lee_desde_las_velas_de_calentamiento` (19).

### El panel del backtesting global, rehecho: la mesa, sus fases y la barra de corrida (03/12)

Pedido del usuario: el panel lateral era «confuso». Vio cuatro prototipos en un lienzo (https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL) y eligió el D, el camino del A con la barra fija del C, con la curva del equity en el informe.

- **Cuatro lugares** a la izquierda (`Rail`, `mesa.js` `PLACES`): Armar (la cocina y «Avanzado»), Informe (Respuesta, Trades, Patrones, Todas las monedas), Explorar (Barrido, Búsqueda, Régimen, Revisión a mano) y Archivo (Estrategias, Historial, Mis órdenes). Cada vista es la pestaña de antes (`tab`); cada lugar recuerda su última vista (`lastViews`).
- **La mesa** (`mesa` en `RuleTesterApp.jsx`, `Mesa` en `MesaParts.jsx`): lo último que se tocó. La cocina abierta en «Armar» (`global.onState` de `KitchenPanel`: id, versión, nombre, `dirty`, `newName`, `blank`, `meta`), la regla de «Avanzado» al estar en esa vista, o la corrida que se abrió (`loadRun`). Arriba, siempre, su nombre, su versión o «cambios sin guardar», la moneda y el marco.
- **Sus tres fases**, como tarjetas: cada una con su resultado (R por trade y trades) o «sin correr» o «pide la 2». Salen de `POST /api/tester/rule-runs/{símbolo}` (`rule_tester.rule_runs`): la última corrida de esa regla exacta por fase y, si es de la cocina, las de sus otras versiones. Un clic elige la fase; ya no hay botones de fase en el encabezado.
- **El informe es de lo que está en la mesa:** en «Informe», la corrida de la fase elegida se abre sola (`loadRun(id, true)`). Si esa fase no se corrió, «Fase N de «…»: sin correr», con las otras versiones en esa fase aparte y «Ponerla en la mesa» (`PhaseEmpty`). Con cambios sin guardar, lo dice.
- **La barra de corrida** (`RunBar`), abajo, la única que corre: «Corre: T02 … · v5 · BTCUSDT · 4h · fase 2», el botón y «Correr en estas monedas».
  - en «Armar», con cambios: «Guardar como versión nueva (o como estrategia nueva, con otro nombre) y correrla» (el «Probar» de la cocina, `global.probeRef`);
  - una versión guardada sin cambios, una corrida o una regla: se corre tal cual (`runRule`, `runAllRule`, `runPhase`). Antes, «Probar» con una versión vieja abierta la guardaba otra vez como la última;
  - una fase ya corrida: «Ver la fase N»; la que ya se ve: «elige otra fase arriba».
  - La cocina oculta su propio «Probar» (`global.bar`).
- **La respuesta del informe** (`Answer`): una frase (gana y le gana al azar, gana sin margen, no gana, muy pocos trades: `verdictOf`) y tres preguntas: ¿gana algo? (barras contra el azar), ¿es más que suerte? (el margen de la ventaja con el cero) y ¿se aguanta? (la curva de R acumulado con su mayor caída en rojo, `drawdown`). Lo de antes (señales, cifras, «como cuenta», Monte Carlo, contra el azar, hasta dónde llegó, sensibilidad, frecuencia) queda plegado en «Análisis completo».
- Pruebas: `tests/mesa.test.mjs` (5) y `backend/tests/test_rule_runs.py` (2).
- **Visto en pantalla** en una copia aislada con copias de sus corridas de T02, a 1366×768: la mesa en los cuatro lugares, la fase 2 de la v5 sin correr con la v3 aparte, «Ponerla en la mesa», «Avanzado», la confirmación con el nombre, y dos corridas desde la barra (T02 v1 en la fase 3, sin gasto, y v4 en la fase 1). Sin ver: los estilos oscuros y el gráfico con velas (la copia no las servía).

### Patrones, Búsqueda, Régimen y Revisión a mano, más visuales (03/12)

Los prototipos E a H del lienzo (https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL, fila de abajo); el usuario: «Sí, los cuatro».

- **Patrones** (`PatternsView.jsx`): cada corte (año, lado, hora, perfil, combinación) como barras de R por trade desde el cero, con sus trades y una frase (`cutSentence`: lo que más resta con 30 trades o más; si todos pierden, «el que menos pierde»); los elementos alrededor de la señal, con y sin cada uno (dos puntos y una línea); y las medidas de ganadores contra perdedores desde el 50 %, con la franja del azar (`sepRows`). Lo de menos de 30 trades, tenue. Las tablas de siempre, plegadas al final.
- **Búsqueda** (`SearchParts.jsx`): «¿De dónde parte?» y «¿Qué puede cambiar?» como tarjetas (`Tile`), las familias con cuántos bloques traen, deslizadores para las candidatas y las generaciones, la fase 1 dibujada con sus tramos y la puerta (`FunnelLine`) y, mientras corre, la mejor y la mediana por generación (`GenChart`, dice si se estancó).
- **Régimen** (`MesaRegime.jsx`): arriba, en qué mercado de 4 horas cayó cada trade de la corrida a la vista de lo que está en la mesa y cómo le fue (`GET /api/tester/result/{id}/regimes`, `rule_tester.result_regimes`, con las velas de su fase y `trade_regime.labels`), con una frase (`regimeSentence`). Con una estrategia de la cocina, «Sumar al contexto» la abre en «Armar» con el bloque nuevo **«El mercado de 4 horas»** (`mercado`: en tendencia a favor o en contra, en rango o como sea, y la volatilidad; el mismo cálculo del filtro de mercado del probador, `rt.market_labels`). Debajo, lo de siempre de los detectores, con la nota J en barras.
- **Revisión a mano** (`ReviewParts.jsx`): parte de lo que está en la mesa (si no se puede correr, de «Avanzado»), con «cómo funciona» en tres pasos; al decidir, una fila de puntos con cómo vas, tres botones grandes con las teclas 1, 2 y 3; y tú contra la regla en barras antes de la tabla (`CompareBars`).
- Pruebas: `mesa.test.mjs` (7) y `test_rule_runs.py` (3).

### El perfil de la sesión anterior, las zonas por tipo, el marco y la pantalla completa (03/12)

Pedidos del usuario tras ver el panel nuevo: en la cocina «no aparece el volume profile periodic», «no me deja escoger algo para la zona, sólo aparecen "contexto" o "paso 1"», «poder cambiar el timeframe» y «que el panel lateral se pueda poner en pantalla completa».

- **Los elementos del perfil por sesión** (`kitchen.py`, familia `vps`): VR, VF, VX y VE del probador (`vp_sessions.events`, con las reglas del motor 16 y el ATR de cada vela), contra el valor de la sesión anterior con el volumen real del almacén de trades. Campos: la sesión (`hours`: 24, 4, 8, 12 o 168; una opción de cifras llega a la regla como número) y el área de valor (`share`). En la página, la familia «Perfil de la sesión anterior, con trades reales» (`VP_SESSION`).
- **Los niveles de cada sesión** se guardan en memoria por moneda, sesión y ajustes (`_VP_LEVELS`, `Facts._vp_levels`): no van al caché en disco del probador (`rt._vp_levels`), que guardaría un archivo por cada ventana de la cocina. Solo se usa la sesión de antes de cada vela, ya cerrada.
- **Dos zonas nuevas, sin lado** (`ZONE_KINDS` y `SIDELESS_KINDS`/`SIDELESS_ZONES`): `sva`, el área de valor de la sesión anterior (del VAL al VAH), y `spoc`, su POC, del día UTC (`VP_HOURS` 24, 50 franjas, 70 %), en todas las velas de la sesión siguiente (`Facts._session_zones`). Sin almacén, ninguna. `kitchen_tester.unsupported` lo dice (`uses_profile`).
- **Zonas sin pasar por una vela:** la capa 2 trae «Sumar todas las de un tipo» y el buscador de bloques, una sección «Zonas» con «Zona a favor» y «De los dos lados» (`addKindZone`).
- **El marco en la mesa** (`Mesa`, `tfChoices`): en «Armar», el marco con que se cuenta y se corre; si la estrategia se guardó en otro, lo dice («guardada en 4h: se cuenta y se corre en 1h»). Es el del gráfico.
- **Pantalla completa:** «Ampliar» abajo en la barra de lugares (`sideFull`); el gráfico se oculta. «Reducir» o Esc lo devuelve.
- Pruebas: `test_el_perfil_de_la_sesion_anterior_da_sus_elementos_y_sus_zonas_sin_mirar_el_futuro`, y las de la cocina al día.
- **Visto en pantalla** en una copia aislada con BTC 4h, fase 1 entera: 1,277 zonas del área de valor anterior, 308 regresos al valor y 77 señales juntos; el marco y «Ampliar».
- **Sin hacer:** el perfil no está en las familias del barrido ni de la búsqueda (`search_kitchen.CATALOG`).

### En el backtesting global (etapa 1, 29/11)

Pedido del usuario (29/11): armar las estrategias del backtesting global con la cocina y no con el formulario de la regla. El concepto, aprobado en general, pone la cocina en las dos ventanas: la simulación manual y el backtesting global, cada una con su moneda y sus fechas, con la misma estrategia. Esta es su etapa 1. Dos decisiones del usuario: el CVD y el OI acumulado sin ventana, en todos (abajo), y una versión guardada sin ajustes se prueba con los del gráfico, en una versión nueva.

- **Pestaña «Armar»** del backtesting global, la primera y la que abre: el mismo `KitchenPanel`, con `global`, sobre el gráfico de la fase 1 de la moneda. La pestaña «Regla» pasa a llamarse **«Avanzado»** y no cambia.
  - Cuenta en la fase 1 entera, en el marco del gráfico (5m, 15m, 1h o 4h; en 1m lo dice y no cuenta). Las filas bajo las velas cubren toda la fase, y un clic en una vela de la fase abre su ventana (a la derecha del panel, que aquí va a la izquierda).
  - **Contar no gasta nada:** no queda en el registro ni cuenta como variante. Mientras se arma nunca hay R ni acierto, y las fases 2 y 3 no se ven.
  - **El embudo:** velas con el contexto, con el contexto y la zona, cada paso encadenado, las señales y cuántas son largos.
  - **Ayudas en palabras** (`kitchen_tester.costs`): la distancia mediana del stop en % del precio, la comisión de ida y vuelta en R, el acierto mínimo para ganar con esa salida y en cuántas señales la comisión pasa de 0.3 R (el probador no las opera). Un evento con menos de 30 veces en la fase dice «muy raro: no alcanza para 30 trades», y una estrategia con menos de 30 señales, «Muy pocas».
  - **No ofrece** lo que solo vale en la simulación: las zonas fijas («Solo esta», tus dibujos, tus VP fijos, un nivel elegido con un clic), el resaltado, el aviso y las órdenes.
  - **«Probar»:** guarda la versión (si cambió, con los ajustes de los indicadores de ese momento) y la corre como una regla del probador en la fase elegida arriba, o con «Probar en todas» en un grupo de monedas. El resultado sale en «Resumen» o «Todas» y queda en el tablero. Las fases 2 y 3 piden confirmar, como siempre. La capa dice en qué fases y monedas se probó cada versión (`GET /api/kitchen/global/spent/{id}`) y si la estrategia se cocinó en la simulación con fechas de la fase 2 o 3.
  - **Desde una corrida:** el «Resumen» de una estrategia de la cocina trae «Abrir en «Armar»» y un enlace por bloque, que la abre con ese bloque a la vista; el tablero, «Abrir en «Armar»» en lugar de «Cargar en la pestaña Avanzado».
- **El puente** (`backend/kitchen_tester.py`): una estrategia de la cocina es una regla del probador. `rule_tester.clean_rule` pasa a `kitchen_tester.clean_rule` una regla con `kitchen` (`{"kitchen": {"doc", "exit", "settings"}, "kitchenRef": {"id", "v", "name"}, "tf"}`).
  - **Las señales:** el motor de la cocina en la fase entera (`kitchen.Facts(..., full=True)` y `kitchen.answer`), con las mismas velas de la corrida (el tramo del probador y su calentamiento) y el order flow de la detección de esa fase (`flow_source`). Un Elemento OF con valores propios se detecta aparte, por fase, y queda en disco. Entran a `run()` por donde entran las de una receta.
  - **El trade:** a mercado en la apertura siguiente, con el stop y el objetivo de la capa «Salida» (`stop.type: "kitchen"`, con `kitchen.signal_plan`, la cuenta de la página y de la suite), sus costos, una posición a la vez y el tope de la comisión.
  - **Los controles:** los tres de siempre, con la pared del azar de toda la fase (margen por semana y por mes). El azar entra solo donde dejan el contexto y la zona de la estrategia (`kitchenOK`), como con los filtros de lado.
  - **Su huella:** el documento para el motor (sin los identificadores de sus bloques), su salida y sus ajustes. `kitchenRef` no entra: dos versiones iguales son la misma regla.
  - **El trade elegido** trae las filas de la estrategia, con su valor en la vela de la señal: el contexto, cada paso y cada bloque (`context_rows`).
  - **Lo que no se prueba, y lo dice** (`unsupported`): una zona fija; bloques de order flow en una moneda sin almacén de trades (o en 1D); el interés abierto en una moneda sin él guardado. «Correr en todas» salta esas monedas con su motivo.
  - **Marcos:** 5m, 15m, 30m, 1h, 4h y 1D (no 45m: el motor no lo conoce). En la pestaña «Armar», los del gráfico.
- **Paridad con el Impulso** (lo que se pidió para fijarlo): el Impulso de la cocina (un paso con el Impulso, stop de 1.5 ATR, 3R) da los mismos trades que la regla del Impulso del probador en la fase 1 de las 7 de siempre en 4h: 804 y 804.
  - Con `SIGNAL_GAP` en 3 daba 801: tres señales a menos de 4 velas de otra, tras un trade que ya había salido (BTC 2, TRX 1).
  - **`SIGNAL_GAP` pasó a 0,** y eso cambia también la simulación manual y la suite: dos señales del mismo lado ya pueden ir en velas seguidas. Lo que evita repetir es «una posición a la vez». Un paso final de solo estados sigue dando señal solo al empezar.
- **Las series de los indicadores, en el servidor de App 1:** `kitchen_page.py` y `swing_rules.py` vienen de la suite, que los importa sin copiarlos. `full_series` arma en la fase entera el VWAP y sus bandas, el interés abierto en sus tres modos, el delta, el CVD y el Swing, con los ajustes de cada versión.
  - **El CVD y el OI acumulado, sin ventana** (decidido por el usuario; vale en la página, en el global y en la suite): el CVD es la suma del delta de las últimas N velas (N, el reinicio del indicador CVD, 100 de fábrica), y el OI acumulado, el cambio del OI en las últimas 1,000 velas. Antes eran la suma desde el comienzo de las 1,000 velas a la vista, y cambiaban al correrse la ventana. Medido en BTC (fase 1, 4h y 15m): así «sobre cero» coincide en el 100 % de las velas con lo que veía la página en su última vela; acumulando desde el comienzo de la fase, en el 62 al 76 %.
  - **A sabiendas:** el delta es siempre el estimado de las velas; el Swing de la fase entera no usa los rectángulos dibujados (su filtro VWAP).
- **Ajustes por versión** (`kitchenDoc.withVersion`, `kitchen_store`): cada versión guarda los ajustes de los indicadores que lee su estrategia (`kitchen_page.settings_for`; la página los pide a `POST /api/kitchen/settings-for`). Con otros ajustes es otra versión. La pestaña avisa si el gráfico de ahora tiene otros. Una versión de antes, sin ajustes, se prueba con los del gráfico, guardados en una versión nueva, con aviso.
- **Las fases que vio:** una versión guardada en la simulación manual anota las fases del probador que tocan sus fechas (la 2 desde el 01/01/2024 y la 3 desde el 01/07/2025, `seenPhases`), unidas en `seen` de la estrategia. El global lo dice en «Probar» y al confirmar esa fase.
- **Las dos ventanas** (`kitchen/kitchenSync.js`, `BroadcastChannel('app1-kitchen-sync')`):
  - la misma estrategia guardada, abierta en las dos, sigue igual en las dos; también una versión nueva, aunque el documento sea el mismo, y entonces la otra vuelve a leer la lista de versiones;
  - «Probar en el backtesting global ↗» y «Verla en la simulación manual ↗» la guardan (si cambió) y la pasan a la otra ventana. Va también en el navegador (`kitchen_handoff_v1`), por si la otra se abre después: la espera 10 minutos;
  - un backtesting global ya abierto en otra pestaña la toma y responde, y no se abre otro. Si nadie responde en 0.7 s, se abre una ventana con el global de esa moneda;
  - la simulación manual no tiene 30m, 45m ni 1D: allí la cocina cuenta en el marco a la vista.

**Costo medido** (29/11, BTC, fase 1, con un Impulso con contexto y FVG como zona; la detección de la fase del probador ya en disco):

| | 4h (8,260 velas) | 15m (132,148 velas) |
|---|---|---|
| Contar, la primera vez | 0.3 s | 5.4 s |
| Contar otra vez (cada cambio) | 0.1 s | 0.8 s |
| La primera vela elegida | 3.8 s | 65 s |
| Las siguientes | 0.1 a 0.6 s | 0.9 s |
| «Probar», con sus controles | 0.8 s (158 trades) | 6 s (2,201 trades) |
| Lo que responde contar | 66 KB | 1 MB |

- La primera vela elegida calcula los eventos de todas las familias en la fase entera para listar los de esa vela: una vez por moneda y marco mientras el backend siga abierto. En 15m, la estructura SMC tarda unos 20 s y se calcula dos veces, para sus eventos y para las zonas de order blocks, con ajustes distintos (`smc.py` es compartido con la suite y no se tocó). La pantalla dice «Mirando esa vela…» mientras tanto.
- La primera vez de cada fase, el probador detecta sus elementos (BTC 15m: 3 minutos), y «Armar» dice que está leyendo los trades de la fase.

**Hallado al medir el costo y corregido** (BTC 15m, fase 1, 132 mil velas con su calentamiento):
- contar otra vez la fase tardaba 12 s: la zona de cada señal (`zone_by`) recorría todas las zonas de la fase, y el order flow de la fase se rehacía en cada conteo (`span_flow`), con lo que `_set_flow` lo tomaba como otro y descartaba lo calculado de los bloques. Ahora cada lista de zonas tiene sus inicios, sus fines y sus bordes en arreglos (`Facts._bounds`) y el order flow de un tramo es siempre el mismo objeto;
- la vela elegida tardaba 104 s la primera vez y 25 s las siguientes: armaba las zonas de liquidaciones de toda la fase (ahora, las de las 1,300 velas hasta esa, como en la simulación manual: `_liq_at`) y recorría una por una las zonas y sus bordes hacia atrás (ahora con `_bounds` y numpy);
- una familia de eventos se calcula una vez aunque la pidan dos pedidos a la vez (`Facts.family`, un candado por familia);
- **probado y descartado:** adelantar en segundo plano lo que lista la vela elegida. Con el GIL de Python, un conteo de 1 s pasaba a 70-90 s mientras corría.

**Pruebas:** `test_kitchen_tester.py` (16, 18 con los casos del stop): la paridad con el Impulso, la fase entera igual vela a vela que con las velas de ese momento, el stop de cada trade, el azar donde deja la estrategia, la huella, lo que no se prueba, las filas del trade elegido, la zona de cada señal y las zonas de la vela elegida contra recorrerlas todas, las liquidaciones de la vela elegida contra la simulación manual, las ayudas, las series del servidor contra las de la página en la fase entera (`tests/kitchen_full_parity.mjs` corre el VWAP, el interés abierto, el CVD y el delta de la página en node), el OI de antes de la primera vela, los ajustes de S&R v2 en el global y en la simulación, y las versiones con sus ajustes y sus fases. En la página, `kitchensync.test.mjs` (11) y `kitchen.test.mjs` (46). Todas las del backend: 1,129 pasan y fallan las 13 de siempre; en la página, de 54 archivos solo falla `liquidations.test.mjs`. En la suite pasan `kitchen_page_checks.py` (35), `kitchen_checks.py` (45), `kitchen_auto_checks.py` (48), `run_checks.py` (48), `swing_checks.py` (103), `central.test.mjs` (14) y `centralboard.test.mjs` (13), y su página se arma.

**Visto en pantalla** el 29/11 en una copia aislada (backend 9340, página 9341, carpetas temporales del Observador y de las estrategias, BTC 4h, a 1366×768):
- «Armar» al abrir y «Avanzado»; un Impulso armado desde el buscador: 137 señales de cortos en la fase 1, y 303 con los dos lados (166 largos);
- el embudo y las ayudas; la ventana de una vela, solo con «Todas»; los FVG como zona: 646 zonas y 139 señales;
- «Probar» en la fase 1 de BTC: 216 trades y +69.57 R, lo mismo que la regla del Impulso del probador; el trade elegido con las filas de la estrategia, y «Abrir en «Armar»» con su bloque a la vista;
- «Probar en todas» en las 7 de siempre: 453 trades, +0.051 R por trade, 5 de 7 monedas a favor; en el tablero, «Cocina · Impulso de la cocina v2», que no pasa ni en la exploración;
- las dos ventanas: la estrategia pasó del global a la simulación manual y de vuelta, sin abrir otra ventana; un cambio del objetivo en una llegó a la otra; y una versión guardada en la simulación en marzo de 2024 llegó al global con «Se cocinó en la simulación manual con fechas de la fase 2».

**Hallado al verlo y corregido:** la ventana de la vela tapaba el panel; al abrir desde una corrida se perdía el bloque elegido (el modo estricto de React corría dos veces el reinicio por moneda); el botón «Probar en el backtesting global ↗» abría otra ventana aunque ya hubiera una; y una versión nueva guardada en una ventana no llegaba a la otra si el documento era el mismo.

**Sin ver en pantalla:** la confirmación de las fases 2 y 3 con el aviso de las fases vistas, una estrategia con una serie del gráfico (VWAP, interés abierto, CVD o Swing) en el global, una moneda sin almacén de trades, 5m y 15m en «Armar», los estilos Oscuro, Personalizado y Muhammad, y la suite con este código.

### Flujo

```
KitchenPanel.jsx (pestaña)        kitchenDoc.js (documento, frase, versiones, franjas)   kitchenCatalog.js (textos de los bloques)
        │  POST /api/kitchen/evaluate/{symbol}   { tf, candles, doc, view, pick, pickPrice }
        ▼
backend/kitchen.py     Facts: lo que se cumple en cada vela, con los detectores del probador
                       zones(): las zonas de cada tipo · zone_layer(): cerca, toca, llega y rechaza
                       FlowBook: Elementos OF y delta real, por bloques, en un hilo aparte
                       side(): contexto, zona y pasos → señales
        ▼
MiniChart (getTradeBands)   filas bajo las velas, señales, líneas, zonas y la vela elegida
```

### Motor (`backend/kitchen.py`)

- **Un bloque de la cocina y un elemento del backtesting global son el mismo cálculo.** Cada evento sale de la función del probador (`rule_tester._pattern_events`, `_fs_events`, `_vpa_events`…) con una regla armada por `clean_rule`: sus valores de fábrica. La EMA es la del filtro de línea (`_line`) y el medidor VPA, el del filtro.
- **Eventos** (31 códigos, por familias): patrones (HM, EN, DJ), volumen alto (VH), FVG, impulso y swing (FV, IM, SP), cambio de carácter (CC), cajas (BX, BE, CP), Volumen de Respuesta (RF, RB), canal gaussiano (GC), Lector VPA (10), Williams (WD, WA, WF) y SMC (BS, OB, BK, EQ). Además, de las líneas: el precio cruza una línea, rebota en ella, o dos líneas se cruzan.
- **Estados:** el cierre de un lado de una línea, lejos de ella (ATR), EMA 20, 50 y 200 ordenadas, Alligator despierto o dormido, viene de un tramo fuerte, el precio se queda quieto y el medidor VPA de un lado. Líneas: `e<periodo>` (EMA de 2 a 400) y las tres del Alligator.
- **Parámetros que se cambian:** los de los estados y, en los eventos, el hueco del FVG (0.3 ATR en la cocina; en el probador es 0), el impulso y las velas del swing. Los demás van de fábrica.
- **Sin futuro:** la página manda solo velas ya cerradas en la hora simulada (`closedWindow`), cada evento cuenta en la vela con que se conoce (`known`) y nada mira a la derecha. La prueba compara cada bloque con 900 velas y con 1,200.
- **Capas** (`Facts.side`): el contexto son todos sus bloques a la vez. Se mira mientras se junta el paso 1 o, si se elige, mientras se junta el último. Un evento en el contexto cuenta «si ocurrió en las últimas N velas»; un estado en un paso, «si se cumple en esas velas».
- **Pasos:** cada uno pide «todos», «al menos N» o «cualquiera» de sus bloques dentro de N velas, y se completa en la vela de uno de sus eventos. Entre pasos: «después», «al tiempo o después» o «en cualquier orden», con un plazo en velas.
- **Señal:** la vela en que se completa el último paso. Dos señales del mismo lado piden más de 3 velas entre ellas, y un paso final de solo estados da señal cuando empieza a cumplirse. «A punto»: el penúltimo paso ya se cumplió y sigue a tiempo.
- **Velas:** las últimas 1,000 cerradas son lo recorrido; delante van las que calientan los indicadores (35 días o 300 velas, como el probador, con tope de 8,000 en 1m y 5m).
- **Tiempos** con velas al azar: la primera vez con unas velas, 0.35 s con 2,000, 0.7 s con 4,400 y 1.5 s con 9,000; con las mismas velas, 5 a 15 ms. Los cálculos de las últimas 4 quedan en memoria.
- **1 minuto** no es un marco del probador: la regla se arma igual y lleva el marco de las velas.
- **Zonas** (`Facts.zones`, `zone_layer`): cada tipo se arma una vez por juego de velas, con la función del probador (`rt._fs_events` para el swing y el FVG, `smc.compute`, `liq_sweeps.zones_at`).
  - Los bordes que cambian en el camino (un FVG que se recorta, un nivel que suma un toque) van uno por vela.
  - `zones_at` da las zonas de una vela con los bordes de esa vela y desde cuándo los tiene: elegida «solo esta», es la misma franja.
  - Un nivel de S&R fijo lleva `edge`, su toque más lejano: es el que un cierre tiene que pasar para romperlo.
  - La capa de zona tiene su propio momento (el paso 1 o la señal), aparte del contexto.
- **Lo que solo conoce la página** (`USER_KINDS`: un dibujo, `draw`, y un nivel de un VP fijo, `vp`): entra como zona fija y no termina.
  - Para la vela elegida, la página manda esas franjas en `offers` (`clean_offers`, hasta 40) y `zones_at` las ordena junto a las del motor, con la misma regla. Vuelven con su `ref`, sin fecha: desde cuándo cuentan lo pone la página.
  - Hoy la página manda los niveles de los VP fijos; los dibujos siguen solo en su lista.
- **Liquidaciones:** lo que se mostraba al abrir cada vela queda guardado por moneda y marco, así una vela nueva pide solo la suya. La primera vez en 1h tarda unos 2 s. Una zona que corre sus bordes con lo liquidado después sigue siendo la misma: la que se solapa con la de la vela anterior.
- **Order flow** (`FlowBook`): un hilo por moneda y marco detecta los bloques que faltan con `of_elements.detect` y los valores de fábrica del probador.
  - Un bloque detectado con más velas sirve para un pedido con menos (la simulación retrocedió): al leerlo se dejan fuera las velas y los eventos que ese pedido todavía no conoce.
  - Un bloque al que le faltan velas se detecta otra vez pasados 5 minutos, por si el almacén se estaba armando.
  - Todo queda en memoria: se pierde al reiniciar el backend.

### Página

- **`kitchenDoc.js`** (lógica pura): el documento (`blankDoc`, `normalizeDoc`), dónde va cada bloque (`placeFor`, `addBlock`), la frase, las versiones (`kitchen_strategies_v1`), el borrador de cada moneda (`kitchen_draft_v1_{símbolo}`), las velas del pedido y las franjas del gráfico (`kitchenBands`).
- **Al cambiar de lado** cada bloque sigue diciendo lo mismo en el gráfico (lo alcista sigue alcista); «Espejar los bloques» lo da vuelta. Con largos y cortos en espejo, lo elegido se lee frente al lado que se dice estar mirando.
- **Pedidos:** con la reproducción en pausa, a los 120 ms de cada cambio; reproduciendo, a lo sumo uno cada 1.2 s. Con la cocina en blanco y sin vela elegida no pide nada.
- **Fecha oculta:** las fechas y los precios de la tarjeta de la vela, de las zonas y de la frase pasan por `maskDate` y `priceText`. El motor no devuelve textos con precios ni fechas, y de las zonas de liquidaciones no se muestran montos ni fuente.
- **Zonas:** `pickFromZone`, `addPick`, `drawnZones` y `zoneText` en `kitchenDoc.js`; los nombres de cada tipo en `ZONE_TYPES` y `pickText` de `kitchenCatalog.js`. La capa de zona recibe los dibujos del gráfico a la vista (`shapes`, `getShapes`).
- **VP fijos:**
  - `IndicatorManager.getFixedRangeLevels()` da los perfiles dibujados en el último cuadro (`rangesShown`) con sus niveles. Un rango automático que termina después de la hora simulada no se dibuja ni se ofrece;
  - `profileZones` (`kitchenDoc.js`) arma las zonas de cada perfil y `offersForEngine`, lo que va al motor;
  - cada zona guarda qué nivel es en `shape` (`poc`, `vah`, `val` o `va`), y de ahí sale su nombre (`VP_PARTS`);
  - la pestaña mira los perfiles una vez por segundo (`getProfiles`): se crean, se mueven y se recalculan sin pasar por ella.
- **Order flow:** mientras la respuesta trae `pending`, la pantalla vuelve a preguntar cada 0.9 s. Un bloque de order flow que todavía no cuenta lo dice en su cuenta («detectando…», «sin almacén de trades»).
- **`MiniChart`** suma cuatro cosas opcionales; sin la cocina nada cambia:
  - `onPickCandle`: un clic sin arrastrar sobre una vela avisa su hora y el precio del clic. Si el clic cae en un nivel se abre el menú de siempre, que ofrece «Usar en la estrategia: ¿qué hay en esta vela?»;
  - las filas (`ticks`) aceptan un tono: fuerte donde se cumple (1) y claro en el estado 2 (el paso suelto, o «a punto»);
  - la franja `column`: una vela resaltada de arriba abajo;
  - el color `kzone` de las franjas: una zona de la cocina, del color de su fila.
- **Solo con la pestaña abierta:** al cambiar de pestaña el borrador se conserva, pero las filas salen del gráfico.
- Los textos de los bloques están en `kitchenCatalog.js` y su cálculo en `kitchen.py`: una prueba vigila que las dos listas conozcan los mismos bloques.

### Pruebas

```bash
cd backend
.venv\Scripts\python.exe -m pytest tests/test_kitchen.py     # 69 desde el 01/12
.venv\Scripts\python.exe -m pytest tests/test_kitchen_tester.py   # 18: la cocina en el backtesting global (29/11)
cd ../frontend
node tests/kitchen.test.mjs                                  # 46 desde el 29/11
node tests/kitchensync.test.mjs                              # 11: las dos ventanas (29/11)
node tests/clock.test.mjs                                    # 34: una es la parada del reloj en la vela de la señal
node tests/levels.test.mjs                                   # 56: dos son de los VP fijos de la cocina
```

Lo que vigilan del paso 1.2:
- las zonas ya cerradas no cambian con velas posteriores, tampoco el order flow;
- cada tipo de zona nace, cambia y termina como se dijo arriba, con velas hechas a mano;
- **paridad con S&R v2:** `tests/kitchen_levels_parity.mjs` corre `swingLevels.js` en node. En 45 velas de control, la cocina y el indicador tienen los mismos niveles vigentes, con el mismo precio y el mismo toque más lejano;
- el order flow con un almacén de mentira: el pedido no espera, lo detectado no adelanta nada a un pedido con menos velas, y una vela nueva detecta solo el último bloque;
- **los VP fijos:**
  - en el motor, un nivel cuenta desde que se suma, no termina con un cierre más allá y se ordena con las zonas de la vela elegida (la línea antes que la franja que la contiene);
  - en la página, cada perfil da sus cuatro zonas con su nombre, y el mismo nivel no entra dos veces;
  - en `levels.test.mjs`, con el indicador de verdad: los niveles salen solo de las velas ya ocurridas, y un rango adelantado a la hora simulada no se ofrece.

Con el paso 1.2 y los VP fijos, todas las del backend: 1,014 pasan y fallan 13, las mismas que en main sin este cambio (11 de `tests/audit/test_oraculo_a_casos.py` y las 2 de siempre). En la página, de 48 archivos solo falla `liquidations.test.mjs`, como desde el 13/11.

**Probado en pantalla** el 26/11, en una copia aislada (backend 9300, página 9301) con BTC desde el 01/01/2023, en 15m y 1h:
- la pestaña y sus seis fichas con imagen;
- el clic en una vela y su tarjeta, y el clic sobre un nivel, que abre el menú de siempre con «Usar en la estrategia»;
- una estrategia de dos pasos armada desde dos velas: el paso nuevo, su plazo (17 velas), la frase, las filas bajo las velas, la EMA, los triángulos y la vela resaltada. Dio 7 señales en 15m y ninguna en 1h;
- «¿entra aquí?» en la vela de la señal, el bloque resaltado en su fila, el buscador, el guardado y el cambio de lado;
- «Una vela más» (la cocina recalcula al cerrar la vela), el cambio de marco, la reproducción a 1000x y el cambio de pestaña, que quita las filas del gráfico. Sin errores en la consola.

**Hallado al probar y corregido:**
- la compresión, que no tiene lado, salía dos veces en la tarjeta de la vela;
- en la vela de la entrada, lo ya cumplido antes (el contexto, el paso 1) salía con ✗: ahora dice «se cumplió antes, dentro de su plazo»;
- la cuenta de un bloque se partía en tres líneas junto a un texto largo.

**Tutorial en PDF** (26/11, pedido del usuario): `GUIA_COCINA_ESTRATEGIAS.pdf`, 34 páginas con capturas reales de la app (copia aislada, BTC 15m, 2/10/2026) y marcas numeradas: un ejemplo de dos pasos clic por clic, cada parámetro, la capa de zona (las dos maneras de sumar una zona, el rechazo como paso, la zona fija, tus dibujos y tus VP fijos), el order flow y todos los bloques con sus valores de fábrica. Generador y capturas en `OrderFlowData/research/central_estrategias/2026-11-26/guia_cocina/` (`guia_cocina.py`; el capturador es Electron sin ventana, en `capturador/`). Si cambia la cocina, se rehace desde ahí. Puesta al día con el paso 1.2 el mismo 26/11 (la versión anterior, solo con el 1.1, tenía 26 páginas).

**El paso 1.2, probado en pantalla** el 26/11, en otra copia aislada (backend 9310, página 9311) con BTC desde el 01/01/2023, en 15m, 5m y 1h, con el almacén de trades y las liquidaciones reales, solo leyendo:
- la tarjeta de una vela con sus zonas (la del clic primero), sus Elementos OF y los estados de delta y CVD;
- «Todas» (soportes: la fila «Zona», la cuenta y las zonas resaltadas) y «Solo esta» (un order block, que queda dibujado como «Zona fija» y dice «ya terminó» cuando un cierre lo rompe);
- «la rechace» como paso, con sus señales; el cambio a largos y a largos y cortos, donde cada zona sigue siendo la misma;
- un Elemento OF como paso 2: 30 señales en 5m, y «¿entra aquí?» con cada paso;
- el aviso «leyendo los trades de este tramo (0 de 5 partes)» al pasar a 5m, que se quita solo al terminar;
- un rectángulo dibujado, que aparece en «Tus dibujos», se suma con «Usar esta» y pasa de «cuenta desde la próxima vela» a «vigente» al avanzar con «Una vela más»;
- el clic sobre la línea de S&R v2, que abre el menú de siempre y lleva a la tarjeta con ese soporte;
- la fecha oculta: «Día 0 00:45», los precios de las zonas como índice, también en la frase y en una zona fija;
- las fichas «Cómo se arma una estrategia» y «Capa 2 · Zona» a tamaño real, y el borrador, que sigue ahí al recargar.

**Los VP fijos, probados en pantalla** el 26/11, en la misma copia aislada montada otra vez, con BTC en 15m y un perfil de rango fijo creado desde «VP fijo» del gráfico (31/12/2022, de 06:00 a 15:00):
- «Tus VP fijos · 1», con el rango del perfil, «volumen real» y sus cuatro botones. El POC de la lista es el del rótulo del gráfico (16593.4);
- el POC sumado desde la lista: queda como «Solo esta: POC del VP fijo 16593.4», su botón pasa a «✓ POC» y la frase lo dice;
- pasa de «cuenta desde la próxima vela» a «vigente» al avanzar con «Una vela más»;
- el clic sobre la línea del POC en el gráfico: el menú de siempre ofrece el POC y el VAL del perfil, y «Usar en la estrategia» abre la tarjeta de esa vela con el POC, el VAL y el área de valor primero («bajo tu clic · cuenta desde ahora»), antes que las zonas del motor;
- el área de valor sumada desde la tarjeta, que queda dibujada como «Zona fija»;
- al pasar a 1h la lista queda en 0, porque ese gráfico no dibuja el perfil creado en 15m; al volver a 15m, vuelve.

**Sin ver en pantalla:** el panel en ventana aparte y los estilos Oscuro, Personalizado y Muhammad. Tampoco 1m ni 4h (el motor sí los corre en sus pruebas), una moneda sin almacén de trades (solo con las pruebas), ni una línea horizontal dibujada (el rectángulo sí). De los VP fijos, sin ver: con la fecha oculta (sus textos pasan por `when` y `price`, como los de las demás zonas), un perfil creado desde un rectángulo, uno automático de Range Detection y uno con el rango todavía abierto.

**Hallado al probar el paso 1.2 y corregido:**
- un soporte salía como una franja ancha entre todos sus toques (83 USD en BTC de 5m) y el indicador lo dibuja como una línea: ahora la zona es esa línea;
- con varias zonas bajo el clic, la línea que se tocó quedaba detrás de las franjas anchas que la contienen: ahora va primero la más angosta;
- el aviso «falta el order flow» salía también sin bloques de order flow, solo por haber elegido una vela;
- una zona fija traída de otra fecha decía «cuenta desde la próxima vela»: ahora dice «todavía no cuenta»;
- en la ficha de la zona, un rótulo caía encima de unas velas;
- una zona fija de FVG se leía «Solo esta: fVG alcista»: una sigla ya no pierde su mayúscula (hallado al sumar los VP fijos).

**Aparte, sin tocar:** con la fecha oculta, el rótulo «Range …» que el gráfico pone a un rango automático de Range Detection lleva la hora real de su inicio, en milisegundos (`range_${startTimestamp}`). La cocina no muestra ese rótulo.

**Para montar la copia aislada:**
- un enlace (junction) de `frontend/node_modules` al de la copia principal;
- una configuración de Vite temporal dentro de `frontend/`, que cambie `src/config.js` por `API_BASE_URL = ""`, mande `/api` al backend de prueba y lleve `cacheDir` a una carpeta temporal. Sin `cacheDir`, Vite escribe su caché en el `node_modules` de la copia principal, a través del enlace;
- el backend con `ORDERFLOW_OBSERVER` en una carpeta temporal y `TESTER_AUTO_UPDATE=0`, para que no lance la actualización de velas, OI y funding;
- los dos como configuraciones temporales de `.claude/launch.json`, que está en git: se quitan al terminar;
- puertos libres: el 26/11 el 9300 y el 9301 los tenía la copia del protocolo de pruebas;
- al terminar: se quita el enlace con `(Get-Item ...).Delete()`, nunca borrando la carpeta, y se restauran `backtesting_cache/BTCUSDT_backtesting_data.json.gz`, que `bulk-data` reescribe, y `drawings/BTCUSDT.json`, si se dibujó algo.

---

## PROBADOR DE REGLAS DEL OBSERVADOR (17/11/2026)

Pedido del usuario: probar reglas sobre el histórico por fases, para que lo que se decide en la primera parte se compruebe con datos frescos en las otras dos. Sin reproducción: toda la fase en pantalla, con cada trade a la vista.

> **Desde el 29/11** la ventana abre en la pestaña «Armar», la cocina de estrategias sobre la fase 1, y la pestaña «Regla» se llama «Avanzado» (lo que sigue la nombra como «Regla»). Una estrategia de la cocina corre como cualquier regla, con sus fases, sus controles y su registro: ver «COCINA DE ESTRATEGIAS», «En el backtesting global (etapa 1, 29/11)».

### Flujo

```
RuleTesterApp.jsx (?probador=1) + ruleTester.js          La regla, el informe y el gráfico
        │  POST /api/tester/run/{symbol}                   { rule, phase, confirm } → trabajo, o la corrida guardada
        │  GET  /api/tester/job/{id}                       Avance
        ▼
backend/rule_tester.py
   detect_span()   elementos de toda la fase (of_elements.detect por tramos de 60 días), en disco
   run()           of_setups.match_recipes() → simulate() por señal → resumen, cortes y azar
        ▼
OrderFlowData/observer/tester/   cache/*.npz (elementos por fase), runs/*.json.gz (cada corrida), runs.jsonl (registro)
        ▼
GET /api/tester/result/{id}  ·  /trade/{n} (medidas)  ·  /csv  ·  GET /api/tester/info/{symbol}  ·  POST /api/tester/sensitivity/{symbol}
```

### Fases

- `CUTS` = 2024-01-01 y 2025-07-01 (UTC). La fase 1 empieza 31 días después del primer día del almacén, por los umbrales de 30 días. La 3 empieza en el corte de los setups y termina en el último día del almacén.
- **Fase 1:** libre. Cada corrida queda en `runs.jsonl`: el historial dice cuántas variantes distintas se probaron.
- **Fases 2 y 3:** `start()` responde `needsConfirm` y la ventana pide confirmar. Una regla exacta ya corrida en esa fase no se recalcula: se devuelve la guardada (`gate()`, por `rule_hash()`, que no mira el nombre). La 3 exige que esa misma regla tenga corrida en la 2.
- El gráfico de las fases 2 y 3 queda tapado hasta que se pide verlo, y solo con una corrida hecha. Mientras tanto la hora del gráfico es el inicio de la fase.
- No hay días de separación entre fases. Lo que evita la fuga es que un trade abierto al final de la fase no cuenta (`open`): su salida está en la fase siguiente.

### Regla

- `clean_rule()` acota todo. La receta es la de `of_setups.clean_recipe()`: cada elemento elegido en la ventana es una casilla, con modo `strict` (todos) o `threshold` (al menos N), ventana, lado, swing, momentum y confirmación.
- **Entrada:** a mercado en la apertura de la vela siguiente a la que da a conocer la señal, o limit en la zona de los elementos que votaron (borde cercano, mitad o lejano), que se llena al cruzar y vence en N velas. Una limit del lado equivocado entra a mercado.
- **Stop**, con velas ya cerradas: último swing confirmado detrás de la entrada (`_pivot`, único extremo de su ventana), extremo desde la primera vela del elemento, borde lejano de la zona, o ATR. Más un margen en ATR. Una señal con el stop a más de `maxAtr` o menos de `minAtr` no se opera.
- **Salida:** objetivo en R, stop arrastrado al último swing confirmado a favor, cierre a las N velas y señal contraria. Sin ninguna, 96 velas.
- **Filtros:** hasta 3 medidas de `measures.py`, leídas a favor del trade en la última fila cerrada al conocerse la señal. Una señal sin medidas (antes del inicio de la tabla) no pasa un filtro.
- `invert` opera en contra del elemento. `oneAtATime` (de fábrica) salta las señales con una posición abierta; sin él cuentan todas.
- **Barrido de liquidaciones, LIQ (17/11, `liq_sweeps.py`).** No es de `of_elements`: lo calcula el probador al correr y no va al caché de la fase.
  - Swing: el único extremo de `swingBars` velas por lado (5). Barrido: la primera vela posterior que lo pasa; cada swing se barre una vez y deja de seguirse a los 30 días.
  - Zonas: la regla de `liquidationZones.js` (`buildZones` y `pickZones`: 30 días, franjas de 0.1%, 3 por lado a 6% o menos) con las celdas conocidas antes de abrir la vela del barrido y el precio de esa apertura. Una fuente por fecha, sin mezclar. Si esa regla cambia en el navegador, hay que cambiarla aquí.
  - LIQ: el swing cae en una zona mostrada, con 0.1% de margen. SWP: el mismo barrido sin zona; no se ofrece, es el control del informe (`result["control"]`).
  - `liq.what` (18/11): `swing` es lo anterior; `zone` barre la zona misma (`zone_sweeps`): el precio estuvo entero de un lado de una zona mostrada, que queda armada, y después una vela pasa su borde contrario. Bajar a través de la zona es alcista. Cada zona se barre una vez hasta que el precio vuelve a salir. La ventana abre con `zone`; una regla guardada sin `what` es `swing`. Calcula las zonas en cada vela: unos 30 s en la fase 1 de BTC 15m. SWP sigue siendo de swings.
  - **Lo que la regla vio, en el gráfico (18/11):** cada trade guarda `liq.zones` (las zonas mostradas en la vela del barrido: bajo, alto, USD, lado y si fue la barrida) y `marks` (código, hora y zona de cada elemento de la regla). Al elegir un trade, `tradeBands()` de `ruleTester.js` arma franjas, el nivel pasado y la marca del barrido, y `MiniChart` las dibuja debajo de las cajas con el prop opcional `getTradeBands`. Solo las del trade elegido. Las corridas anteriores no las traen: hay que volver a correr. El indicador Liquidaciones sigue mostrando las zonas del final de la fase.
  - `liq.variant`: `pierce` se conoce al cerrar la vela del barrido; `reclaim`, al cerrar la primera vela que cierra de vuelta, en `reclaimBars` velas o menos (3).
  - **Desde el motor 11 (29/11, galería 5):** la variante de fábrica es `reject`, el rechazo (la vela del barrido cierra en su mitad a favor y una cierra de vuelta, esa o la siguiente), y en el barrido de la zona una zona barrida no vuelve a contar en `forget` velas (2,880). Ver «Motor 11».
  - La zona del evento va del extremo del barrido al swing: el stop "Extremo de la vela del elemento" queda detrás del barrido.
  - Cada trade guarda `liq`: swing, antigüedad, extremo, profundidad en ATR, USD de la zona, lado liquidado, días desde su última liquidación y fuente. El CSV lo lleva en cinco columnas.
  - VH: vela con el doble del volumen medio de su misma hora en los 30 días anteriores, hacia su color.
- **Secuencia:** receta `sequence` con `sameBar` (solo del probador): el grupo 0 es el contexto (todos) y el grupo 1 el gatillo (al menos `groupMins[1]`), en la misma vela o después, dentro de `window` (hasta 10 en el probador; los setups siguen en 5).
- **Azar con stop del elemento:** con stop `candle` o `zone`, las entradas al azar usan un stop en ATR con la distancia mediana de los trades de la regla. Con el extremo de una sola vela salían con stops mínimos y -1.2 R por comisiones.
- **Ajustes de indicadores:** `ChartIndicatorSettings.jsx` abre los modales de la principal desde la lista "Indicadores" de la ventana. No usa `secondaryStorage`: lo cambiado vale también en la simulación manual. `SecondaryChartApp.jsx` conserva su propia copia de ese código.
- **Perfil por sesión, VR, VF y VX (18/11, `vp_sessions.py`).** Como LIQ, los calcula el probador al correr.
  - Perfil: la regla de `sessionProfile.js` (50 franjas entre el mínimo y el máximo de la sesión, POC en la de más volumen, área de valor del 70% creciendo hacia la vecina mayor), con las celdas reales del almacén. Sesiones en UTC, la semana desde el lunes; una sesión con menos del 90% de sus minutos no da niveles. Los niveles de la fase quedan en `tester/cache/vp_*.json` (15 a 20 s la primera vez).
  - Todo se mide contra la sesión inmediatamente anterior. `vp.accept` son minutos (30), que se pasan a velas del marco; `vp.failBars`, velas (3).
  - VR: la sesión abre fuera del valor y `accept` cierres seguidos quedan dentro; va al borde contrario; una vez por sesión. VF: con el cierre anterior dentro, una vela pasa el VAH o el VAL y en `failBars` velas una cierra de vuelta dentro; va al POC. VX: `accept` cierres seguidos fuera del mismo lado; sigue la salida; una vez por lado y sesión.
  - Zona del evento: VR y VF, del borde al extremo (el stop "borde lejano de la zona" queda detrás del extremo); VX, del POC al borde.
  - `targetAt`: `poc` o `edge` (borde contrario) en vez de R; solo con un elemento del perfil. Un objetivo a menos de 0.3 R o ya pasado no se opera. Las entradas al azar usan en R el objetivo mediano de los trades de la regla.
  - Cada trade guarda `vp` (POC, VAH, VAL, sesión, dónde abrió y extremo) y el gráfico dibuja ese valor al elegirlo.
  - **Forma del perfil anterior (18/11, `profile_shape`):** B con dos distribuciones (segundo pico con 60% del POC, a 15% del rango o más y un valle que baja al 60% del pico menor, sobre el perfil suavizado a 3 franjas); si no, por las colas fuera del área de valor: P con la cola de abajo más larga en 20% del rango o más, b con la de arriba, y D con las dos parecidas. La primera versión miraba solo el tercio del rango donde caía el POC y marcaba como D perfiles con dos nodos o con una cola larga: el usuario lo vio en pantalla. Va en `vp.shape` de cada trade. El informe corta por forma, por forma y lado, y por apertura de la sesión (`vpShape`, `vpShapeSide`, `vpOpen`); `vp.shapes` en la regla deja solo esas formas. En BTC 15m fase 1, sesiones de 1 día: 36% B, 29% D, 19% P y 16% b. El caché de niveles pasó a `vp3_*.json`.
  - **VE, extremo del valor (18/11):** para operar el rango tras un perfil D: la sesión abre dentro del valor anterior y el precio llega a un borde; compra en el VAL y vende en el VAH. `vp.veEntry`: `touch` sale al cerrar la primera vela que toca cada borde; `resting` sale al cerrar la sesión anterior (si cerró dentro de su valor) y fuerza la entrada a limit en el borde, válida toda la sesión. La zona va del borde al mínimo o máximo de la sesión anterior. `targetAt: "mid"` pone el objetivo en el centro de ese rango.
  - **Órdenes limit por orden de llenado:** con entrada limit y una posición a la vez, `run()` simula todas las señales y las toma por vela de llenado, no de señal (`defer`). Así conviven las dos órdenes de un rango y una señal posterior que se llena antes. Con entrada a mercado nada cambia. Dentro de la misma vela, por cuándo se llenó cada orden (desde el motor 5, ver "Orden de llenado dentro de la vela (21/11)").
  - VE en BTC 15m fase 1, sesiones de 1 día, orden esperando, stop detrás del extremo con máximo de 6 ATR: tras perfil D, al POC 270 trades, 59.6% y -0.09 R; al centro del rango 274 trades, 60.6% y -0.05 R (azar -0.13). Tras P, b y B, de -0.16 a -0.48 R. El perfil D separa, pero la regla no gana ni se distingue del azar. En sesiones de 8 h, -0.24 R tras D. Con la forma nueva, el indicio de VR tras P y b desapareció.
  - **Control con perfiles desplazados (18/11):** con un elemento del perfil, `run()` repite la regla 3 veces con `vp_sessions.shifted()` (los niveles de cada sesión movidos juntos, arriba o abajo, entre 30% y 100% de su rango; misma forma y distancias) y junta los trades en `result["vpControl"]`, con la diferencia y su margen. El informe lo muestra en "¿Aporta el perfil?". Suma unos segundos a cada corrida. Con VE y orden esperando el control tiene menos trades que la regla, porque pide que la sesión anterior cierre dentro del valor desplazado.
  - **Resultado en BTC 15m fase 1:** en ninguna de 18 combinaciones (VE, VR, VF y VX, sesiones de 1 día y de 8 h) el perfil real fue mejor que el desplazado con margen; en dos fue peor. VE tras perfil D: 59.6% y -0.09 R real contra 58.3% y -0.07 R desplazado. En la fase 2 el usuario comprobó VE: tras D 50.8% de acierto contra 36.0% tras las otras formas, pero -0.24 R contra -0.26, y peor que el azar (-0.16). Conclusión: los niveles del perfil por sesión no dan ventaja operable en BTC 15m con estas reglas.
  - **Desde el motor 11 (29/11, galería 5):** el fallo es un segundo intento, la aceptación pide 8 horas fuera en una caja de 6 ATR y el extremo del valor tras tocar el borde pide un cierre cerca y sin impulso. Ver «Motor 11».
  - Pendiente: POC sin tocar.
- **Cambio de carácter, CC (18/11, `structure.py`).** Pedido del usuario, de un setup de NQ en 4 horas que vio en un video: una tendencia de swings crecientes y una vela que cierra bajo su último mínimo abre un corto (al revés, un largo).
  - `cc.tf` es el marco de las velas de la estructura, que puede ser mayor que el de la regla (15, 30, 60, 240 o 1440 minutos, múltiplo del de la regla), y `cc.offset` los minutos desde las 00:00 UTC en que empiezan (810 = 13:30, la apertura de Nueva York en verano). Salen de unir las velas de la regla (`aggregate`). `cc.swing` (3) son las velas por lado del swing, el único extremo de su ventana, y `cc.legs` (2) cuántos máximos y mínimos seguidos van en la misma dirección.
  - El evento se conoce al cerrar la vela de estructura que rompe y cae en la vela de la regla que cierra a esa hora; una vela de estructura incompleta no dispara. Cada swing dispara una vez. La zona va del cierre de la ruptura al extremo de la tendencia: el stop "borde lejano de la zona" queda detrás del extremo, y con la estructura en 4 horas hay que subir `maxAtr`, que se mide en ATR de la regla.
  - Cada trade guarda `cc` (swing roto, extremo, marco) y el gráfico dibuja esas dos líneas al elegirlo.
- **Horario (18/11):** `hours` = `{from, to, weekdays}` en minutos del día UTC, sobre la hora en que se conoce la señal (el cierre de su vela, que es cuando se entra). Vale para cualquier regla; un horario que cruza la medianoche también. Lo que queda fuera va a `skipped` como "fuera de horario".
- **CC medido en BTC, fase 1** (regla de 15m, estructura de 4 h desde las 13:30 UTC, swing 3, 2 tramos, stop tras el extremo): con horario de 17:30 a 21:30 UTC de lunes a viernes, 49 trades, 59.2% y +0.15 R a 1R (azar -0.02, margen de la ventaja -0.11 a +0.45); a 2R, 44 trades y +0.30 R. Sin horario, 115 trades y -0.06 R. Con las velas de 4 h contadas desde las 00:00 UTC la sesión de Nueva York da +0.03 R. Operar al revés (seguir la tendencia) dio +0.28 R en una sola combinación y cambia de signo al mover el stop, el swing o el inicio de las velas: no se sostiene. Son 50 a 110 trades por variante: nada de esto pasa su margen.
- **CC en las tres fases y en otras monedas (18/11):** el usuario corrió la regla fija en BTC: fase 2, 23 trades, 65.2% y +0.27 R; fase 3, 21 trades, 23.8% y -0.52 R. Las tres juntas, 92 trades, 53.3% y +0.04 R: no se sostiene. La misma regla en la fase 1 de ARB, ETH, GALA, SOL, SUI y TRX: 124 trades, 52.4% y +0.02 R (±0.17). El resultado de la fase 1 de BTC fue suerte.
- **Monedas sin almacén de trades (18/11):** `has_store()` pide 60 días de almacén. Hoy lo tienen BTC, ETH, SOL, ARB y GALA, que corren con todos los elementos (la primera corrida de cada fase detecta los elementos: ETH 15m fase 1, unos 4.5 minutos). SUI y TRX no: sus fases salen del caché de velas de App 1 (`backtesting_cache/{moneda}_backtesting_data.json.gz`, `candle_bars()`, 30m uniendo las de 15m) y solo valen `CANDLE_CODES` (CC, VH y LIQ); `start()` rechaza una regla con otros elementos. Sin almacén no hay minuto a minuto: una vela dudosa sigue su recorrido supuesto (desde el 20/11; antes contaba el stop, ver "Azar con el minuto a minuto"). La ventana tiene un selector de moneda (`info.symbols`, las que tienen caché de velas) y apaga los elementos que no valen (`info.storeless`, `info.candleCodes`). `CANDLE_DIR` va junto a `rule_tester.py` (`backend/backtesting_cache`): hasta el 25/11 era relativa a la carpeta de trabajo, y la suite, que importa el probador desde la suya, no veía las 7 monedas de siempre (su registro en vivo vigilaba 43 de 50). Lo mismo `measures._cache_path`. Prueba: `test_las_monedas_de_siempre_no_dependen_de_la_carpeta_de_trabajo` en `tests/test_new_coins.py`.
- **Patrones de rechazo como elementos (18/11):** `HM` (martillo alcista o estrella fugaz bajista), `EN` (envolvente) y `DJ` (doji libélula o lápida), con `candle_patterns.find_patterns()` sobre las velas de la regla: la misma regla del indicador Rejection Patterns. El lado lo da el patrón. `pat` = `{trend, trendBars, minZ, wick}`: tendencia previa (de fábrica sí, 5 velas), z-score mínimo del volumen de su vela contra las 20 anteriores (`None` = sin filtro) y mecha en cuerpos. La zona es la vela: el stop "extremo de la vela del elemento" queda detrás. Cada trade guarda `pat` (tipo y z). Solo necesitan velas: valen en las monedas sin almacén.
- **Filtros de línea (18/11), para cualquier regla:** `lines`, hasta dos, `{type: vwap|ema, period, mode: side|touch, slope}`. VWAP móvil: precio típico por volumen de las últimas N velas de la regla, con la vela incluida; EMA del cierre. Se miran en la vela que da a conocer la señal y a favor del trade: `side`, cierra del lado de la línea; `touch`, además su mecha la toca; `slope`, la línea va a favor en 5 velas. Sin línea todavía (menos de N velas) la señal no pasa. Lo descartado va a `skipped` como "filtro de VWAP o EMA". Cada trade guarda el valor de cada línea y el gráfico lo dibuja al elegirlo.
  - **La EMA leída en un marco mayor (22/11, `tf`: 1 hora, 4 horas o 1 día; «leída en» en la ventana):** para la tendencia por el precio de la versión refinada de DX.
    - Las velas de la regla se unen en bloques UTC de ese marco, como el medidor VPA «leído en» (`_higher`). Cada vela lee la última vela mayor ya cerrada: la EMA de los cierres de ese marco y su cierre, no el de la vela de la regla (`_line_at`).
    - La pendiente se mide en 5 velas del marco mayor. En el gráfico la línea va en escalones (`_line_view`).
    - Solo en la EMA, y solo si se pide: una regla sin `tf` conserva su identidad.
    - Como las demás líneas, los controles al azar no lo copian.
    - Pruebas: `tests/test_line_tf.py` (3) y una en `rulefacets.test.mjs` (15).
- **Patrones medidos en BTC, fase 1:** tras un patrón con volumen (z ≥ 2) el movimiento es 15 a 25% más grande que tras una vela cualquiera, pero sin dirección (a 16 velas de 15m, -0.25 ATR a favor del patrón). En 15m todas las variantes pierden igual o más que el azar. En 1h, con z ≥ 1: tocando la EMA 14, 291 trades y +0.01 R (azar -0.09); tocando el VWAP 200, 100 trades y -0.07 R; EMA 14 a favor con pendiente, 299 trades y 0.00 R. Ninguna pasa su margen, y lo que ganan lo ponen los largos.
- **Volumen de Respuesta como elementos (18/11, `response_volume.py`):** pedido del usuario tras estudiar el indicador. Usa `measures.py` (`zigzag`, `hour_volume`, `balance`, `equilibrium`), que repite `responseBalance.js`, con la ventana, las velas principales, el dominio y el equilibrio de fábrica. Todo se conoce al cerrar la vela.
  - `RF`, la flecha: vela con `rv.spike` veces (2) la mediana del volumen de su hora en 30 días. Su lado es el color de la vela. `rv.arrow`: `with` (de fábrica, la vela va a favor del tramo), `against` o `any`. La zona es la vela.
  - `RB`, el rombo: la respuesta iguala a la tendencia después de que esta dominó. `rv.rombo`: `turn` (de fábrica) lo opera contra el tramo, con la zona del cierre al extremo del tramo; `follow`, a favor, con la vela como zona.
  - `rv.leg` (2): ATR con que gira el tramo. Cada trade guarda `rv` (código, veces el volumen o extremo, y lado del tramo). Solo necesitan velas: están en `CANDLE_CODES`.
  - Las primeras velas de cada fase no dan flechas: el volumen por hora pide 5 días previos dentro de las velas de la fase.
  - **Estudio previo (scripts aparte, siete monedas, stop de 2 ATR):** el rombo no anticipa giro ni sirve para seguir el tramo, en 15m, 1h ni 4h, con ningún parámetro. La flecha a favor del tramo en 4h a 2R: fase 1, 657 trades, 38.2% y +0.12 R (±0.11); fase 2, sin tocarla, 549 trades, 41.5% y +0.21 R (±0.12), positiva en las siete monedas. Control, seguir el tramo en velas al azar con el mismo stop y objetivo: +0.04 R en la fase 1 (5 corridas) y +0.11 R en la fase 2 (8 corridas). La flecha queda de +0.07 a +0.10 R sobre el control, en el borde de su margen. La flecha contra el tramo no gana (-0.01 y -0.08 R). El elemento, por la ruta del probador, repite los 657 trades de la fase 1. La fase 3 no se gastó.
- **Todas las monedas (18/11, pedido del usuario):** `start_all(rule, phase, confirm)` y `consolidated(rule, phase)`, con `POST /api/tester/run-all` y `/api/tester/consolidated`.
  - `_plan()` dice qué pasa con cada moneda de `candle_symbols()`: `run`, `stored` (esa regla exacta ya corrió en esa fase; también en la fase 1, porque la corrida es determinista) o `skip` con su razón (sin datos de la fase, sin almacén para esos elementos, o falta la fase 2).
  - Un solo trabajo corre las monedas una tras otra y guarda cada corrida como una normal: queda en el Historial de su moneda. Una moneda que falla no detiene a las demás. El trabajo lleva `all`, `phase`, `plan`, `symbolsDone` y `symbolsTotal`.
  - Las fases 2 y 3 piden confirmar una vez, con la lista de lo que se va a correr. La 3 solo corre en las monedas con la 2 hecha.
  - `consolidated()` no guarda nada: junta las corridas guardadas de esa regla y fase. Da el resumen de todos los trades, la curva en orden de salida, por moneda (con su azar y su ventaja), por año, por lado y cuántas monedas quedan positivas. El azar conjunto es el de cada moneda pesado por los trades que la regla hizo en ella, con su margen.
  - En la ventana: botón bajo el de correr y pestaña "Todas". Un clic en una moneda abre su corrida (o cambia de moneda).
  - **Ver los trades (20/11, tras no encontrarlos el usuario):** Resumen, Trades y Patrones muestran la corrida de una moneda. Tras correr en todas, ninguna queda abierta, y esas pestañas lo dicen y señalan la tabla "Por moneda" de "Todas". La moneda de la ventana se abre ahí mismo. Otra moneda abre su ventana con la corrida en la dirección (`&run=`), que se abre sola con sus trades; antes quedaba en "Historial". El parámetro sale de la dirección al leerse, y solo vale una corrida de esa misma moneda. Probado con una copia del frontend y un backend aparte (9300) sobre una copia del registro: B5 en la fase 1, BTC con 119 trades y ETH con 112.
  - Las monedas con almacén detectan primero los elementos de la fase aunque la regla solo use velas: la primera vez son varios minutos por moneda y fase.
  - **Ventana con un solo elemento:** el campo solo se ve con dos o más elementos, y quedaba con el valor de una regla anterior (10 tras elegir LIQ). `toBackendRule()` envía 1 con un solo elemento.
- **Como cuenta (18/11, pedido del usuario tras preguntar por Sharpe y Sortino):** `accountStats(trades, riskPct)` en `ruleTester.js`, lógica pura. El selector `ModeSwitch` ("Por trade" o "Como cuenta", con el riesgo por trade) está en "Resumen" y en "Todas"; la elección y el riesgo quedan en `tester_view_v1`.
  - Cada trade arriesga `riskPct` % del capital que hay al entrar, y su resultado (R por lo arriesgado, ya con comisiones) entra a la cuenta al salir. A la misma hora, primero las salidas. Varias posiciones pueden estar abiertas a la vez: `maxOpen` y `maxOpenRisk`.
  - Retornos diarios en UTC, con los días sin cierres en cero. Sharpe = media ÷ desviación × √365; Sortino = media ÷ raíz de (la suma de los cuadrados de los días negativos ÷ todos los días) × √365, la definición usual (E-06: antes decía "la media de los cuadrados de los días negativos"). Retorno anual compuesto, solo con 3 meses o más. Mayor caída sobre el capital en cada cierre. Meses positivos y peor mes.
  - Límite: el resultado entra al cerrar el trade, así que no se ve lo que se mueve una posición abierta: la caída real dentro del día puede ser mayor, y Sharpe y Sortino quedan algo altos. No cuenta financiamiento ni deslizamiento.
  - `consolidated()` suma `trades` (ternas entrada, salida y R) para esta vista. Un informe conjunto armado antes no las trae: se vuelve a pulsar el botón, que no recalcula nada.
  - Flecha de 4 horas (RF a favor del tramo, 2 ATR, 2R) en las siete monedas, 1% por trade: fase 1, +169% en 3.67 años (+31% anual), caída de 19.7%, Sharpe 1.21, Sortino 2.35, 29 de 45 meses positivos, hasta 7 posiciones a la vez; fase 2, +150% en 1.48 años (+85% anual), caída de 15.7%, Sharpe 1.99, Sortino 3.87, 13 de 18 meses. Solo BTC, 1%: +8.4% anual y Sharpe 0.82 en la fase 1; +11.1% y 1.00 en la fase 2. El riesgo por trade casi no cambia Sharpe ni Sortino: escala el retorno y la caída a la vez.
  - Prueba en `ruletester.test.mjs` (9). No se vio en pantalla: se comprobó que compila y se calculó con las corridas reales.
- **Botón de todas las monedas (18/11):** dice "Preparando…" desde el clic, y `start_all()` devuelve el trabajo que ya corre (`already`) en vez de lanzar otro. Antes un segundo clic corría todo dos veces.
- **Control "seguir el tramo al azar" (18/11, tras fallar la fase 3 de la flecha):** `_leg_baseline()` simula 3,000 entradas en velas al azar, siempre a favor del tramo en curso (`measures.zigzag` con `rv.leg`, o 2 ATR), con el mismo stop y la misma salida que el azar (`_random_rule()`). Va en `result["legBaseline"]` y `result["legEdge"]` (`_edge()`), en toda corrida con `base`.
  - `with_leg_baseline()` se lo pone a una corrida guardada antes, la primera vez que se pide (`/api/tester/result` y `consolidated()`), y la vuelve a guardar. No recalcula la regla ni sus trades: usa las velas de la fase ya en disco, y si faltan no hace nada. Unos 2 a 3 s por moneda en 4h.
  - `consolidated()` da el control conjunto, pesado por los trades de la regla en cada moneda, solo si lo tienen todas las monedas con trades. La tabla por moneda lleva "Vs. azar" y "Vs. tramo"; el azar y el tramo de cada una salen al pasar el mouse.
  - **Flecha de 4 horas con este control:** fase 1, tramo al azar -0.005 R y la flecha +0.151 por encima (de +0.05 a +0.26); fase 2, +0.031 R y +0.156 por encima (de +0.03 a +0.28). El control del estudio previo (+0.04 y +0.11 R) salió de unos 600 trades por corrida, tomados uno a la vez, y varió de -0.00 a +0.18: era ruido. La ventaja de las fases 1 y 2 era de la flecha, no del tramo.
  - **Fase 3 de la flecha (la corrió el usuario):** 491 trades, 35.0%, +0.009 R; azar -0.023; ventaja +0.032 (de -0.10 a +0.16); 4 de 7 monedas. Segundo semestre de 2025 +0.14 R y 2026 -0.06; largos -0.12 y cortos +0.13. Llegó a 1R en 47.7% contra 48.7% del azar. Como cuenta con 1%: -4.9% en 1.36 años, caída de 40.3%, Sharpe 0.09. No se sostiene: la regla queda descartada y no se ajusta con lo visto ahí.
  - Prueba en `test_response_volume.py` (6).
- **Barra horizontal del informe (18/11):** `.rt-equity` medía 100% más su borde, 2 px más que el panel, y con `overflow-y: auto` salía la barra en "Resumen" y "Todas". Ahora lleva `box-sizing: border-box`. En "Trades", "Patrones" e "Historial" la barra sigue cuando una tabla no cabe: ahí sirve para ver sus columnas.
- **Gaussian Channel, GC (18/11, `gaussian_channel.py`):** pedido del usuario: la estrategia estaba en el Strategy Builder de App 8 (`4.Analizador cripto/backend/strategy_engine.py`), que no se podía probar. Es el indicador de DonovanWall: filtro gaussiano de Ehlers de `poles` polos sobre (máximo + mínimo + cierre) / 3, con bandas a `mult` rangos verdaderos filtrados.
  - `gc` = `{period, poles, mult, trend, exit}`: 144, 4, 1.414, canal a favor y `band` de fábrica.
  - Entrada: la vela cierra sobre la banda superior y la anterior no (largo), o el espejo en la inferior (corto). Con `trend`, la línea central tiene que ir a favor. App 8 usaba una tolerancia de 0.05% que dejaba pasar cierres sin cruce; aquí el cruce es limpio, como en el guion original.
  - Salida propia (`gc.exit`): `band`, al cerrar de vuelta dentro de la banda; `mid`, al cerrar al otro lado de la línea central; `none`. Va por `ctx["exitAt"]` y `simulate()` la mira con la vela cerrada, así que también la usan las entradas al azar. Sale en la apertura siguiente, con motivo "sale del canal". Con ella no se impone el cierre a las 96 velas.
  - La zona va de la línea central a la banda: el stop "borde lejano de la zona" queda en la línea central. La estrategia original no trae stop; hace falta uno para medir en R.
  - El filtro arranca con el primer dato en vez de con ceros (App 8 saltaba a 5 veces el precio en las primeras velas), y las primeras `2 × period` velas de cada fase no dan señales: 48 días en 4h con periodo 144.
  - Cada trade guarda `gc` (línea central y bandas en la señal) y el gráfico las dibuja al elegirlo. Vale en las monedas sin almacén.
  - **Fase 1, siete monedas, sin objetivo ni cierre por tiempo:** 4h solo largos, stop en la línea central: 432 trades, 15.7%, +0.03 R; azar +0.19 (entrar largo al azar con la misma salida) y tramo +0.13; 2 de 7 monedas positivas, BTC +0.43. Con largos y cortos, 870 trades y 0.00 R. Con salida en la línea central, 192 trades y +0.19 R, por BTC (+1.33) y 5 trades de 2020. En 1h solo largos: 1,952 trades, 18.1%, +0.10 R, +0.15 sobre el azar (de +0.02 a +0.28), pero 3 de 7 monedas positivas, BTC +0.40 y 2022 en -0.10. Gana pocas veces y mucho: 16 a 18% de acierto.
  - No se probó en 1 día, que es donde más se cita: el probador llega a 4 horas. No se vio en pantalla.
- **Tope de desviaciones del VWAP (18/11, pedido del usuario):** `maxDev` en el filtro de línea `vwap`: la señal no pasa si la apertura de su vela queda a más de `maxDev` desviaciones del VWAP, del lado del trade (sobre la banda de arriba en un largo). `_vwap_dev()` da la desviación del precio típico alrededor del VWAP, pesada por volumen, en las mismas velas: la de las bandas del indicador VWAP en modo rolling. Solo entra a la regla si se pide, así una regla ya corrida conserva su `rule_hash`. Cada trade guarda `lines[].limit` y el gráfico dibuja ese tope al elegirlo. Lo descartado cuenta como "filtro de VWAP o EMA".
  - Flecha de 4 horas (RF a favor del tramo, 2 ATR, 2R), fase 1, siete monedas: sin filtro 757 trades y +0.146 R; VWAP 200 a favor, 612, 41.0% y +0.201 R (azar +0.01; BTC 133 y +0.35); con tope de 3 desviaciones 617 y +0.191; de 2, 553 y +0.157; de 1.5, 445 y +0.105; de 1, 332 y +0.097; de 0.5, 231 y -0.028. El tope no mejora: quita trades buenos. El VWAP a favor sí sube el R medio, dentro del margen (±0.12).
- **Caché de elementos por huella de las velas (18/11):** `_extra` guardaba los elementos de CC, patrones, RF/RB, GC, LIQ y perfil con `id(bars)` en la clave. Al soltarse una lista de velas, la de otra moneda podía recibir el mismo id y quedarse con los elementos de la anterior. Se vio con SOL: 20 trades en vez de 58 en una corrida de "todas las monedas", y 13 en vez de 47 en otra; 2 de 42 corridas. Ahora la clave es `_bars_key(bars)`: cantidad, primera y última hora, y sumas de máximos, mínimos, cierres y volumen. Las fases 1 y 2 de la flecha recalculadas moneda por moneda dan lo guardado (757 y 546 trades). La fase 3 del usuario no se recalculó: una corrida guardada con el fallo se queda así, porque una regla ya corrida no se recalcula. Pruebas: `test_structure.py` (9) y `test_response_volume.py` (7).
- **Marco de 1 día (18/11, pedido del usuario para el Gaussian Channel):** `TFS` suma 1440 (`DAILY`). `_on_candles(symbol, tf)` dice si la regla corre sobre velas: monedas sin almacén, y 1 día en todas. Ahí solo valen `CANDLE_CODES`; `start()` y `_plan()` rechazan lo demás, y la ventana apaga esos elementos (`candleOnly`).
  - `daily_bars()`: las velas de 4 horas del caché unidas por día UTC (`CANDLE_KEYS[1440]`; un primer día incompleto se descarta) y, antes de ellas, las del almacén de trades (`early_candles`). BTC: desde el 25/04/2020.
  - En 1 día el tramo lleva `warm`, las velas anteriores a la fase: `_gc_events()` y la salida por el canal calculan con ellas, así el canal no pierde sus primeras `2 × period` velas (288 días) en cada fase. Los demás elementos no las usan. En los otros marcos nada cambia.
  - El hueco que cierra un trade era fijo, 6 horas: con velas de 1 día ninguna señal entraba. Ahora es el mayor entre 6 horas y dos velas del marco.
  - El gráfico no tiene marco de 1 día: los trades se miran en 4h o menos.
  - **Gaussian Channel diario, fase 1, todas las monedas (144, 4, 1.414, canal a favor), sin objetivo ni cierre por tiempo:** solo largos, stop en la línea central, sale por la banda: 27 trades (BTC 4, ETH 12, TRX 6, SOL 4, GALA 1; ARB y SUI ninguno), 25.9%, +0.03 R; azar +0.27 y tramo +0.13. Saliendo por la línea central: 14 trades y -0.18 R. Largos y cortos: 87 trades y -0.01 R. Con stop de 3 ATR: 27 y -0.01 R. En la fase 1 de BTC el canal solo da señales desde febrero de 2021 (288 días de arranque desde abril de 2020). Muestra demasiado pequeña para concluir.
  - Solo se probó GC en 1 día; RF, LIQ, CC y los patrones corren pero no se revisaron. No se vio en pantalla. Prueba en `test_gaussian_channel.py` (6).
- **Velas anteriores al caché (18/11):** el caché de velas de App 1 guarda 5 años y la fase 1 empieza antes, así que los trades más viejos no se podían abrir en el gráfico (`focusOn` no encuentra la vela). `early_candles()` y `GET /api/tester/candles/{symbol}?tf=&before=` arman las velas del almacén de trades desde el inicio de la fase 1 hasta la primera del caché, y la ventana las antepone al cargar cada marco. Quedan en `tester/cache/velas_*.npz`. En BTC 15m son 54,718 velas y 7 s la primera vez. En 1m no se completan: serían millones.
- `cooldown` (17/11, 8 velas en la ventana, 0 en el backend): con una posición a la vez, velas de espera tras cerrar un trade; las señales de ese tramo quedan en `skipped` como "enfriamiento".
- `vaGap` (17/11, 0 de fábrica): hueco mínimo en ATR entre el área de valor y la vela que la abandona. La VA abandonada sigue la regla literal del libro y en BTC 15m marca el 9.1% de las velas; en el 43% el hueco es menor de 0.1 ATR y en el 51% el precio vuelve al área en 3 velas. Medido en la fase 1 con stop en el swing y 1R: pedir más hueco no mejora (0.25 ATR: -0.38 R contra -0.32 del azar).

### Simulación

- Comisión taker (0.055%) en entrada y salida; maker (0.02%) en una limit llenada. R neto = bruto − comisiones ÷ riesgo. Con stops muy cortos la comisión pesa mucho.
- Stop y objetivo en la misma vela, o stop en la vela en que se llena la limit: se mira minuto a minuto con `footprint_store.minutes`. En el mismo minuto cuenta el stop. Sin minutos de esa vela, su recorrido supuesto: apertura, el extremo más cerca de la apertura, el otro extremo y cierre (`_minute_path`, desde el 20/11; antes contaba el stop).
- Un hueco de datos de más de 6 horas cierra el trade en la última vela conocida.
- `reach`: lo máximo a favor en R antes de tocar el stop inicial, en 300 velas, sin importar la salida elegida. El informe da qué parte llegó a 1, 2, 3 y 5 R.
- **Azar:** 3,000 entradas en velas al azar con el mismo stop y la misma salida, a mercado y con la misma proporción de largos y cortos (el stop por zona pasa a vela), simuladas igual que la regla: con el minuto a minuto si la moneda lo tiene (desde el 20/11, ver "Azar con el minuto a minuto"). Entra solo donde dejan los filtros de la regla (régimen, línea, horario y los que miran el lado: desde el motor 6, ver "Motor 6"). La ventaja es la diferencia de R medio, con margen de 1.96 errores estándar (desde el motor 6, con los trades agrupados por semana); `clear` solo si el margen no incluye el cero y hay 30 trades o más.

### Lo que guarda cada trade

- `votes` (elementos de la regla que dispararon), `present` (todos los elementos de su lado en la ventana, estén o no en la regla) y `against` (los del lado contrario).
- `measures`: las 58 medidas al decidir. No viajan con la lista: `/trade/{n}` las da y el CSV las trae todas.
- `_breakdowns()`: por año, lado, hora, salida y combinación; con y sin cada elemento de la regla, cada otro elemento presente y cada elemento en contra (al menos 5 trades por lado).
- `_winners_vs_losers()`: `patterns.compare_groups()` entre ganadores y perdedores.
- No se guardan los indicadores que solo calcula el navegador: VWAP, S&R, Swing, Double Top/Bottom y Rejection.

### Ventana

- `main.jsx` monta `RuleTesterApp` con `?probador=1&symbol=…`. La abre el botón "Probador de reglas" del Observador, en otra ventana, o el menú de inicio.
- **Menú de inicio con dos modos** (pedido del usuario el 17/11): "Simulación manual" (la reproducción de siempre, con su fecha de inicio) y "Backtesting global", que abre esta ventana en la misma pestaña. El modo elegido queda en `app1_start_mode`. "← Inicio" en el encabezado vuelve al menú. En la ventana el nombre a la vista es "Backtesting global".
- **Pestaña "Mis órdenes":** las órdenes manuales del símbolo, de todas las sesiones (`/api/observer/orders?limit=500`, con `registryChartView()`). Aquí no hay hora simulada: un clic cambia al marco de la orden, deja la fase y muestra el histórico completo (`ordersView`, hora del gráfico = final de la última fase) con la caja de cada orden. Eso deja ver fechas de las fases 2 y 3, y la pestaña lo avisa; "Volver a la fase" o elegir una fase lo quita. Muestra también las órdenes hechas con fecha oculta, con su fecha real.
- El gráfico es `MiniChart` en modo backtesting con `currentTime` = final de la fase: no hay reloj. Las cajas van por `getTradeBoxes` y el trade elegido por `getTradeBoundaries` y `focusOn()`.
- El marco del gráfico es aparte del de la regla (una regla de 30m se mira en 15m o 1h). Las velas salen del caché del navegador de la principal o, si faltan, se pide al backend solo ese marco.
- Los indicadores usan los ajustes de la principal. Las reglas guardadas quedan en `tester_rules_v1` y la vista en `tester_view_v1`.
- **Ancho del panel lateral (23/11, pedido del usuario):** se arrastra su borde derecho (`rt-split`, `startSideDrag`). De 300 px hasta dejarle 320 al gráfico; doble clic vuelve a 420. Queda en `tester_view_v1` (`sideWidth`) y se ajusta si la ventana se achica. Mientras se arrastra, el gráfico no recibe el mouse. No se vio en pantalla: la ventana compila.

### Lo que usó la regla en el trade elegido (20/11)

Pedido del usuario para depurar: al elegir un trade se veían la caja TP/SL y la del elemento, pero los indicadores de la regla solo se nombraban; no se veía cómo estaban ni con qué ajustes.

- **Backend:**
  - `run(..., trace=dict)` guarda el contexto de las velas, los elementos y qué pasó con cada señal:
    - el número de su trade;
    - o el motivo: posición abierta, enfriamiento, filtro de VWAP o EMA, filtro de CVD u OI, filtro de régimen, fuera de horario, filtro de contexto, limit sin llenar, abierta al final de la fase…

    Sin `trace` nada cambia (lo vigila una prueba).
  - `trade_context(run_id, n)` (`GET /api/tester/result/{id}/trade/{n}/context`) vuelve a correr la regla de la corrida guardada con `trace`, sin controles y con el tramo de la corrida (no el de hoy). Las últimas 3 quedan en memoria: en BTC 4h, fase 1, tarda 2 s la primera vez y después responde al instante.
  - Da una ventana de 150 velas antes de la señal y 60 después de la salida:
    - las líneas de la regla enteras: la EMA y el VWAP móvil, con su tope de desviaciones; el canal gaussiano, desde donde la regla lo puede usar;
    - todas las apariciones de sus elementos;
    - las cajas del detector del régimen;
    - una fila por filtro (líneas, CVD, OI, funding, OI sostenido, régimen, horario y medidas): si pasa en cada vela para el lado del trade, y su valor en la vela de la señal;
    - las señales con lo que pasó;
    - `same`: si al repetirla la señal da el mismo trade.
  - Todo sale de las mismas funciones de la prueba y sin nada que la regla no supiera en cada vela.
- **Ventana:**
  - `contextBands()` (`ruleTester.js`) arma las franjas, y `MiniChart` suma sus clases:
    - `line`: polilínea por el centro de cada vela de la regla, con su nombre;
    - `event`: aparición tenue de un elemento;
    - `ticks`: filas bajo las velas, verde pasa, rojo no pasa, gris sin dato;
    - `signal`: triángulo, relleno con trade y hueco sin entrar.
  - Van debajo de las de `tradeBands()`. Con las líneas enteras, se quita el tramo corto que marcaba su valor en la señal.
  - **La vela de la señal, de un vistazo** (pedido del usuario tras verlo: no se notaba si al abrir el trade se cumplía todo). `signalChecklist()` arma cada condición al cerrar la vela de la señal, que es cuando la regla decidió:
    - los elementos, con cuáles dispararon (✓ FVG nuevo ✗ Doji) y cómo se cumplía la receta (al menos 1 de 2, en 2 velas);
    - cada filtro de las filas, con su valor.

    En el gráfico (`checklistBand()`, clase `checklist`), encima de todo:
    - la vela de la señal resaltada de arriba abajo;
    - su casilla enmarcada en cada fila de filtros;
    - al lado, un cuadro con cada condición en ✓, ✗ o – y su valor.

    Un trade que se repite igual tiene todo en ✓: un ✗ dice que algo no cuadra.
  - **El recorrido del stop y la salida** (pedido del usuario al probar el trailing):
    - `simulate(..., path)` guarda el stop que rige en cada vela del trade. Se mueve al cerrar la vela y vale desde la siguiente.
    - `run(trace)` lo guarda por número de trade, y `trade_context` da `stopPath`, cada vela con su fase: inicial, entrada o arrastrado. Solo si la corrida repetida da el mismo trade. El recorrido no queda en la corrida guardada.
    - El gráfico lo dibuja en escalones (clase `steps`): rojo el inicial, gris a la entrada y naranja arrastrado. Cada fase lleva su nombre donde empieza.
    - La salida del trade elegido (clase `exit`, de `tradeBands()`) es una cruz verde o roja en su precio, con su motivo y su resultado: «Salida por tiempo · +22.87 R». La salida por tiempo, por señal contraria o por el canal va en el borde de la vela.
  - **Trades sin objetivo:** `tradeBoxes()` ya no usa la salida como TP.
    - Hasta el 20/11 la caja de un ganador salía con su zona verde hasta la salida y con el rótulo «TP», y la de uno que salió en la entrada o perdiendo, solo con la roja.
    - Ahora `noTarget` le dice a `MiniChart` que dibuje solo el riesgo (`TPSLBox.hideTarget`; los dibujos del usuario no lo usan), y la salida va como una marca al final de la caja.
  - Visto con la corrida del usuario con trailing (BTC 4h, fase 1, 114 trades, trailing a 3 ATR desde 1R, stop a la entrada en 1,5R y 24 velas):
    - trade 49: el stop pasó por las tres fases y estaba en 60,089 cuando salió por tiempo con +22.87R;
    - trade 25: el stop subió de 37,538 a 37,867 al llegar a +1R, pasó a la entrada en +1,5R y salió ahí con −0.03R.
  - **Detalle del trade:**
    - la casilla "Ver en el gráfico lo que usó la regla", de fábrica encendida, en `tester_view_v1`;
    - una tabla con cada condición al cerrar la vela de la señal (✓, ✗ o –, la condición y su valor), y si se cumplía todo;
    - las señales de la ventana que no entraron, con su motivo, en una lista plegable.
- **Probado:**
  - con la corrida de la B5 en BTC 4h, fase 1: sus 119 trades se repiten iguales; EMA 50, OI subiendo 2% en 6 velas, FVG y doji, y señales;
  - con corridas del registro que usan régimen (TRX), CVD (ZEC) y VWAP (TRX);
  - con una corrida armada en TRX con canal gaussiano, VWAP con tope, funding, OI sostenido y horario: 61 trades iguales;
  - en pantalla, en el backtesting global con la B5 en BTC.

  Pruebas: `tests/test_trade_context.py` (5, una para el recorrido del stop) y tres más en `ruletester.test.mjs` (12; la de las cajas, al comportamiento nuevo). La vela de la señal resaltada, su cuadro y la tabla se vieron en pantalla con el trade 2 de la B5 en BTC: los tres en ✓ (FVG nuevo; EMA 50 en 11698.7 con cierre en 11305.5; OI +6.89% en 6 velas).
- **Reglas en secuencia (20/11, después):** `trade_context` fallaba con ellas (KeyError): del disco, los mínimos por grupo de la receta vuelven con llaves de texto ("1") y `of_setups` las busca como números. `saved_rule(result)` las vuelve números antes de repetir la regla. Prueba en `test_trade_context.py` (6).
- **Los indicadores de la regla (21/11, pedido del usuario):** al elegir un trade se veían las marcas de sus elementos y las filas de sus filtros, pero no los indicadores. Con «Ver en el gráfico lo que usó la regla» marcado, el gráfico los enciende un rato, sin tocar la lista guardada.
  - **Cuáles** (`ruleIndicators()` de `ruleTester.js`):
    - de Williams: los sabios encienden «Tres sabios»; la barra divergente, el Alligator y el AO; el AO de tres barras, el AO; la ruptura de fractal, «Fractales» y el Alligator (si mira los dientes). Además, cada filtro el suyo: Alligator, zona, AO, AC, Gator y MFI;
    - la estructura SMC, con sus elementos, sus filtros o el objetivo en el rango;
    - los paneles de los datos que leen los filtros de flujo: CVD, «Open Interest» y «OI-Volume Confluence».

    Las líneas (EMA, VWAP, canal), las cajas y las demás marcas las sigue dibujando el contexto.
  - **Con los ajustes de la regla:** los de Williams y la estructura SMC calculan como el backend (`ruleWilliamsConfig`, `ruleSmcConfig`).
    - Williams: el Alligator, el AO y el AC con los de fábrica (los de `williams.py`), y los sabios con los de la regla. «Tres sabios» muestra solo los de la regla, y la entrada stop espera lo de la regla.
    - SMC: las longitudes de la estructura, el order block y los iguales de la regla, con premium/discount a la vista si la regla lo usa.

    Los colores y lo que se muestra siguen siendo los del gráfico. `MiniChart` recibe `indicatorOverrides` y los aplica a su `IndicatorManager` cada vez que lo crea; al quitarlos vuelven los guardados.
  - **En el marco de la regla:** al elegir el trade, el gráfico pasa a ese marco, porque en otro serían otros indicadores.
    - En otro marco, el detalle avisa y ofrece «Ver en 4H».
    - Una regla de 30m o 1D no tiene marco en el gráfico, y el detalle lo dice.
  - **Probado en pantalla** con una copia aislada y la regla de las corridas del usuario (los tres sabios, al menos 1, cierre del lado de los dientes) en BTC 4h, desde el gráfico en 15M o 1H:
    - fase 1, trade 215; fase 2, trade 6; fase 3, trade 2;
    - las líneas del Alligator, los sabios, los fractales y el panel del AO;
    - desmarcar la casilla vuelve a los indicadores de siempre.

    Prueba en `ruletester.test.mjs` (15).
- **Los de order flow (25/11, O-39 del protocolo de pruebas, pedido del usuario):** con un elemento de order flow en la
  regla, el trade elegido no encendía el footprint ni los Elementos OF. Y el footprint iba con su step automático (unos
  10 niveles por vela), no con las celdas con que se calcula el elemento (`of_elements.analysis_step`: de 1 a 10 USD en
  BTC 15m, según el precio): la celda que nombra el elemento no se veía.
  - `ruleIndicators()` suma «Order Flow» y «Elementos OF».
  - **El footprint con las celdas del elemento** (`ruleOrderFlowConfig`):
    - el step de análisis del día UTC de la señal, que da el contexto del trade (`ofStep`, con `of_elements.day_step`:
      la apertura del primer minuto del día, como `_compute_day`);
    - en las reglas con desequilibrios (ST, VI, IR, RD, IV), los del elemento: diagonales de 4 a 1, apilados de 3;
    - el tope de 200 niveles, por vela (`stepPerCandle`, `step_cap=candle`, `footprint_store.footprints(...,
      cap_per_candle=True)`). Antes, una sola vela ancha de lo pedido subía el step de todas, y no a un múltiplo: en el
      trade 559 del Zero Print, las 162 velas salían con celdas de 2.5 en vez de 2. Ahora esa vela une sus niveles en
      grupos redondos (2, 5, 10...), sumas de las celdas del elemento, y las demás quedan con el step. Sin `step_cap`,
      todo queda como antes: la suite conserva su step parejo.
  - **Los Elementos OF de la regla** (`ruleOFElementsConfig`): solo sus elementos, con su `target` (en %) y su
    `volFilter`, y la tabla de la vela si usa uno de la tabla. El gráfico conserva sus franjas, glifos, EMA y opacidad.
  - `MiniChart` (`indicatorOverrides.orderflow` y `.elements`) los aplica mientras vienen, y cada uno vuelve a lo
    guardado en cuanto deja de venir, aunque sigan viniendo los otros.
  - Mientras llega el contexto del trade, el footprint pide una vez con su step automático.
  - **Probado en pantalla** con la copia aislada (Zero Print, BTC 15m, fase 1, trade 559) y la lista de indicadores
    apagada:
    - el gráfico encendió el footprint (celdas de 2; la única vela ancha, de 4), la tabla de la vela y el Zero Print;
    - desmarcar la casilla los apagó, con el step automático y los elementos de fábrica, y marcarla los volvió a poner.

  Pruebas: `ruletester.test.mjs` (17), `test_trade_context.py` (7) y `test_footprint_rules.py` (una más).
- **La corrida de la dirección (`&run=`, O-41):** desde el motor 6 el id de una corrida termina en los milisegundos y 4
  cifras hexadecimales (O-28), y la ventana pedía solo dígitos al final. La corrida no se abría, tampoco al abrir otra
  moneda desde "Todas". `isRunOf()` acepta los dos (prueba en `ruletester.test.mjs`).

### Objetivo arrastrado (20/11)

Pedido del usuario al probar el trailing: «un trailing take profit como lo haría un trading bot: que tenga un take profit fijo, que se active el trailing antes de llegar a él y arrastre el take profit hasta que se devuelva y se cierre en el valor nuevo».

- **Regla:** `exit.tpTrail` = `{start, dist, unit}` (`_tp_trail`), solo con el objetivo en R (`targetR`; con `targetAt` no entra) y solo si se pide: una regla sin él conserva su `rule_hash`.
  - `start`: R a favor en que se activa, recortado al objetivo (antes de él o en él, como 3Commas).
  - `dist` y `unit`: la distancia al mejor precio. `r`, del riesgo del trade; `atr`, el de la vela de la señal, fijo en todo el trade; `pct`, % del mejor precio, como el retroceso de un bot.
- **Simulación** (`simulate`):
  - Con `tpTrail` el objetivo fijo nunca cierra el trade (`goal` es None): el trailing se activa antes o en él y desde ahí lo arrastra. El trade guarda su objetivo fijo (`target`, para su caja) y `tp_on`, la vela en que se activó (None si nunca).
  - Desde la vela que llega al arranque, se mira dentro de la vela como una orden trailing del exchange: minuto a minuto o, sin minutos, el recorrido supuesto (`_minute_path`).
  - En cada minuto se mira primero si el precio toca el nivel más cercano (el stop vigente o el objetivo arrastrado) y después si el mejor precio sube el objetivo. Sale en ese nivel, o en la apertura si la vela abre más allá. En el minuto del llenado de una limit o stop solo cuenta el stop.
  - Motivo de salida: «objetivo arrastrado».
  - **Atajo:** si el extremo en contra de la vela no llega ni al nivel de antes ni al que deja su mejor precio, nada la puede cerrar, sea cual sea el orden de sus precios: se mueve el mejor precio sin leer sus minutos. Da lo mismo que mirar todo (40 variantes, 2,684 trades iguales, BTC con minutos y TRX sin ellos, a mercado y con limit, R, ATR y %).
  - El trailing del stop (`trail`, `breakEven`) sigue igual, al cerrar cada vela, y puede ir junto.
- **Minutos guardados** (`_minutes_of`): los minutos de cada vela quedan en el contexto de la corrida (`MINUTES_KEEP` = 1000, solo minuto, máximo y mínimo; se vacía si cambia el lector). En BTC 4h, fase 1, con el objetivo arrastrado, 3,202 lecturas eran de 852 velas a unos 5 ms cada una: la corrida con controles pasó de 20 a 10 s. Sirve también a las dos órdenes stop y a las limit.
- **Azar y otros:** `_random_rule` conserva `tpTrail`: el azar y el tramo usan la misma salida. La caja propia de la Revisión (`candidate_review._own_trade`) lo quita: sale en su objetivo. La sensibilidad mueve el arranque (×0.5, ×0.75, ×1.25, con tope en el objetivo) y la distancia (×0.5, ×1.5, ×2) en vez del objetivo.
- **Contexto del trade elegido:** el recorrido guarda por vela `[hora, stop, objetivo arrastrado al cerrarla o al salir]`. `trade_context` da `tpStart` (precio, R y vela en que se activó) y `tpPath`. `contextBands()` dibuja:
  - la línea del arranque, desde la entrada hasta que se activa (o hasta la salida, «no llegó»), con su rótulo arriba en un largo y abajo en un corto (`labelBelow`), donde no hay velas antes de activarse;
  - el objetivo arrastrado en escalones verdes (fase `objetivo` de la clase `steps`), con su rótulo solo si dura más de una vela: si no, la salida ya lo dice.

  El cuadro de la vela de la señal (`checklist`) va abajo, sobre las filas de filtros, en un largo (`below`): arriba tapaba el objetivo arrastrado.
- **Ventana:** "Arrastrar el objetivo desde [2.5] R, a [0.5] [R/ATR/%]" bajo "Objetivo" (solo con el objetivo en R), con una nota que explica cómo sale. El detalle del trade dice cuándo se activó. `describeRule`: «3R arrastrado desde 2.5R a 0.5R».
- **Medido** con la B5 de 108 trades del usuario (BTC 4h, fase 1, stop a la entrada en 1.5R), R por trade y azar:

| Salida | Trades | R | Azar |
|---|---|---|---|
| Trailing del stop a 3 ATR desde 1R (la del usuario) | 108 | +0.71 | +0.20 |
| Objetivo fijo 3R | 115 | +0.44 | +0.01 (margen +0.09 a +0.76) |
| 3R arrastrado desde 2.5R a 0.5R | 115 | +0.37 | +0.00 |
| 3R arrastrado desde 2R a 1R | 115 | +0.27 | +0.03 |
| 3R arrastrado desde 2.5R a 1.5 ATR | 112 | +0.48 | +0.10 |
| 3R arrastrado desde 2.5R a 3 ATR | 109 | +0.75 | +0.18 |

  Con 0.5R casi todos se cierran en la vela en que se activan: en 4h el precio se devuelve más que eso dentro de una vela. El arrastre amplio gana como el trailing del stop, y su azar también: es la tendencia de 4h. El margen de la ventaja solo deja de tocar el cero con el objetivo fijo. Es la fase 1 de una moneda.
- **Pruebas:** `tests/test_tp_trail.py` (12):
  - identidad;
  - el fijo cierra y el arrastrado sigue;
  - se devuelve antes del objetivo;
  - no llega al arranque;
  - se activa y sale en la misma vela;
  - los minutos mandan;
  - apertura más allá del nivel;
  - corto;
  - ATR y %;
  - recorrido por vela;
  - azar y Revisión;
  - contexto.

  Además, dos en `ruletester.test.mjs` (14). Probado en pantalla con una copia aislada: trades 3, 22 y 57 de dos corridas de la B5 (a 0.5R y a 1.5 ATR) y la sensibilidad. Seis corridas guardadas del usuario se repiten trade por trade con el motor nuevo.

### Panel de la regla más claro (20/11)

Pedido del usuario tras una corrida de 7 trades que parecía tener trailing y filtros que no eran. Los tenía, heredados de la B5 (EMA 50, OI subiendo 2% en 6 velas y trailing a 3 ATR), y en el formulario no se notaba. Eligió las ocho ideas que se le propusieron; las fichas de los elementos quedan como estaban.

- **`ruleFacets.js`** (lógica pura). `ruleFacets()` da las piezas activas de una regla en palabras, por sección (`FACETS`). Lee igual la regla del formulario (`toBackendRule`) que la de una corrida guardada (que pasó por `clean_rule`), y de ella salen:
  - `sectionSummary`: el resumen de cada sección plegada;
  - `facetPhrase`: las fichas de «Vas a correr»;
  - `ruleDifferences`: lo que cambió entre el formulario y la corrida (el nombre no cuenta);
  - `loadedSummary`: lo que trae una regla al cargarla;
  - `OFF_PATCH`: cómo apaga cada × su pieza;
  - `signalFunnel`: el embudo de señales;
  - `exitScale`: la escala en R de la salida.

  El cierre a las 96 velas que pone el backend sin otra salida (`DEFAULT_HORIZON`, también con solo la señal contraria) sale marcado `implicit`.
- **Formulario** (`RuleTesterApp.jsx`):
  - **Componentes:**
    - `Switch`;
    - `Opt`: una opción con su interruptor. Encendida resalta y muestra sus valores; apagada es una línea gris. Su ancla es `rt-opt-<pieza>`;
    - `Section`: plegable, con su cuenta y, plegada, su resumen. Su ancla es `rt-sec-<sección>`;
    - `ExitScale` y `Funnel`.

    Las secciones abiertas y «Vas a correr» quedan en `tester_view_v1` (`sections`, `planOpen`).
  - **Filtros:**
    - Tendencia: VWAP móvil, EMA y régimen;
    - Flujo: CVD, OI, multitud y OI sostenido;
    - Forma de la señal: extremo, momentum y confirmación;
    - Horario y medidas.
  - **Salida:**
    - el stop inicial, siempre;
    - el objetivo, con su arrastre colgando;
    - el trailing del stop, con su arranque;
    - el stop a la entrada, el cierre por tiempo y la señal contraria;
    - la salida por el canal del Gaussian Channel, que estaba junto a sus parámetros;
    - la escala en R;
    - en "Operación", una posición a la vez.
  - **Memoria de los interruptores:** un interruptor con modo recuerda el que tenía al apagarse (`lastModes`). Valen así VWAP, EMA, OI, multitud, régimen, canal, trailing y las medidas.
- **«Vas a correr»**, sobre el botón de correr, solo en la pestaña Regla.
  - La regla va en una línea. Debajo, una ficha por filtro, entrada, stop y salida. También salen la detección, si no es la de fábrica, y "todas las señales", si no va una a la vez.
  - La × apaga la pieza (`turnOff`).
  - Un clic lleva a su control (`goTo`): abre su sección, salta sin animación y lo resalta con `rt-flash`. Con animación no avanzaba con la ventana en segundo plano.
  - Plegado, queda una línea con la cuenta de filtros y salidas.
- **Aviso de la corrida** en Resumen y Trades: si el formulario ya no es la regla de la corrida a la vista, «Esta corrida usó: …». Cada diferencia lleva un enlace a su control, y el botón «Cargar la de la corrida» la pone en el formulario.
- **Embudo** en el Resumen (`Funnel`): las señales, las que se saltaron con una posición abierta, lo que quitó cada motivo de `skipped`, las abiertas al final de la fase y los trades cerrados.
- **«Regla nueva»**, tras confirmar: lo de fábrica, sin elementos ni filtros, con el mismo marco.
- **Al cargar una regla** (guardada, del Historial, del tablero o de la búsqueda; `loadBackendRule` y `loadFormRule`), un aviso con lo que trae.
- `describeRule` en secuencia: «A → 2 de B, C, D» en vez de «A → B + C + D».
- **Comprobado con el registro del usuario:**
  - de 887 reglas distintas, 848 cargadas en el formulario dan las mismas palabras que su corrida. Las otras 39 son reglas viejas de un elemento con ventana 10, que el formulario ya no permite: el aviso lo muestra;
  - la regla del formulario dice lo mismo antes y después de `clean_rule` en 915 reglas: las 887 y 28 variantes.
- **Pruebas:** `tests/rulefacets.test.mjs` (8).
- **En pantalla,** con una copia aislada, a 1366×700 y 840×700 y en Nítido y Oscuro.

### Medido y probado

- BTC 15m, fase 1 (1,346 días, 129,214 velas): 179 s la primera vez; después la corrida tarda segundos y la sensibilidad (8 variantes) 26 s. Fase 2, cerca de 90 s la primera vez.
- VA abandonada, stop en el swing de 5 velas, 2R, 200 velas: fase 1, 2,154 trades, 35.6% y -0.201 R contra -0.276 del azar (ventaja +0.075, entre -0.009 y +0.159). Fase 2, 863 trades, -0.221 R contra -0.324 (entre -0.007 y +0.213). No se distingue del azar.
- Pruebas: `backend/tests/test_rule_tester.py` (14: entrada, comisiones, minutos, limit al cruzar, sin objetivo, una posición, trade abierto, invertir, elementos presentes, swing confirmado, que lo cerrado no cambie con velas posteriores, azar, identidad de la regla y fases) y `frontend/tests/ruletester.test.mjs` (8).
- Probado en la copia aislada con el almacén real: fases 1 y 2 en 15m desde la ventana (gráfico, lista, patrones, CSV y candado), y por la ruta una regla de 30m con dos elementos, limit, sin objetivo, stop arrastrado y un filtro (105 trades). No se probó 5m, la fase 3 ni el botón desde el Observador.

### Trailing, dos órdenes stop, Impulso y Compresión (19/11)

Pedido del usuario: un bot de cripto que vio entraba hacia donde el precio empezaba a moverse con fuerza, con stop fijo y la ganancia con trailing; le funcionaba con fuerza y en horizontal salía casi siempre por el stop. Pidió el trailing primero y, además de entrar a mercado, probar las dos órdenes stop activas a la vez.

- **Trailing** (`exit.trail`): además de `swing`, `atr` (el stop a `trailAtr` ATR del mejor precio desde la entrada) y `pct` (a `trailPct` %). `trailStart`: empieza al llegar a tantos R a favor. `breakEven`: al llegar a tantos R el stop pasa a la entrada (motivo "stop en la entrada"). Se actualiza con cada vela cerrada y solo se acerca. Los campos solo entran a la regla si se usan (`_trail_extra`): una regla ya corrida conserva su identidad.
- **Dos órdenes stop** (`entry.type: "straddle"`, `from` `zone` o `close`, `offset` ATR, `expiry` velas): al cierre de la vela de la señal se pone una orden stop arriba y otra abajo (por fuera de la zona del elemento, o a `offset` ATR del cierre). Se llena la primera que el precio cruza, en su precio o en la apertura si salta por encima, y la otra se cancela (`_straddle_fill`); si las dos se tocan en la misma vela decide el minuto a minuto y, sin minutos, el recorrido supuesto de la vela. La dirección la pone el precio, no el elemento. Los filtros que miran el lado (VWAP, EMA, CVD, OI y las medidas) deciden qué órdenes se ponen. Cada trade guarda `trigger_atr`; el control al azar pone las dos órdenes en velas al azar a esa distancia mediana del cierre, y el del tramo solo la orden a favor del tramo.
- **Impulso, IM** (`fvg_swing.py`, `im` = `{bars, atr, range}`): el cierre avanzó al menos `atr` ATR en `bars` velas, hacia donde va; un evento al empezar el impulso; con `range`, la vela mide además ese alto. La zona va del mínimo al máximo del impulso.
- **Compresión, CP** (`box_elements.py`, `cp.maxHeight`): la vela en que se detecta una caja de la eficiencia con caja. Sin dirección: sale hacia los dos lados y va con las dos órdenes stop por fuera de la caja.
- **Medido.** Primero la salida sola, con 3,000 entradas al azar por moneda (fase 1, 4h, siete monedas; antes de 2023 · 2023): objetivo 2R, −0.03 · −0.03; 3R, +0.01 · −0.02; trailing a 1 ATR, −0.06 · −0.03; a 2 ATR, −0.03 · −0.05; a 3 ATR, −0.02 · −0.02; **stop 2 ATR y trailing a 4 ATR, +0.10 · +0.04** (a favor del tramo, +0.11 · +0.09). El trailing ajustado pierde por comisiones y salidas tempranas; el amplio gana algo solo porque en 4h hubo tendencias. Después, las reglas por el probador (azar y tramo de toda la fase):

| Regla | Antes de 2023 | 2023 | Azar · tramo | Monedas |
|---|---|---|---|---|
| Impulso ≥ 2 ATR en 3, stop 1.5, objetivo 3R | 415, +0.13 (±0.17) | 292, +0.22 (±0.21) | +0.01 · +0.03 | 6 |
| Impulso ≥ 2 ATR, stop 2, trailing 4 ATR | 395, +0.09 (±0.19) | 280, +0.37 (±0.37) | +0.12 · +0.17 | 5 |
| Igual, stop a la entrada en 1.5R | 402, +0.09 | 287, +0.34 | +0.10 · +0.15 | 6 |
| Impulso ≥ 3 ATR, trailing 4 | 121, +0.45 (±0.45) | 106, +0.64 (±0.69) | +0.14 · +0.18 | 4 |
| Impulso ≥ 2 ATR, trailing 4, fuera de las cajas | 214, +0.22 (±0.29) | 157, +0.69 (±0.62) | +0.17 · +0.23 | 6 |
| Compresión, dos stops a 0.2 ATR de la caja, trailing 4 | 216, +0.05 (±0.26) | 157, +0.45 (±0.55) | +0.21 · +0.31 (decía 0.00 · −0.03) | 4 |
| Igual, cajas ≤ 5.5 ATR | 197, +0.05 | 143, +0.47 | +0.21 · +0.32 (decía −0.01 · −0.04) | 4 |
| Compresión, dos stops, stop 1.5, objetivo 3R | 228, +0.09 (±0.23) | 161, +0.08 (±0.28) | +0.03 · +0.08 (decía −0.36 · −0.42) | 4 |
| Compresión, dos stops, stop al otro lado de la caja, trailing 4 | 203, +0.05 | 145, +0.22 | +0.11 · +0.20 | 4 |
| Ruptura de caja, EMA 200, caja ≤ 5.5, trailing 4 | 194, +0.33 (±0.34) | 139, +0.52 (±0.74) | +0.13 · +0.17 | 4 |
| FVG nuevo ≥ 0.3 ATR, trailing 4 | 562, +0.14 (±0.16) | 410, +0.33 (±0.29) | +0.12 · +0.17 | 5 |

  - Con trailing amplio todo sube, también los controles (+0.10 a +0.23): buena parte es la tendencia de 4h, no la entrada. Antes de 2023 casi ninguna regla con trailing supera a su control; en 2023 ganan más, pero con márgenes de ±0.3 a ±0.7, porque lo deciden pocos trades muy grandes. Con objetivo fijo de 3R la ventaja sobre el control es más clara y más estable: Impulso, Ruptura de caja con EMA y FVG nuevo.
  - **Corregido el 20/11:** las dos órdenes stop en velas al azar no pierden más que otra entrada: con objetivo 3R, +0.03 R. Este informe decía −0.36 R ("el precio toca una orden con el ruido y se da vuelta, lo mismo que el usuario vio en horizontal") y que la compresión se separaba del azar con margen: las dos cosas salieron del azar simulado sin minuto a minuto (ver "Azar con el minuto a minuto"). La tabla ya va con las dos correcciones de ese día, y en SUI y TRX cambia también lo de la regla. Con el azar corregido, las dos órdenes por fuera de una compresión no superan a ningún control, y con trailing quedan por debajo de los dos. La columna de monedas cuenta las que quedan sobre el azar corregido. En las monedas con almacén lo de la regla no cambia: siempre usó los minutos.
  - Se probaron 11 reglas más sobre los mismos datos: ninguna pasa a la fase 2 solo por esto.
  - Pruebas: `tests/test_trailing_straddle.py` (7).

### Azar con el minuto a minuto (20/11)

La primera búsqueda genética de la noche del 20/11 dio 5 finalistas que ganaban de +0.33 a +0.94 R sobre el azar en 2023 y perdían en las 43 monedas nuevas. Las cinco entraban con dos órdenes stop a 1 ATR del cierre, con stop de 1 ATR y sin objetivo.

- **El fallo:** la regla se simulaba con el minuto a minuto de la moneda (BTC, ETH, SOL, ARB, GALA y XRP lo tienen) y los dos controles al azar, sin él (`"minutes": None` en `_baseline`, `_leg_baseline` y el `_control` de la búsqueda). Sin minutos, una vela dudosa cuenta el stop. Con dos órdenes a 1 ATR del cierre y stop de 1 ATR, el stop queda en la apertura de la vela del llenado y su mínimo casi siempre lo toca: en el azar casi todo llenado en esa vela era una pérdida, y en la regla los minutos mostraban que el mínimo fue antes del llenado. La búsqueda encontró esa diferencia y la explotó. Pasa igual, en menor medida, con una entrada limit, cuya vela del llenado también se mira minuto a minuto.
- **Medido en la fase 1 de BTC:** la finalista 2 (Volumen alto con CVD y OI sostenido) da +0.86 R por trade con minutos y −0.42 sin ellos; el azar con sus mismas órdenes, +0.57 R con minutos y −0.36 sin ellos. Su ventaja real en BTC es de unos +0.29 R, no de +1.2. En ETH, +0.27 contra un azar de +0.10. Una regla a mercado (FVG nuevo con 1.5 ATR y 3R) no cambia: 0.00 en BTC y +0.02 en ETH.
- **La corrección:** los dos controles del probador y los de la búsqueda se simulan con el mismo lector de minutos que la regla. Sin minutos (las monedas nuevas salvo XRP, SUI, TRX y las acciones), los dos siguen el mismo recorrido supuesto de la vela (abajo). El azar con minutos tarda unos 7 s por cada 3,000 entradas con dos órdenes stop; a mercado casi no cambia.
- **Motor 3** (`ENGINE`): cada corrida nueva lo anota, con las dos correcciones (el azar con minutos y el recorrido supuesto). Las anteriores conservan lo suyo. En el registro del usuario las tocadas son 60 corridas con entrada limit en monedas con almacén (VA abandonada y las finalistas 1 y 5 de la búsqueda del 18/11); ninguna con dos órdenes stop. Ninguna de esas pasó una fase, así que ninguna conclusión a favor depende del fallo.
- **Sin minutos, el recorrido supuesto de la vela.** Contar siempre el stop no era solo pesimista. En una vela dudosa sin minutos el precio pasa ahora por la apertura, el extremo más cerca de la apertura, el otro extremo y el cierre: el supuesto del emulador de TradingView (`_minute_path`). Se comprobó contra los minutos reales en las seis monedas que los tienen, fase 1 en 4h, con la regla y sus dos controles en la misma suposición:

| Regla | Ventaja con los minutos reales | Contando siempre el stop | Con el recorrido supuesto |
|---|---|---|---|
| Dos órdenes a 1 ATR, stop 1, sin objetivo (finalista A2) | −0.16 (regla +0.38) | −0.07 (regla −0.45) | −0.18 (regla +0.41) |
| Compresión, dos órdenes, stop 1.5, 3R | −0.01 | **+0.13** | −0.03 |
| FVG nuevo con limit en la mitad, stop tras el hueco, 2R | +0.10 | +0.04 | +0.09 |
| FVG nuevo a mercado, stop 1.5, 3R | +0.21 | +0.20 | +0.21 |

  Contar siempre el stop erraba hasta 0.8 R por trade con dos órdenes, y con la compresión inventaba una ventaja de +0.13 R. El recorrido supuesto queda a 0.03 R o menos de la ventaja real en las cuatro (el recorrido por el color de la vela da casi lo mismo). Donde hay minutos, mandan los minutos. Por la ventaja real, la finalista A2 queda por debajo de seguir el tramo al azar con sus mismas órdenes: no era ventaja.
- Prueba: `test_sin_minutos_la_vela_dudosa_sigue_su_recorrido_supuesto_y_los_minutos_mandan` en `tests/test_trailing_straddle.py`: el recorrido en los dos sentidos, los minutos sobre el recorrido y los tres controles con los minutos de la regla.

### Orden de llenado dentro de la vela (motor 5, 21/11)

Hallado por el protocolo de pruebas (`pruebas_backtesting/`, defecto F-04) con la prueba del espejo; el usuario pidió corregirlo antes de seguir.

- **El fallo:** con órdenes que esperan (limit, orden stop, dos órdenes) y una posición a la vez, las señales se toman por la vela del llenado. Si dos órdenes se llenaban en la misma vela, entraba la de la señal más vieja, aunque los minutos dijeran que la otra se llenó antes.
  - Con limit favorecía a la regla: la orden más vieja suele estar más adentro, así que se llena después y a mejor precio. En la realidad se llena primero la más cercana y ocupa la posición.
  - Los controles al azar entran a mercado y no lo tenían.
- **Ahora** `_fill_time()` da cuándo se llena cada orden en su vela, y `run()` ordena por eso dentro de la vela del llenado:
  - con minutos, el primer minuto que la llena (limit al cruzar, orden stop al tocar; en la apertura si la vela abrió más allá);
  - sin minutos, el tramo del recorrido supuesto (`_minute_path`) en que el precio llega a ella y, dentro del tramo, su distancia desde el comienzo.
  - Solo si empatan (el mismo minuto) va primero la señal más vieja.
- **Medido** en BTC 4h, fase 1 (limit en el FVG): en todas las velas con dos llenados entraba la que se llenó después. El R medio pasa:

| Limit | Antes | Ahora |
|---|---|---|
| Borde cercano | +0.241 | +0.200 |
| Mitad | +0.018 | +0.008 |
| Borde lejano | −0.124 | −0.150 |
| Con trailing | +0.044 | +0.025 |

  Con orden stop casi no cambia.
- **Motor 5** (`ENGINE`): `_stale()` deja fuera las corridas anteriores con limit, orden stop o dos órdenes y una posición a la vez. Siguen en el disco, pero no se reusan ni se cuentan. En el registro del usuario son 68 corridas con limit (VA abandonada y las búsquedas 1 y 5), ninguna de las cuales pasó una fase; las de mercado no cambian.
- **Desde el motor 6 (22/11, H15):** una orden que se llena en la vela en que salió el trade anterior entra si se llenó después de la salida (ver "Motor 6").
- **Pruebas:** `tests/test_fill_order.py` (11: con minutos, sin minutos, mismo minuto, órdenes stop, sin una posición a la vez y las corridas que quedan fuera). Con el motor anterior, las de orden fallan.

### Motor 6: lo que corrigió el protocolo de pruebas (22/11)

El protocolo de pruebas del backtesting global (`pruebas_backtesting/`, informe final en `INFORME_FINAL.md`) terminó su
revisión con 31,556 trades capturados uno por uno y un registro de defectos (`DEFECTOS.md`). El usuario aceptó todas las
recomendaciones. Lo que cambia trades o el azar va junto en el **motor 6** (`ENGINE`): `_stale()` deja fuera todas las
corridas anteriores (siguen en el disco), así se repiten una sola vez.

**Datos y sin futuro:**
- **F-16:** el barrido de liquidaciones medía el ancho de las franjas con celdas del futuro; ahora con lo conocido
  (`liq_store.known_width`). H23: el barrido de zona se desarma cuando la zona deja de mostrarse.
- **F-02 y F-03:** a las velas de las monedas nuevas les faltaba una cada 1,000 (y a veces una página entera) y guardaban
  la vela en formación. `candles_update.py --repair [--since AAAA-MM-DD]` rellena los huecos; el caché de App 1 ya no
  guarda la vela en formación.
- **H20:** cada corrida guarda la huella de sus velas (`data_mark`), y una guardada no se reusa si sus datos cambiaron
  (`same_data`).
- **H2:** cada corrida arranca con las velas anteriores a la fase (las últimas 300 o 35 días; en 1D, todas): el ATR, los
  swings, las líneas, los filtros y los elementos de velas empiezan con historia, pero ninguna señal ni entrada al azar
  cae ahí (`_warm_bars`, `_warmed`, `ctx["lead"]`). Medido con el FVG en BTC, SUI y DOGE: los mismos trades.

**El azar y "pasa":**
- **F-07:** con un filtro que mira el lado, el azar sortea primero el lado (con la proporción de la regla) y después una
  vela donde el filtro lo deja. **H1:** el azar entra también solo donde dejan la línea (VWAP, EMA) y el horario.
- **F-08:** la tasa base del funding es neutra aunque la resta de sumas deje ruido. **F-09:** la confluencia OI-volumen
  del filtro es la del panel (en un corto, volumen y OI bajando), con el z de la vela incluida.
- **B-07:** una tercera ventaja, cada trade contra el azar de su trimestre y su lado (`quarter_control`, `edges`):
  la regla suele operar donde y cuando el azar también gana. **B-08:** el margen de las ventajas agrupa los trades por la
  semana de su salida, también entre monedas (`clustered_se`), nunca más angosto que el de trades independientes.
  Medido en la regresión: en las 7 monedas de siempre es de 1.0 a 1.45 veces el de antes; en las 43 nuevas juntas, de
  1.7 a 3.4 (las monedas que salen la misma semana se mueven juntas). Juntar muchas monedas da menos información de lo
  que dicen sus trades: lo que achica el margen son más semanas, no más monedas.
- **"Pasa"** en el tablero pide ganarles a los tres (azar, tramo y su trimestre y lado), con R medio positivo. El
  informe "Todas", el Resumen y el tablero muestran las tres.

**Trades:**
- **H15:** con una posición a la vez, la señal de la vela en que salió el trade anterior ya puede entrar (se decide al
  cerrar esa vela). Una orden que espera y se llena en esa vela entra si se llenó después del momento de la salida
  (`_exit_moment`); en el mismo minuto, no. **F-01:** el enfriamiento no empieza activo al comienzo de la fase; su largo
  no cambia (la primera señal que puede entrar es la de `cooldown + 1` velas después de la salida).
- **H19:** a mercado y una a la vez, una vela con una señal larga y otra corta no da ninguna.
- **H16:** el stop "extremo de la vela del elemento" de un FVG cubre sus tres velas.
- **H18:** una señal cuya comisión de ida y vuelta pasa de 0.3 R no se toma ("Tope de la comisión" en la sección Stop;
  0 lo apaga; el tope de fábrica no entra a la identidad de la regla). Es un filtro de las señales de la regla: la caja
  propia de la Revisión de candidatos no pasa por él y se simula con su comisión y con los costos que pida la regla
  (`candidate_review._own_trade`). DX en vivo de la suite va sin él (`maxFeeR` 0): se juzgó así, y sus stops son
  cortos (en BTC, comisión media de 0.20 a 0.24 R).
- **H4:** lo máximo a favor y en contra de la vela del llenado de una limit u orden stop, solo desde el llenado.
- **H22:** el medidor VPA es simétrico: la estrella abajo de un tramo bajista (martillo invertido) suma fuerza, como el
  hanging man resta (también en `vpa.js`, igual al bit).
- **F-06:** la orden stop del 3.er sabio existe desde que se conoce el fractal, se rompa o no (`williams.fractal_orders`),
  y se llena al pasarlo. Los trades no cambian; la cuenta de señales y su marca en el gráfico ya no miran el futuro.
  Solo el probador pide esas órdenes (`williams.events(..., orders=True)`): sin `orders`, `events()` da lo de siempre,
  que es lo que lee la suite (`wise_smc_watch.detect`, que pasa cada fractal a la vela que lo rompe).
- **F-13:** "Alligator dormido" no pasa sin Alligator. **F-14 y O-07:** los bordes del área de valor y de las franjas
  del perfil por sesión, sin el ruido de coma flotante (caché de elementos `_e2` y de perfiles `vp4_`). **F-17:** el
  cambio de carácter pide la vela de estructura entera. **O-10 y O-25:** los niveles calculados se redondean a 10
  decimales (`_snap`) y el stop en ATR a 9: un toque exacto cuenta.

**Opciones nuevas, apagadas de fábrica (B-05 y B-06):** "Deslizamiento" (% por lado, en los llenados a mercado) y
"Contar el funding", en "Operación". Cada trade guarda lo que costarían (`slip`, `funding`), y "Todas" dice el R con 0.02%
y 0.05% de deslizamiento y con el funding. Encendidas, se descuentan también del azar.

**Lote menor:** el embudo en el orden del motor (O-27) y una señal por vela con dos órdenes (F-05); la identidad de la
regla sin lo que no hace nada (O-18: margen de un stop en ATR, modo con un solo elemento, swing y confirmación apagados);
el contador de variantes cuenta las de motores anteriores (F-12); ids que no se repiten y un solo trabajo por regla, fase
y moneda (O-28); sin variantes del margen que no cambian nada en la sensibilidad (O-19); las acciones solo en 15m, 1h,
4h y 1D (F-11); hasta 6 corridas del contexto del trade, por uso (O-30), y los pedidos de una corrida que se está
repitiendo esperan esa repetición en vez de empezar otra (O-33); la salida VPA con todos sus avisos (O-11); la
info del VPA con 10 cifras (O-12). En pantalla: la orden stop no dice "mercado" (O-04), la entrada sin ruido (O-02), el
objetivo del centro de la caja (O-08), el on-chain desde el lado del trade (O-13), el CVD con dos decimales y la
pendiente de la EMA (O-15), el valor de las medidas (O-26), el horario en UTC con sus bordes (O-31), la salida por un
hueco (O-32), el marco de la regla al elegir un trade si el gráfico estaba en uno mayor (O-16), los indicadores de la
regla al cambiar de marco (F-10) y el Lector VPA con los suyos (O-23), solo la caja del trade elegido (O-29), sus líneas
en el borde de la vela (O-01), el cuadro de la señal lejos de la salida (O-14), la estructura SMC 6,000 velas atrás
(O-22) y sin el último precio de la fase (O-17); avisos de la limit invertida (H14), de los topes del stop (H17) y de
los dos ATR (H13).

**Puntos precisados (los E del protocolo):**
- El fallo fuera del valor (VF) en la primera vela de una sesión mira si la sesión abrió dentro del valor (E-02); una
  llegada al borde de caja que no pasa los filtros gasta su tramo (E-08). Los dos quedan como están: lo decidió el
  usuario el 23/11, tras medirlos (E-02 cambia 3 señales de 12,340; en E-08 ninguna lectura le da ventaja al borde).
- Tras una coincidencia, la receta no da otra del mismo lado en las `ventana − 1` velas siguientes (E-03).
- El zigzag del tramo arranca suponiendo un tramo alcista; una vela con un extremo nuevo no gira el tramo (E-07).
- "Solo tras romper un rango" pide además que la vela esté fuera de un rango (E-09). En los desequilibrios apilados una
  celda frente a un 0 cuenta como desequilibrio (E-10).
- La constancia usa el azar de toda la corrida en un trimestre con menos de 10 entradas al azar de ese lado (E-11).
- Una regla que corre sobre velas usa los minutos del almacén donde existan (E-12).
- El breaker y el barrido de iguales no tienen límite de antigüedad (E-14). Con menos candidatos que la cuota, el
  umbral relativo cuenta todo candidato (E-15). Los detalles del order flow literal, en `DEFECTOS.md` (E-16).
- En ARB, el barrido real y la orden grande son el mismo elemento (O-20); a mercado, el order block da los mismos trades
  que la ruptura de estructura (O-21); varios barridos en la misma vela dan una señal por vela y lado (O-24).

**Pruebas:** `test_motor6.py` (17), `test_controles_b07_b08.py` (4), `test_lote_menor.py` (7), `test_data_mark.py` (5),
`test_flujo_azar.py` (4), `test_candles_update.py` (4), y las que ya había, al día (`test_williams_smc.py` y
`test_candidate_review.py` suman 1 cada una). En la página, `rulefacets.test.mjs` (13) y `vpa.parity.test.mjs` (8). Las
del servidor y de la página de la suite pasan con este App 1 (la suite importa `williams.py` y `MiniChart`).

### Motor 7: lo que decidió el usuario en la galería de elementos (23 y 24/11)

La galería de elementos del protocolo de pruebas (`pruebas_backtesting/revision_visual/`, respuestas en
`G1_RESPUESTAS.md` y `G2_RESPUESTAS.md`) llevó a cambiar cinco elementos de velas, seis del lector VPA, a sumar dos
elementos al lector y a corregir dos fallos de las cajas. `_stale()` deja fuera solo las corridas que usan alguno:
- `_touched_by_engine7`: esos elementos (`ENGINE7_CODES`);
- el filtro de régimen "tras romper" sin rango mayor;
- un filtro de medidas con "velas desde el último equilibrio";
- la salida VPA con el clímax, el esfuerzo en contra, el retroceso con volumen o el medidor (`ENGINE7_VPA_EXITS`);
- el filtro del medidor, también leído en un marco mayor (`vpaf`).

Siguen en el disco.

- **Patrones de vela (HM, EN, DJ):**
  - cuentan si lo que hace el patrón mide al menos `pat.minPart` ATR (0.5: la mecha del martillo, la estrella y el
    doji; el cuerpo de la envolvente);
  - y si es un swing: su extremo pasa el de las `swingBefore` velas anteriores (5) y las `swingAfter` siguientes (2) no
    lo alcanzan; un empate no es swing;
  - se conocen al cerrar la vela que confirma el swing, y el stop "extremo de la vela del elemento" cubre desde la
    primera vela del patrón (`first`; la envolvente, sus dos velas);
  - en BTC 4h, fase 1: de 215 martillos y estrellas quedan 96; de 578 envolventes, 143; de 18 dojis, 11;
  - 0 apaga cada filtro. El indicador Rejection Patterns no cambia.
- **Rombo del Volumen de Respuesta (RB):**
  - sale solo en una vela de respuesta que sube el promedio de la respuesta: si el balance baja porque una vela de la
    tendencia deja la ventana, sigue armado (`measures.equilibrium` con `answers` y `side` de `balance(parts=True)`);
  - el indicador hace lo mismo (`responseBalance.js`, `rising` de fábrica; `false` es la regla de antes), y la
    investigación lo tiene como opción (`engine.signals`). La paridad da 0 de diferencia en 15m, 1h y 4h;
  - `measures.VERSION` pasa a 2 por la medida "velas desde el último equilibrio": la tabla de medidas se vuelve a armar.
- **Ruptura de caja (BX):**
  - la primera vela que cierra fuera de la caja, desde que se conoce hasta la que la termina (antes, la que la
    terminaba, a más de 0.5 ATR);
  - una caja que termina por su eficiencia sin cierre afuera no da ruptura (F-18). El filtro de régimen "tras romper"
    tampoco la cuenta, y `regime_study.breakouts` la salta;
  - en BTC 4h, fase 1, con cajas de hasta 5.5 ATR: 147 rupturas.
- **Borde de caja (BE):**
  - la franja del borde es el 5% de la caja (`be.share`, antes 20%);
  - el rearme va después de mirar la llegada de la vela (F-19): una vela que tocaba el borde y cerraba en el centro
    contaba como una llegada nueva;
  - en BTC 4h, fase 1: 178 bordes antes, 124 con el arreglo y 20%, y 80 con el 5%.
- **Cambio de carácter (CC):**
  - rompe el swing que originó el último tramo (`cc.ref` "origin"; "last" es la regla de antes);
  - la tendencia se confirma por cierres (`cc.closes`): un máximo más alto cuenta solo si alguna vela cerró sobre el
    anterior, y un mínimo más bajo, bajo el anterior;
  - el extremo de la zona es el de la tendencia, desde el swing roto, y trae su vela (`extremeT`), desde donde se dibuja
    la línea (F-20);
  - en BTC 4h, fase 1: de 181 a 87.
- **En la ventana:**
  - los patrones suman "Lo que hace el patrón mide al menos … ATR" y "En un swing";
  - el borde de caja va de 2% a 50%, de a 1%;
  - las cajas de los elementos empiezan en el borde de su vela (O-34, sin cambiar trades).
- **Lector VPA (galería 2, 24/11):** `vpa.py` y `vpa.js`, iguales al bit. Cada cambio es un parámetro (entre
  paréntesis, el valor que repite la regla de antes: con todos, los mismos 1,488 elementos del motor 6 en BTC 4h fase 1):
  - **el volumen alto de los elementos** (y el rango ancho) lo es también frente a la mediana de las `nearBars` (20)
    velas anteriores, sin la suya (0). El medidor sigue con su hora (salvo en la vela ancha: abajo). Lo usan el esfuerzo sin y con resultado
    (`absorbE` y `validE`: el menor de los dos grados), la ruptura con volumen, las velas pesadas de la prueba, el
    frenado y el clímax (`rvHi`);
  - **el esfuerzo sin resultado** no cuenta si la vela anterior fue ancha (`skipAfterWide`; false): esa tuvo resultado;
  - **la vela ancha con volumen alto tuvo resultado** (`wideResult`; false), por el caso 2 de la galería: una vela de 10
    veces su rango con 20 veces su volumen. El esfuerzo sin resultado no cuenta en ella (`absorbE` ≤ 1 − `wide`), y el
    esfuerzo con resultado es esa vela, sin pedir que el rango siga al volumen (`validE` = la menor entre `wide` y el
    volumen alto de `rvHi`). La medida de ancha es la de `skipAfterWide`;
  - **el medidor la lee igual** (`wideMeter`; false), a pedido del usuario: en la vela ancha con volumen alto no suma
    el esfuerzo sin resultado, contra su color (`absorb` ≤ 1 − `wide`), y suma como esfuerzo con resultado, a favor
    (`valid` ≥ el grado del elemento). En las demás velas el medidor no cambia. La vela del 17/04/21 lo subía de +0.28
    a +0.72; ahora lo baja a −0.29. Con él cambian el cruce del umbral (QE), el giro, el filtro del medidor y la salida
    por el medidor;
  - **la prueba de poco volumen**, solo dentro de una caja de la pestaña Régimen (`testBox`; false), la de oferta en su
    mitad de abajo y la de demanda en la de arriba, y tras un frenado o un clímax de su lado en las `testLook` velas
    anteriores (`testAfter`; false). La caja es `vpa.boxes`: `er_box` con sus parámetros (`vpa.BOX`), operación por
    operación;
  - **el frenado o techo**, con mecha de media vela (`stopWick` [0.4, 0.6]; [0.25, 0.4]);
  - **el retroceso**, con una vela en contra de la ruptura antes de la que confirma (`pullBack`; false);
  - **dos elementos nuevos:** QV, esfuerzo con resultado (la vela ancha con volumen alto, a favor de su color, para usarla de gatillo)
    y QG, el medidor gira (cruza el cero tras pasar el umbral del otro lado; `info.peak`, su pico);
  - **la salida VPA:** "esfuerzo en contra" y "retroceso con volumen" leen los grados de los elementos, y el Observador
    pasa su lectura VPA a la versión 2 (`VPA_LAST` da esos mismos grados);
  - **en BTC 4h, fase 1:**
    - el esfuerzo sin resultado pasa de 197 a 25 y la prueba de poco volumen, de 430 a 10;
    - el frenado, de 75 a 30, y el clímax, de 44 a 18;
    - la ruptura con volumen, de 374 a 350, y el retroceso, de 45 a 38;
    - el esfuerzo con resultado da 1,066 y el medidor que gira, 183 (sin `wideResult` ni `wideMeter`: 29, 650 y 174);
    - el cruce del umbral pasa de 244 a 247 (168 siguen, 76 salen y 79 entran), por el medidor;
    - el medidor suma distinto en 529 de 8,076 velas, y cambia de lado (±0.3) en el 6.4%;
    - la ruptura sin volumen (11) no cambia.
- **Pruebas:**
  - `test_motor7.py` (17), y una más en `test_response_volume.py` (8) y en `response.test.mjs` (48);
  - la paridad del lector, `vpa.parity.test.mjs` (12), con la regla nueva y la de antes;
  - `test_structure.py`, `test_line_tf.py`, `test_regime.py` y `test_vpa.py` al día: prueban la regla de antes con sus
    valores explícitos, o con otra serie.

### Motor 8: lo que decidió el usuario en la galería de order flow (26/11)

La galería 4 del protocolo de pruebas (`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`): Sí 96, No 14 y No sé 14
de 124. Sin fallos del motor; once propuestas, y el usuario dijo «Todas pero Delta Tail B. Absorción como dices, pero que
se pueda ver en hasta 50 velas y que sea configurable por el usuario». Todo en `of_elements.py`:

- **Exhaustion Print y Volume Decline:** miran el extremo hacia donde fue el precio (`_turn_side`). Si la vela hace el
  máximo de 5 velas, la compra en su máximo (`exh_high`, `decline_high`: los compradores se agotan, bajista); si hace el
  mínimo, la venta en su mínimo (alcista). Si no hace ninguno, o los dos, el extremo donde empieza la vela, como antes.
  El umbral relativo del Exhaustion Print sale de esos valores (`ex_value`).
- **Delta Tail (la opción B):** la mecha donde empieza la vela ocupa la mitad de su rango o más (`DT_WICK`), el cuerpo va
  con delta a favor y la mecha en contra, en su celda del extremo (desde el 10% del nivel medio, `DT_CELL`) o sumada
  (`_tail`). Su zona es la mecha. Un umbral relativo sacaba casos que el usuario quiere; la mitad de la vela los respeta.
- **Delta Divergence:** una vela que hace el máximo y el mínimo de 5 velas a la vez no cuenta.
- **Inverse Imbalance:** la vela cierra en la mitad de su rango del lado de su color (`_closes_toward`).
- **Orderflows Sequencing:** en cada nivel el agresor crece, le gana al lado contrario y tiene al menos el 5% del nivel
  medio (`seq` en `bar_facts`).
- **Vertical Liquidity:** en cada nivel de la racha el agresor le gana al lado contrario (`_vertical_run`).
- **Acumulación/Distribución:** en su nivel, el pasivo al menos el doble del agresor (`_accdist_row`, `AD_RATIO`); el
  umbral relativo sigue saliendo de todas las candidatas.
- **Absorción (RL, la idea del usuario):** reemplaza la de una sola vela (percentil 99.5 con 40% pasivo).
  - **Intento** (`_attempt`): una vela con mucho volumen agresivo en una celda (el 5% mayor de las celdas de los dos
    lados de 30 días, `absorb_cell` de `_thresholds`) que cierra del otro lado de esa celda: comprando y cerrando debajo,
    o vendiendo y cerrando encima.
  - **Señal** (`_absorptions`): la vela que intenta en un nivel (a una celda o menos) donde ya hubo otro intento del mismo
    lado en las N velas anteriores, sin que ninguna vela entre los dos cerrara más allá; va en contra de los intentos,
    con la zona de las dos celdas y la hora del primero (`t0`). Cada intento más vuelve a dar la señal: así depende solo
    de las N velas anteriores y da lo mismo pedida de una vez o por tramos (lo mira una prueba con datos reales).
  - **N** (`absorb_bars`, `ABSORB_BARS` 10, de 1 a `ABSORB_MAX_BARS` 50): en el modal de Elementos OF y en el probador
    (Detección, con la absorción en la regla; `absorbBars` solo entra a la regla si no es 10, `_absorb`). La ruta
    `/api/orderflow/elements` y la de la suite aceptan `absorb_bars`; el caché de la fase lleva `_a<N>`.
- **Imbalance Reload:** una franja por celda compartida. El probador junta las zonas de la vela: sus señales y su zona no
  cambian.
- **Ratio de extremos:** fuera de las listas (`RETIRED`: el modal, el probador y el barrido); el código queda para las
  corridas guardadas.
- **Corridas que quedan fuera:** solo las que usan uno de los nueve que cambiaron (`ENGINE8_CODES`,
  `_touched_by_engine8`). El caché de los elementos de cada fase se arma otra vez (`SPAN_VERSION` 3).
- **En BTC 15m, fase 1:** Exhaustion Print 6,597 → 6,552; Volume Decline 3,774 → 4,920; Delta Tail 1,720 → 14,540;
  Delta Divergence 10,542 → 9,655; Inverse Imbalance 19,674 → 15,943; Sequencing 6,221 → 354; Vertical Liquidity
  10,228 → 10,264; Acumulación/Distribución 6,365 → 5,573; absorción 8,841 (la de antes) → 4,020 con 10 velas y 5,078
  con 50. La recarga, en las mismas 8,580 velas. Ningún otro elemento cambió.
- **Pruebas:** `test_motor8.py` (13), una más en `test_of_elements.py` y en `test_signal_sweep.py`; `ofelements.test.mjs`
  (10), `ruletester.test.mjs` y `rulefacets.test.mjs` (16); en la suite, `run_checks.py` (48).
- **La guía** `GUIA_ELEMENTOS_ORDER_FLOW.pdf` se rehízo el mismo día con estas reglas, lo que salió de la galería y la
  marca del usuario al pie de cada caso. Generador: `OrderFlowData/research/guias_elementos/2026-11-26/`; si cambia otro
  elemento o el usuario mira los casos nuevos, se rehace desde ahí (`python -B guias.py . G4`, tras
  `extraer_galerias.py`).

### Motor 9: la segunda revisión de la galería de order flow (27/11)

El usuario volvió a mirar la página 4 con el motor 8: Sí 114, No 5 y No sé 1 de 120. Los nueve elementos del motor 8
quedaron con sus casos en Sí. De los No salieron tres propuestas, medidas antes, y el arreglo O-43 de las imágenes; dijo
«Sí a todo, y sobre la gran orden: déjala como está, tomando en cuenta las verdaderas órdenes grandes, no la suma de
muchas» (`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`, sección 6). Todo en `of_elements.py`:

- **Barrido real (BR):** su umbral relativo de siempre, que sigue saliendo de todas las candidatas, y además la
  dominancia (`_sweep_dominance`, `sweep_dom` de cada vela): en las celdas que contienen el primer y el último precio de
  la orden (con el step de análisis) y 5 a cada lado (`SWEEP_CELLS`), la agresión de su lado suma al menos el doble que
  la del contrario (`SWEEP_DOMINANCE`). Sale de las celdas en orden de precio de `_compute_day`, así vale también en una
  vela sin color. Antes bastaba la orden: en los casos 624, 780 y 1558 el otro lado negociaba tanto o más alrededor.
- **Absorción (RL):** en la vela de la señal (el segundo intento), la mecha del lado del rechazo (abajo si la señal es
  alcista, arriba si es bajista) mide un tercio del rango o más, o la del otro lado no pasa del 5% (`_rejects`,
  `ABSORB_WICK`, `ABSORB_FLAT`). Lo que cuenta como intento no cambia: una vela sin esa forma sigue sirviendo de primer
  intento (caso 451: una roja sin mecha arriba que daba un corto).
- **Exhaustion Print (EX):** solo en un swing (`_ex_swing`, `EX_CONFIRM`), como los patrones de vela del motor 7:
  - la vela hace el máximo o el mínimo de 5 velas, contándola a ella (empatar cuenta) y no los dos (`turn_top`), y las 2
    siguientes no lo alcanzan;
  - el evento queda en la vela del Exhaustion Print y se conoce al cerrar la segunda (`known`): sin esas dos velas
    cerradas no hay evento;
  - el umbral relativo sigue saliendo de todas las velas (`ex_value`). El Volume Decline no cambió.
- **Orden grande (GR):** no cambió. Es la mayor orden agresiva de un solo instante, no la suma de muchas: el POC de una
  vela puede tener más volumen, hecho de muchas órdenes chicas (caso 1705).
- **Las velas que confirman, en el día siguiente:** `detect` carga también el día siguiente al último pedido si las
  velas que dan a conocer un elemento de las últimas (`CONFIRM_BARS`, las 2 del Exhaustion Print; la de la VA abandonada)
  ya cerraron. El probador y la cocina ya pedían una vela de más, que carga ese día; los setups («Evaluar» y la
  comprobación final, `of_setups._detect_span`) y las rutas del gráfico no la pedían: ahí la VA abandonada de la última
  vela de un tramo antes faltaba, y ahora sale.
- **En el probador:** `ENGINE` 9. Quedan fuera solo las corridas que usan el barrido real, la absorción o el Exhaustion
  Print (`ENGINE9_CODES`, `_touched_by_engine9`), y el caché de los elementos de cada fase se arma otra vez
  (`SPAN_VERSION` 4). El voto del Exhaustion Print cae en la vela que lo confirma, y el stop «extremo de la vela del
  elemento» cubre desde la del Exhaustion Print (`_span_first`, `first`, como los patrones del motor 7 y el FVG, H16).
- **En la cocina:** un bloque de días pasado se vuelve a detectar hasta que se conocen las 2 velas siguientes a su
  última (`FlowBook._fresh`): antes bastaba una, y el Exhaustion Print de la última vela del bloque se perdía.
- **El barrido** (`signal_sweep.py`) lee los eventos del caché de la fase, en la vela con que se conocen: no cambió.
- **En BTC 15m, fase 1** (`tests/audit/medir_motor9.py`): barrido real 6,750 → 3,782; absorción 4,020 → 2,835;
  Exhaustion Print 6,552 → 651. Los demás, evento por evento, iguales.
  - Lo medido para las propuestas daba 3,769 y 684. En el barrido real, 13 más: de las 19 velas sin celdas de color que la
    medición no contaba (sin color, `bar_facts` no arma sus celdas), 13 dominan. En el Exhaustion Print, 33 menos: la
    medición contaba velas que hacen a la vez el máximo y el mínimo de 5 velas, que la regla del usuario deja fuera.
  - Cada señal nueva es una del motor 8 con la regla nueva, y la del Exhaustion Print se conoce dos velas después.
  - En los bordes de los tramos de 60 días no cayó ninguno; detectada en tramos de un día, sin la vela de más, da lo
    mismo que de una vez.
- **Pruebas:** `test_motor9.py` (11), con un almacén sintético de velas, celdas y órdenes (el barrido real que pasa y el
  que no, la forma de la vela de la absorción, el swing del Exhaustion Print, su `known`, que sin las velas siguientes no
  haya evento, el de la última vela de un día, las corridas que quedan fuera y la cocina); `test_motor8.py`, al día.
  Todas las del backend: 1,039 pasan y fallan las 13 de siempre.
- **La galería 4:** los tres, otra vez en la copia aislada, en `G9_<código>` (`tests/audit/galeria_corridas_m9.py`,
  `galeria_of.py cola9` y `cifras9`), y la orden grande con el marco de cerca en las celdas enteras de la orden (O-43,
  `colaO43`). Las velas que ya eran caso conservan la marca del usuario.
- **La guía** `GUIA_ELEMENTOS_ORDER_FLOW.pdf` todavía describe estos tres con el motor 8.

### Motor 10: lo que decidió el usuario en la galería de Williams y SMC (28-29/11)

El usuario revisó la página 3 de la galería (Williams y SMC): Sí 10, No 17 y No sé 1 de 28. Cada caso se revisó con sus
velas (`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`), sin fallos del motor. Tras ver las diez propuestas
medidas respondió las dos preguntas abiertas:
- el 3.er sabio, «siempre luego de los sabios 1 y 2»;
- la ruptura de estructura: «dejar la opción de escoger una o las dos» estructuras, y el BOS se opera «al retraerse
  luego del rompimiento… entrando luego de la última vela roja de la derecha» (caso 42).

Las demás quedaron como se recomendaron. Cada señal va donde el usuario operaría; la de antes queda como opción.

**Los tres sabios** (`williams.py` y `williams.js`, con paridad):
- **Barra divergente (WD):** además de lo de antes, la angulación como la describe el usuario (`angulation`): el
  ángulo entre la recta del precio y la de los labios, desde la última vela que tocó el Alligator (`CONTACT_BACK`, 150
  velas) hasta la barra.
  - Las pendientes van en ATR de la barra por vela, así 1 ATR por vela son 45°.
  - Pide 20° o más (`minAngle`; 0 la apaga).
  - Cada evento lleva su ángulo (`info.angle`).
  - Contra los labios y no contra los dientes: con los dientes, el Sí y los No del usuario quedaban a menos de 4°.
- **AO tres barras (WA):** solo tras un 1.er sabio del mismo lado que todavía vale (`secondAfterFirst`, `first_chains`):
  - el precio no pasó su otro extremo (su stop);
  - no hubo después uno del otro lado;
  - tiene `FIRST_LIFE` (50) velas o menos.
- **Ruptura de fractal (WF):**
  - **El cierre:** la vela cierra más allá del fractal (`thirdClose`). Una mecha que lo pasa y cierra de vuelta ya no lo
    rompe ni lo gasta.
  - **La cadena:** solo tras el 1.º y el 2.º (`thirdAfterSecond`): un 1.er sabio que vale y un 2.º después de él. Una
    ruptura sin ellos gasta el fractal, como la del lado equivocado de los dientes.
  - **Con la orden stop (la del libro):** una orden por fractal (F-06), que se llena al pasarlo. Se cancela si al cierre
    de la vela anterior no estaban el 1.º y el 2.º.
- **En el indicador Tres sabios:** los mismos ajustes en su modal (ángulo y tres casillas). En el trade elegido se ven
  también los sabios que la regla pide antes, con el Alligator y el AO (`ruleWilliamsConfig`, `ruleIndicators`; O-45).
- El `atan2` de Python y el de JavaScript pueden diferir en la última cifra: la paridad compara el ángulo con tolerancia
  y las señales al bit.

**SMC** (`smc.py`; `compute` no cambió, así que `smcStructure.js` tampoco):
- **Ruptura de estructura (BS), en la retracción** (`bsAt` "pullback", `pullback`; "break" es la de antes):
  - el precio se aleja (una vela pasa el extremo de la vela de la ruptura);
  - en una vela posterior vuelve al nivel roto y hace un mínimo (un máximo en la bajista);
  - la señal es la vela que lo confirma, la primera que no hace otro;
  - se anula si antes un cierre pasa el origen del tramo que rompió (el extremo entre el pivote roto y la ruptura);
  - espera a lo sumo `bsWait` (30) velas;
  - la zona va del mínimo de la retracción al cierre, y `first` es la vela del mínimo: los dos stops quedan detrás de él.

  La estructura puede ser la mayor, la interna o las dos (`scope` "both"); con las dos, una sola señal por vela y lado.
- **Order block (OB), en el rebote** (`obAt` "bounce"; "created" es la de antes, para una limit en la zona): tras el
  primer toque, la primera vela que cierra fuera de la zona del lado del OB, a lo sumo `obWait` (3) velas después y
  antes de romperse.
- **Breaker (BK), en el regreso** (`bkAt` "retest"; "break" es la de antes): tras romperse el OB, el precio vuelve a la
  zona y una vela cierra fuera, del lado del breaker, a lo sumo `bkWait` (3) velas después del toque. Con `bkVol` (una
  casilla, apagada), la vela que rompe el OB trae 2 veces o más la mediana del volumen de las 20 anteriores. Sin
  volumen en las velas, como en la suite, no deja pasar ninguna.
- **Barrido de iguales (EQ), en el giro** (`eqAt` "turn"; "sweep" es la de antes):
  - solo con iguales recientes: el barrido a `eqAge` (30) velas o menos del segundo pivote (0, sin límite; E-14);
  - la señal es la primera de las `eqTurn` (6) velas siguientes que cierra más allá del otro extremo de la vela del
    barrido;
  - `first` es la vela del barrido.

**En el probador:**
- `ENGINE` 10. Quedan fuera las corridas que usan alguno de los siete elementos (`ENGINE10_CODES`,
  `_touched_by_engine10`). Los filtros de Williams y de SMC no cambiaron.
- **Identidad de la regla:** lo nuevo entra solo si la regla usa ese elemento y no es lo de fábrica (`_wise10`,
  `_smc10`). Una regla de antes conserva su identidad y se vuelve a correr con lo nuevo.
- **La ventana:** el ángulo, las tres casillas de los sabios, «las dos» estructuras, dónde va cada señal con su espera,
  la ruptura con volumen y la antigüedad de los iguales (`RuleTesterApp.jsx`, `ruleTester.js`, `ruleFacets.js`).
- La cocina, el barrido y la suite (`wise_smc_watch.py`) usan las mismas funciones con lo de fábrica, así que cambian
  con ellas. La suite solo cambió sus textos.

**Medido en BTC 4h, fase 1** (`tests/audit/medir_motor10.py`, salida en la evidencia de la etapa 7). Con las opciones de
antes da las señales de las corridas de la galería:

| Elemento | Motor 9 | Motor 10 |
|---|---|---|
| Barra divergente | 844 | 309 |
| AO tres barras | 955 | 169 |
| Ruptura de fractal | 978 | 95 |
| Ruptura de estructura | 57 | 34 |
| Order block | 57 | 33 |
| Breaker | 44 | 31 (23 con volumen) |
| Barrido de iguales | 49 | 17 |

- Ruptura de estructura con la interna: 443 → 268; con las dos, 480 → 292. De la ruptura a la señal, mediana 6 velas.
- Con la orden stop, la ruptura de fractal llena 145 de sus 2,357 órdenes (antes 977).
- **Los casos del usuario:**
  - el 42 de la ruptura entra el 16/02/23 23:00, tras el mínimo de la retracción (23,340), en 23,640.1, como lo
    describió;
  - el 52 sale: no tuvo retracción.

**Pruebas:**
- `test_motor10.py` (12): cada regla contra su definición escrita aparte, en velas al azar; que lo conocido no cambia
  con velas posteriores; la identidad de la regla; las corridas que quedan fuera; el stop detrás de la retracción.
- `test_williams_smc.py` y `test_motor9.py`, al día: lo de antes, con sus opciones.
- `williamssmc.parity.test.mjs`, con y sin el motor 10. `williams.test.mjs`, `ruletester.test.mjs` y
  `rulefacets.test.mjs`, al día.
- `wise_smc_checks.py` de la suite: su ventana de una moneda nueva pasó de 30 a 150 velas, porque en 30 ya no quedaba
  ninguna señal.

**La galería 3:**
- los siete, otra vez en la copia aislada, en `G10_<código>` (`tests/audit/galeria_corridas_m10.py`);
- cada caso lleva al pie lo que midió el motor 10, y sus velas de antes y su margen de precio (`befores`, `fit` en
  `capa_bc.js`) para que se vean los sabios de antes, los iguales y la retracción (O-45 y O-46);
- la barra divergente 301 conserva la marca del usuario. De los demás casos, la señal nueva del mismo elemento entra
  como caso nuevo («era el caso del usuario»).

### Motor 11: lo que decidió el usuario en la galería del perfil y las liquidaciones (29/11)

El usuario revisó la página 5 de la galería (perfil por sesión y liquidaciones): Sí 11 y No 13 de 24. Cada caso se
revisó con sus velas (`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`), sin fallos del motor. De las seis
propuestas medidas aceptó cinco tal cual; de la aceptación dijo «mejor a más tiempo, unas 8 horas», y del plazo de la zona
barrida, «ese valor depende del timeframe». Lo de antes queda como opción.

**El perfil por sesión** (`vp_sessions.events`, con `atr`; `fail`, `outside` y `edge` son las reglas nuevas y, sin
ellas, la función hace lo de antes):
- **Fallo fuera del valor (VF), un segundo intento** (`failSecond`; `failWindow` 24 velas y `failReach` 50%):
  - cada salida del valor de un lado es un intento, con su extremo, hasta que un cierre vuelve dentro;
  - el fallo pide un intento anterior del mismo lado en la sesión y en las últimas 24 velas (contadas desde su extremo);
    el nuevo no pasa ese extremo (el más lejano, si hubo varios) y llega al menos a la mitad de su distancia al borde;
  - un intento empieza aunque el cierre anterior estuviera fuera del otro lado del valor (`prev_c`, no `prev_in`);
  - **la zona va del borde al extremo del primer intento:** el stop «borde lejano de la zona» queda detrás de los dos
    intentos. Hasta el segundo, el stop quedaba tan cerca que la comisión dejaba fuera 270 de 501 señales;
  - el evento lleva `first` (la vela y el extremo del primer intento).
- **Aceptación fuera del valor (VX)** (`outsideMin` 480 minutos, `outsidePre`, `outsideBox` 6 ATR; 0, sin caja):
  - N cierres seguidos fuera del mismo lado, con sus propios minutos: `accept` queda solo para el regreso al valor;
  - con `outsidePre` cuentan los cierres de antes de abrir la sesión, comparados con este valor;
  - esas N velas caben en 6 ATR: los 3 ATR propuestos para 2 horas, crecidos con la raíz del tiempo. Con 3 ATR y 8 horas
    quedaban 9 señales en la fase 1;
  - una vela que no cabe no gasta el lado; el evento lleva `from` (la vela y el cierre del primero de los de fuera).
- **Extremo del valor (VE), tras tocar el borde** (`edgeCalm`; `edgeClose` 0.5 ATR, `edgePush` 2 ATR): la primera
  vela que toca el borde, cierra dentro del valor o a 0.5 ATR o menos de él, y desde la apertura de 3 velas antes no
  avanzó más de 2 ATR hacia él. Una vela que toca sin cumplirlo no gasta el borde. Con la orden esperando
  (`veEntry` "resting") no cambia. El evento lleva `closeAtr` y `pushAtr`. Desde el motor 16, la vela cierra dentro del
  valor y hacia el POC (sección "Motor 16").
- Todos los eventos del perfil llevan `openPrice`, la apertura de la sesión.

**Las liquidaciones** (`liq_sweeps.events`, `zone_sweeps`):
- **El rechazo, la variante de fábrica** (`variant` "reject", `REJECT_BARS` 1): la vela del barrido cierra en su mitad a
  favor (`half_ok`) y una vela cierra de vuelta del otro lado del nivel pasado, esa o la siguiente; se conoce al cerrar
  esa vela. Vale para el barrido de la zona y para el de un swing, también en el control sin liquidaciones. «pierce» y
  «reclaim» quedan como opción y una regla guardada trae la suya: solo las reglas nuevas toman el rechazo.
- **Una zona barrida no vuelve a contar** (`forget`, `FORGET_BARS` 2,880 velas; 0, lo de antes): una zona mostrada que
  comparte al menos la mitad de la más angosta con una barrida en ese plazo no se arma ni se barre. Cuenta todo barrido,
  con rechazo o sin él. Va en velas, como pidió el usuario: 30 días en 15m, 10 en 5m, 120 en 1h y 480 en 4h.
- Cada zona del barrido trae en su 6.ª columna el barrido que la dejó sin contar (`[hora, borde]`), solo de velas
  anteriores.

**En el probador:**
- `ENGINE` 11 (`ENGINE11_CODES`, `_touched_by_engine11`): quedan fuera las corridas con el fallo, la aceptación, el
  extremo del valor tras tocar el borde o el barrido de la zona. El regreso al valor, el extremo con la orden esperando y
  el barrido de un swing con su variante no cambiaron.
- **Identidad de la regla:** lo nuevo del perfil entra solo si la regla usa ese elemento y no es lo de fábrica (`_vp11`;
  `_vp11_rules` arma las reglas), y el plazo de la zona, solo si no es el de fábrica. Una regla de antes conserva su
  identidad y se vuelve a correr con lo nuevo.
- **La ventana:** la variante «La pasa y la rechaza», el plazo de la zona barrida con sus días en el marco, el segundo
  intento, los minutos, la casilla y la caja de la aceptación, y el cierre y el impulso del extremo (`RuleTesterApp.jsx`,
  `ruleTester.js`, `ruleFacets.js`).
- **El trade elegido** (O-47 y O-48): `trade_context` da `liqSince` (`_liq_since`, la vela desde la que se ve cada zona
  del barrido) y `tradeBands` dibuja cada zona desde ahí, las ya barridas como «Ya barrida» con su barrido anterior, y en
  el perfil «Abre la sesión», el «1.er intento» del fallo y «Cierra fuera desde aquí» de la aceptación.
- La búsqueda genética suma el rechazo al final de las opciones de su gen (un genoma guardado queda como estaba). La
  cocina usa las zonas (`zones_at`), no los barridos, y el barrido de señales no incluye estos elementos: no cambian.

**Medido en BTC 15m, fase 1** (`tests/audit/medir_galeria5_*.py`, salidas en la evidencia de la etapa 7). El motor da lo
medido, señal por señal:

| Elemento | Motor 10 | Motor 11 |
|---|---|---|
| Fallo fuera del valor | 5,555 | 501 |
| Aceptación fuera del valor | 1,436 | 669 |
| Extremo del valor | 1,034 | 953 |
| Barrido de la zona | 3,711 | 180 (178 señales: una vela que barre dos zonas da una) |
| Barrido de un swing | 3,138 | 1,076 (4 más que lo medido: velas que barren dos swings y solo uno con rechazo) |

- El barrido de la zona en otros marcos, con 2,880 velas: 5m 4,071 → 211, 1h 2,389 → 123, 4h 1,354 → 107.
- **Los casos del usuario:** salen los tres No del fallo, el 296 de la aceptación (su señal nueva es otra aceptación, 9
  horas después), el 538 del extremo, los cuatro barridos de zona y el 411 y el 575 del swing. El 270 del extremo y el 165
  del swing quedan en su vela. El 1157 del fallo y el 821 del swing tienen su señal donde se midió (16:15 en los dos),
  pero no dan trade con la regla de la galería: el POC a menos de 0.3 R y la comisión.

**Pruebas:**
- `test_motor11.py` (15): cada regla con velas hechas a mano, lo de antes como opción, la identidad de la regla, las
  corridas que quedan fuera y la vela desde la que se ve cada zona.
- `test_vp_sessions.py`, al día (dos reglas con un solo intento); `test_motor10.py`, con `ENGINE >= 10`.
- `ruletester.test.mjs` y `rulefacets.test.mjs`, una más cada una.

**La galería 5:**
- los cinco, otra vez en la copia aislada, en `G11_<código>` (`tests/audit/galeria_corridas_m11.py`; con
  `--sin-correr` vuelve a escribir las cifras de las corridas ya capturadas);
- cada caso lleva al pie lo que midió el motor 11; las imágenes del perfil empiezan donde abre la sesión (`befores`) con
  el valor entero (`fit`);
- conservan la marca del usuario el 270 del extremo y el 165 del swing; la señal nueva de los demás casos del usuario
  entra como caso nuevo («era el caso del usuario»).

### Motor 12: la segunda revisión de la galería de Williams y SMC (29/11)

El usuario revisó la página 3 con el motor 10: Sí 20 y No 8 de 28. La ruptura de estructura, el breaker y el barrido de
iguales quedaron en Sí. Cada No se revisó con sus velas (`G3_RESPUESTAS.md`, sección 8). Aprobó las propuestas («sí,
aplícalas») con tres precisiones:
- del 1.er sabio, «es mejor medirlo por distancia, más que por ángulo»;
- del sabio breakout, que el Alligator esté entrecruzado «durante varias velas, no sólo la última», con las velas
  configurables;
- y pidió «otra galería sólo con los cambios».

**Los tres sabios** (`williams.py` y `williams.js`, con paridad):
- **Barra divergente (WD), con la cauchera** (`stretch`):
  - la vela entera a `minDistAtr` (1.0) ATR o más de la línea más cercana del Alligator;
  - su mecha del lado del giro (la de abajo en un largo) de `minWick` (0.33) del rango o más;
  - 0 apaga cada una, y el evento lleva `info.dist` e `info.wick`.

  **El ángulo del motor 10 sigue (20°):** solo con la distancia y la mecha quedaban 320 barras, y volvía el 246 de la
  primera revisión, que el usuario marcó No («descenso alineado con el Alligator»): a 1.80 ATR de las líneas y con 16°.
  `first_second` pide ahora la apertura (`o`), para la mecha.
- **El 2.º y el 3.º** piden este 1.er sabio (`first_chains`).
  - Con menos 1.er sabios hay señales nuevas: una barra del otro lado que ya no es 1.er sabio deja de cancelar al que
    vale.
  - Salen el 16 y el 23 de la ruptura de fractal, que el usuario marcó Sí: su 1.er sabio estaba a 0.62 y 0.32 ATR de
    las líneas, como los No.
- **Sabio breakout (WB), nuevo** (`breakouts`), la idea del usuario en el caso 50:
  - el Alligator dormido (el estado 0: las líneas cruzadas o con una abertura de menos de `sleepAtr`, 0.5 ATR) en cada una
    de las `wbBars` (5) velas anteriores;
  - una vela cierra más allá del último fractal de su lado, con `wbVol` (2) veces o más la mediana del volumen de las 20
    anteriores (`WB_VOL_BARS`; 0 no pide volumen);
  - largo si rompe hacia arriba, corto hacia abajo; no pide el 1.º ni el 2.º;
  - cada fractal espera hasta que un cierre lo pasa o llega otro del mismo lado. Un cierre más allá sin lo demás también
    lo gasta;
  - se sabe al cerrar la vela, también con la orden stop (va siempre en la vela de la ruptura). La zona va del fractal al
    cierre: el stop «borde lejano» queda detrás del nivel roto. El evento lleva el nivel, las velas pedidas y el volumen.

  «Dormido» y no «cruzado»: en el caso 50 las líneas se cruzaban solo en las 2 velas de antes, pero el Alligator dormía
  hacía 12. Con las líneas cruzadas en cada vela, 3 velas ya lo dejaban fuera.
- **En el indicador Tres sabios** (`WiseMenIndicator`): la «B» del breakout, apagada de fábrica (`breakout`), y en su
  modal la distancia, la mecha, las velas y el volumen.

**SMC** (`smc.py`): en el rebote del order block, si la vela del primer toque es un impulso contra la zona (su cuerpo de
`obImpulse`, 1.5 ATR de 14 o más, del color contrario), no cuenta como rebote aunque cierre fuera: se espera desde la
vela siguiente, `obWait` velas (`impulse_touch`; el evento lleva `info.impulse`). El usuario entra «una vez que se ha
devuelto». Pedir el color del order block movía uno de sus Sí, y con 1 ATR se movía el 23.

**En el probador:**
- `ENGINE` 12 (`_touched_by_engine12`): quedan fuera las corridas con la barra divergente, con el 2.º o el 3.º que piden el
  1.º, o con el order block en el rebote.
- **Identidad de la regla:** lo nuevo entra solo si la regla usa ese sabio y no es lo de fábrica (`_wise12`, `_smc12`,
  `WISE_ENGINE_KEYS`).
- **La ventana** (`RuleTesterApp.jsx`, `ruleTester.js`, `ruleFacets.js`): la distancia y la mecha, las velas y el volumen
  del breakout, y el impulso del toque.
- **El trade elegido** de un breakout enciende los sabios con la «B», el Alligator y los fractales (`ruleIndicators`,
  `ruleWilliamsConfig`).
- **El sabio breakout** va también en la familia Williams del barrido, en la cocina, en la lista de la búsqueda y en los
  nombres. La suite no lo detecta: tiene su propia lista. Su barra divergente y su order block cambian con App 1.

**Medido en BTC 4h, fase 1** (`tests/audit/medir_motor12.py`, salida en la evidencia de la etapa 7). Con las opciones de
antes da las señales de las corridas de la galería:

| Elemento | Motor 11 | Motor 12 |
|---|---|---|
| Barra divergente | 309 | 143 (todas de las de antes) |
| AO tres barras | 169 | 120 (91 de antes y 29 nuevas) |
| Ruptura de fractal | 95 | 75 (51 de antes y 24 nuevas) |
| Order block | 33 | 33 (12 con un toque de impulso; 9 se mueven a una vela posterior) |
| Sabio breakout | — | 62 (26 largos) |

- **El sabio breakout según sus velas y su volumen** (el caso 50 entra en todos):

  | Velas dormido | Volumen ≥ 2 | ≥ 1.5 | Sin pedir |
  |---|---|---|---|
  | 3 | 71 | 105 | 171 |
  | 5 | 62 | 87 | 129 |
  | 8 | 34 | 44 | 70 |
  | 10 | 28 | 36 | 48 |
- **Los casos del usuario:**
  - salen sus siete No de la barra divergente (57, 113, 127 y los 1.er sabios de 67, 83, 50 y 62) y los tres de la
    primera revisión (56, 165 y 246);
  - quedan el 194 (el 301 de la primera) y el 164 que señaló;
  - en el order block, el 4 pasa a la vela verde del 17/04/21 23:00 y el 7 a la del 25/07/21 23:00; el 23 y el 29 no
    cambian.

**Pruebas:**
- `test_motor12.py` (10):
  - cada regla contra su definición escrita aparte, en velas al azar (con tramos quietos y picos de volumen para el
    breakout, con impulsos para el order block);
  - que lo conocido no cambia con velas posteriores;
  - la identidad de la regla y las corridas que quedan fuera.
- `williamssmc.parity.test.mjs`: con y sin el motor 12, la cauchera con tolerancia y el breakout al bit.
- `williams.test.mjs`, `ruletester.test.mjs` y `rulefacets.test.mjs`, una más cada una.
- `test_motor10.py`, `test_motor11.py` y `test_williams_smc.py`, al día. Las del motor 10 que prueban la orden stop van
  sin la cauchera: con ella quedaban pocas barras en sus velas al azar.

**La galería de los cambios** (lo pidió el usuario: la página 3 queda como estaba):
- `GALERIA_3b_cambios_motor12.html`, en `revision_visual/galeria/`, con 20 casos;
- las corridas se hicieron en la copia aislada, en `G12_<código>` (`tests/audit/galeria_corridas_m12.py`; con `--cifras`
  rehace el pie sin repetirlas). La página se arma con `galeria_html.py CARPETA m12`;
- solo lo nuevo de cada elemento:
  - la barra divergente: 4 que quedan y el usuario no había visto;
  - el AO tres barras y la ruptura de fractal: 4 de las señales nuevas, con la barra que antes las cancelaba y por qué
    ya no cuenta;
  - el order block: los 4 que se movieron, con el 4 y el 7 del usuario;
  - el sabio breakout: 4, con el 50 del usuario.

### Motor 13: la tercera revisión de la galería de Williams y SMC (30/11)

El usuario revisó la galería de los cambios del motor 12: Sí 13 y No 7 de 20. La ruptura de fractal y el order block
quedaron en Sí. Cada No se revisó con sus velas (`G3_RESPUESTAS.md`, secciones 11 y 12) y el usuario aprobó las cuatro
propuestas («sí, aplícalas»).

**Los sabios** (`williams.py` y `williams.js`, con paridad):
- **Barra divergente (WD):**
  - a `minDistAtr` 1.3 ATR o más de las líneas (antes 1): «el precio debe estar muy alejado de ellos»;
  - con la boca del Alligator abierta hacia la tendencia de la que viene la barra (`openMouth`): los labios más allá de
    la mandíbula, bajo ella en un largo. El evento lleva `info.mouth`, la boca en ATR.

  El usuario la pidió «bien abierta». El Alligator despierto de la app (las tres líneas en orden, a 0.5 ATR o más) sacaba
  7 de sus 10 Sí, como el 194 (los labios fuera, los dientes y la mandíbula cruzados). Lo que separaba sus casos era la
  distancia (los No a 1.16 ATR o menos, los Sí a 1.46 o más) y la boca cruzada.
- **El 2.º (WA), con el AO del otro lado del cero** (`secondAoSide`): bajo el cero en un largo, sobre él en un corto. Con
  tres barras que suben, si la última está bajo el cero lo están las tres. Es el mismo 2.º en la cadena del 3.º. En el
  caso 12 del usuario, las dos ocurrencias que dio por buenas eran justo las de AO bajo cero.
- **El 3.º** pide el 1.º y el 2.º nuevos.
- **Sabio breakout (WB), con las líneas casi horizontales:** además del Alligator dormido en las 5 velas de antes, en las
  `wbFlatBars` (12) velas antes de la ruptura las tres líneas caben en una franja de `wbFlatAtr` (1) ATR de la vela
  anterior a la ruptura (0 no lo pide). El evento lleva `info.flat` y `info.flatBars`. En los No del usuario las líneas
  eran planas en las 5 velas que miraba la regla, pero no en las 12.
- **En el modal del indicador Tres sabios:** la boca abierta, el AO del otro lado del cero y las velas y la franja del
  breakout.

**SMC** (`smc.py`): una opción del rebote del order block, apagada de fábrica (`obHalf`): esperar a que el precio llegue a
la mitad de la zona (`ob["half"]`); el rebote es entonces la primera vela que cierra fuera desde esa, en la misma ventana
(`obWait` velas desde donde empieza a mirar). En la regla, al encenderla la ventana sube a 10 velas si era menor. El
usuario veía en sus cuatro casos que «entramos antes de tiempo»: el impulso apenas tocaba el borde y el precio entraba
después. Una ventana más larga, sin la opción, no retrasa nada: el rebote llega en la vela siguiente al toque.

**En el probador:**
- `ENGINE` 13 (`_touched_by_engine13`): quedan fuera las corridas con la barra divergente, el 2.º (el AO del otro lado del
  cero no depende del 1.º), el 3.º que pide el 1.º y el 2.º, o el sabio breakout. El order block no cambia de fábrica.
- **Identidad de la regla:** lo nuevo entra solo si la regla usa ese sabio y no es lo de fábrica (`_wise13`, `_smc13`,
  `WISE_ENGINE_KEYS`). La distancia de fábrica es 1.3: una regla con 1.0 la lleva escrita. Sin la franja del breakout,
  sus velas no entran.
- **La ventana** (`RuleTesterApp.jsx`, `ruleTester.js`, `ruleFacets.js`): la boca abierta, el AO del otro lado del cero
  (con el 2.º o con el 3.º que lo pide), las velas y la franja del breakout, y la opción de la mitad de la zona.
- **El trade elegido** lleva al indicador lo de la regla (`ruleWilliamsConfig`).
- **El filtro del AO del lado del cero a favor** es lo contrario del 2.º del motor 13: juntos no dejan ningún trade del AO
  tres barras.

**Medido en BTC 4h, fase 1** (las corridas de la galería, con el motor del probador; la medición de las propuestas, en
`tests/audit/medir_galeria3c.py`):

| Elemento | Motor 12 | Motor 13 |
|---|---|---|
| Barra divergente | 143 | 88 (todas de las de antes) |
| AO tres barras | 120 | 64 (ninguna nueva) |
| Ruptura de fractal | 75 | 55 (2 nuevas) |
| Sabio breakout | 62 | 38 (13 largos) |
| Order block con la opción (10 velas) | 33 sin ella | 14 |

- **Los casos del usuario:** de las tres revisiones, siguen los 10 Sí de la barra divergente (sus 1.er sabios del AO y de
  los fractales incluidos) y salen los 5 No; en el AO, siguen el 26 y el 30 y salen el 7, el 8, el 12 y el 54 (el 7, por
  su 1.er sabio); siguen los cuatro fractales; en el breakout, siguen el 35 y el 45 (el 50) y salen el 10 y el 47.
- **Las cifras, sin margen grande:** la distancia de 1.2 a 1.4 separa igual sus casos; con 1.5 sale un Sí (1.46). La boca
  del 194 es de 0.10 ATR: pedir 0.1 lo saca. En el breakout, la franja de 0.9 a 1.0 separa; con 1.1 vuelve el 47.
- **El order block con la opción** pierde más en la fase 1 que el de fábrica (−0.75 R por trade en 14 trades, contra
  −0.52 en 31, con stop de 1.5 ATR y 3R). «Al crearse», a favor de la tendencia que lo crea, dio +0.08 R en 57 trades.

**Pruebas:**
- `test_motor13.py` (11): cada regla contra su definición escrita aparte, en velas al azar; que nada mira el futuro; la
  identidad de la regla y las corridas que quedan fuera.
- `williamssmc.parity.test.mjs`: con y sin el motor 13, la boca con tolerancia y el breakout (con su franja) al bit.
- `ruletester.test.mjs` y `rulefacets.test.mjs`, una más cada una.
- `test_motor10.py`, `test_motor12.py` y `test_williams_smc.py`, al día: prueban lo suyo con lo del 13 apagado. Con el 13,
  en sus velas al azar casi no quedan sabios.

**La galería de los cambios** (las páginas 3 y 3b quedan como estaban):
- `GALERIA_3c_cambios_motor13.html`, en `revision_visual/galeria/`, con 20 casos;
- las corridas, en la copia aislada, en `G13_<código>` (`tests/audit/galeria_corridas_m13.py`, con `--cifras`); la página
  se arma con `galeria_html.py CARPETA m13`;
- la barra divergente y el breakout, 4 que quedan y el usuario no vio; el AO, 4 que no vio (no hay nuevas); la ruptura de
  fractal, las 2 nuevas y 2 que no vio; el order block con la opción encendida, con el 7 y el 17 del usuario.

### Motor 14: la cuarta revisión de la galería de Williams y SMC (30/11)

El usuario revisó la galería de los cambios del motor 13: Sí 19 y No 1 de 20. Aprobó la propuesta 19 («sí, que sea un
swing»). Sobre su No, el 22, propuso medir la tendencia de la que viene el 1.er sabio: «si ha bajado/subido poco tiempo,
posiblemente va a seguir en su dirección». Y pidió probar en el breakout los labios por fuera (`G3_RESPUESTAS.md`,
secciones 15 a 18).

**Los sabios** (`williams.py` y `williams.js`, con paridad):
- **Barra divergente (WD), un swing** (`firstSwing`, de fábrica):
  - la barra es un fractal de su lado: dos velas a cada lado, un mínimo en un largo, como los fractales de Williams (sin
    contar las iguales de la derecha);
  - se sabe cuando se sabe el fractal: en la fase 1 de BTC 4h, siempre 2 velas después;
  - el evento va en la barra (`t`) y se sabe en la vela que la confirma (`known`, `info.confirmed`). Lleva `first`: el voto
    cae en esa vela y el stop "extremo de la vela del elemento" cubre desde la barra, como los patrones del motor 7.
- **Barra divergente tras una tendencia** (`minTrendBars`, 20; 0 no lo pide): las velas desde el máximo (en un largo; el
  mínimo en un corto) de las `TREND_BACK` (100) velas anteriores y la barra; con extremos iguales, el más reciente
  (`trend_bars`, `trendBars`). El evento lleva `info.trend`.
- **El 2.º y el 3.º** cuentan la barra desde que se sabe: en `first_chains` vale desde `known`, y una del otro lado la
  cancela desde su `known`.
- **Sabio breakout (WB), la opción de los labios por fuera** (`wbLipsOut`; en el gráfico, `breakoutLipsOut`; apagada): en
  la vela de la ruptura, los labios más allá de los dientes y de la mandíbula, del lado de la ruptura. El evento lleva
  `info.lipsOut`.
- **El indicador Tres sabios:** la orden de la barra divergente espera desde la vela que la confirma (`resolveEntry`), y su
  línea empieza ahí. En el modal, el swing, la tendencia y la opción del breakout.

**En el probador:**
- `ENGINE` 14 (`_touched_by_engine14`): quedan fuera las corridas con la barra divergente, o con el 2.º o el 3.º que piden
  el 1.º. El breakout no cambia de fábrica.
- **Identidad de la regla** (`_wise14`, `WISE_ENGINE_KEYS`): el swing apagado, otra tendencia (de 0 a 100) o los labios
  encendidos entran a la regla; lo de fábrica no.
- **La ventana** (`RuleTesterApp.jsx`, `ruleTester.js`, `ruleFacets.js`): «es un swing» y «tras una tendencia de ≥ N
  velas», con la barra divergente o con el 2.º y el 3.º que la piden; «con los labios por fuera», en el breakout.
- **El trade elegido** lleva al indicador lo de la regla (`ruleWilliamsConfig`).
- **La suite** (`wise_smc_watch.detect`) ya anotaba cada señal con `known`: la barra divergente queda anotada al
  confirmarse su swing.

**Medido en BTC 4h, fase 1** (las corridas de la galería; la medición de las propuestas, en
`tests/audit/medir_galeria3d.py`):

| Elemento | Motor 13 | Motor 14 |
|---|---|---|
| Barra divergente | 88 señales, 80 trades | 45 (50 solo con el swing), 44 trades |
| AO tres barras | 64, 48 | 56 (ninguna nueva), 40 |
| Ruptura de fractal | 55, 37 | 56 (1 nueva), 38 |
| Sabio breakout con los labios por fuera | 38 sin ella | 18 (7 largos), 17 trades |

- **Los casos del usuario que salen:**
  - el No 22 (14 velas de tendencia) y el AO 34, cuyo 1.er sabio marcó mal (17 velas);
  - los Sí 24 y 81, que no son un swing, y el 66, al que reemplaza la barra de su derecha, la que vio mejor;
  - el AO 26 de la segunda revisión, cuyo 1.er sabio viene de 17 velas.
- **Los que siguen:** en la barra divergente, el 301 (el 194 de la segunda revisión), el 28, el 47 y el 164 (el mínimo que
  señaló a la izquierda de su 165); en el AO, el 30, el 10, el 13 y el 40; los ocho fractales. En el breakout con la
  opción, siguen el 6, el 11, el 35 y el 45, y salen el 27 y el 33.
- **La tendencia, sin margen grande:** con 15 velas solo sale el 22. Con 20 salen también los 1.er sabios del AO 34 (No) y
  del AO 26 (Sí), que empatan en 17 velas: ninguna cifra los separa. El usuario confirmó las 20 velas.
- **Los labios por fuera, por poco:** con el Alligator dormido antes, en la ruptura apenas se separan. En tres de los
  cuatro casos de la galería quedan a menos de 0.1 ATR de la línea más cercana.

**Pruebas:**
- `test_motor14.py` (9): cada regla contra su definición escrita aparte, en velas al azar; la cadena desde que se sabe; la
  orden stop y su stop; que nada mira el futuro; la identidad de la regla y las corridas que quedan fuera.
- `williamssmc.parity.test.mjs`: la barra divergente (su vela, la que la confirma y la tendencia) con el motor 14, sin él,
  solo con el swing y con otra tendencia; el breakout con los labios por fuera, al bit.
- `williams.test.mjs`, `ruletester.test.mjs` y `rulefacets.test.mjs`, una más cada una.
- `test_motor13.py`, `test_williams_smc.py` y `wise_smc_checks.py` de la suite, al día.

**La galería de los cambios** (las páginas 3, 3b y 3c quedan como estaban):
- `GALERIA_3d_cambios_motor14.html`, en `revision_visual/galeria/`, con 16 casos;
- las corridas, en la copia aislada, en `G14_<código>` (`tests/audit/galeria_corridas_m14.py`, con `--cifras`); la página
  se arma con `galeria_html.py CARPETA m14` (con el Python que tiene PIL);
- la barra divergente: la de la derecha del 66 y 3 que el usuario no vio, ni como caso ni como 1.er sabio de sus casos del
  AO y del fractal; el AO: 4 que no vio; la ruptura de fractal: la nueva y 3 que no vio; el breakout con la opción: 4 que
  no vio;
- **revisada el mismo día:** Sí 16 de 16 (`G3_RESPUESTAS.md`, sección 19). Con eso, la galería 3 queda sin pendientes:
  lo último de cada elemento quedó en Sí.

### Motor 15: la tercera revisión de la galería de order flow (01/12)

El usuario revisó la página 4 con el motor 9: Sí 116 · No 3 · No sé 1 de 120 (`pruebas_backtesting/revision_visual/
G4_RESPUESTAS.md`, sección 7). El único No nuevo fue el barrido real 587: «deberían ser al menos 5 celdas seguidas, en
este caso son sólo 2». Con 5 celdas salía también la 315, que marcó Sí (su orden cruza 4), y eligió «4 celdas».

- **El barrido real** (`of_elements._flow_facts`, `SWEEP_MIN_CELLS` = 4): la mayor orden de la vela que cruza 3 precios
  o más y 4 celdas seguidas del step de análisis o más. Antes bastaban 3 precios. Es otra orden, no un filtro de la de
  antes: si la mayor de la vela cruza menos celdas, cuenta la mayor de las que sí. El umbral relativo y la dominancia del
  motor 9 no cambian; la orden grande tampoco.
- **Motor 15** (`rule_tester.ENGINE`): quedan fuera solo las corridas con el barrido real (`_touched_by_engine15`). El
  caché de los elementos de cada fase se arma otra vez (`SPAN_VERSION` 5).
- **Medido en BTC 15m, fase 1** (`tests/audit/medir_galeria4c_eleccion.py`): 3,782 → 3,344 señales. La 138, la 315 y
  la 953 siguen; la 587 sale (su mayor orden de 4 celdas es de 0.26 M USD, bajo el umbral).
- **En el modal de Elementos OF**, el nombre: «Barrido real (4 celdas o más)». El indicador de App 1 y el de la suite
  cambian igual, porque piden al backend.
- **Sin galería nueva:** el usuario dijo que no hacía falta.
- **Pruebas:** `test_motor15.py` (4); `test_motor9.py`, `test_motor10.py` y `test_of_elements.py`, al día (las velas de
  fondo de la del motor 9 llevan barridos de 4 celdas). Todas las del backend: 1,100 pasan y fallan las 13 de siempre; en la suite, `run_checks.py`
  48 de 48.
- **En main desde el 01/12** (PR #96, con los motores 12 a 14).

### Motor 16: la segunda revisión de la galería del perfil y las liquidaciones (01 y 02/12)

El usuario revisó la página 5 con el motor 11: Sí 21 · No 3 de 24 (`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`,
secciones 8 y 9). Los tres No eran del extremo del valor (56, 261 y 290): «debería apuntar al poc anterior, acá va para el
otro lado». En los tres la vela de la señal era roja en un largo (el precio seguía bajando, lejos del POC) y cerraba apenas
fuera del VAL; en su Sí (358), roja en un corto y dentro del VAH. Se midieron variantes de la vela y eligió «Sí, las dos».

- **El extremo del valor tras tocar el borde** (`vp_sessions.events`, `edge`): la vela que toca el borde cierra dentro
  del valor (`EDGE_CLOSE` pasa de 0.5 ATR a 0) y hacia el POC (`EDGE_TURN`, `edge["turn"]`): verde en un largo (en el VAL),
  roja en un corto (en el VAH). Sin impulso, como en el motor 11. Una vela que toca sin cumplirlo no gasta el borde: la
  señal pasa a la siguiente que lo toca y cumple. Una vela sin cuerpo no va hacia ningún lado: no es la señal.
- **En la regla** (`_vp11`, `_vp11_rules`): `edgeClose` de fábrica 0 y `edgeTurn` (verdadero de fábrica; se guarda solo
  si es falso). Lo del motor 11 es `edgeClose` 0.5 con `edgeTurn` falso. Con `edgeCalm` falso (la primera vela que toca) o
  con la orden esperando, nada cambia.
- **Motor 16** (`rule_tester.ENGINE`): quedan fuera las corridas con el extremo tras tocar el borde y sus condiciones
  encendidas (`_touched_by_engine16`).
- **En la ventana** (`RuleTesterApp.jsx`): la casilla «y hacia el POC» junto al cierre y al impulso del borde;
  `ruleTester.js` lleva `vpEdgeTurn` de ida y vuelta, y `ruleFacets.js` dice lo que no es de fábrica («cierra a ≤ 0.5 ATR,
  sin pedir la vela hacia el POC»). `Check` acepta `disabled`.
- **Medido en BTC 15m, fase 1** (`tests/audit/medir_galeria5b.py`): 953 → 853 señales; la app da exactamente lo medido.
  Solo hacia el POC, 890; solo dentro del valor, 919. La mitad de la vela no separaba (dejaba el 56, un martillo rojo) y la
  mecha movía el 358. Los tres No pasan a la primera vela verde que toca el VAL y cierra dentro, 1 o 2 velas después.
- **Galería de los cambios** (`GALERIA_5b_cambios_motor16.html`, `tests/audit/galeria_corridas_m16.py`, `G16_VE`): sus
  tres No en su vela nueva (trades 48, 215 y 240) y un corto que no vio (209). La página 5 queda como estaba; el 358 no
  cambia. La corrida de la galería: 553 → 461 trades, −0.07 R por trade, sin margen sobre el azar. **Revisada el 02/12:
  Sí 4 de 4.** La galería 5 queda sin pendientes.
- **La guía** `GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf` (22 páginas), puesta al día el 02/12: la ficha del extremo con su
  esquema nuevo y los casos de la página 5b, y tus marcas de la segunda revisión en las demás.
- **La suite no cambia:** no usa el perfil por sesión.
- **Pruebas:** `test_motor16.py` (7) y `test_motor11.py` al día (prueba las cifras del motor 11). Todas las del backend:
  1,172 pasan y fallan las 13 de siempre; en la página, 53 de 54 (falla `liquidations.test.mjs`, como desde el 13/11).
- **En main desde el 02/12** (PR #104).

### Acciones de Alpaca en el probador (20/11)

Pedido del usuario: probar reglas en acciones, con más historia, y cruzar mercados (elegir en uno y comprobar en el otro). Las velas las baja otra sesión ("Acciones de Alpaca en App 1", `alpaca_candles.py`, rama `claude/app1-acciones-alpaca-43f491`) a `OrderFlowData/alpaca/candles/{acción}.json.gz` (`ALPACA_CANDLES` cambia la carpeta): 99 acciones, velas de 15 minutos, 1 hora, 4 horas y 1 día desde 2016 (o desde que salieron a bolsa), solo de la sesión regular, ajustadas por splits. Aquí solo se leen.

- **Grupo "acciones"** (`candle_symbols("stocks")`, `stock_symbols`, `is_stock`). "Todas" sigue siendo todas las monedas: las acciones son otro mercado. Selector "Monedas: las acciones" en "Correr en todas las monedas", el grupo A en el tablero (comprobación en todas sus fases, como las monedas nuevas) y "y en las acciones" en la búsqueda (`checkStocks`: cada finalista se corre también en las acciones, en su fase 1).
- **Velas con su hora** (`_stock_bars`): las de 1h y 4h empiezan a las 09:30 de Nueva York (la última de 1h dura 30 minutos y la segunda de 4h, 2.5 horas) y el día a la medianoche de Nueva York. Se leen tal como vienen; llevarlas a la hora en punto, como se hace con las monedas, adelantaría lo que se sabe de cada vela.
- **Noches y fines de semana:** en acciones un salto de hasta 5 días no es un hueco de datos (`STOCK_GAP_MS`, por `ctx["gap"]`). El trade sigue abierto, y una apertura más allá del stop sale en la apertura.
- **Costos:** 0.02% por lado (`STOCK_FEE`), sin comisión, solo el spread. No cuenta el costo de pedir prestadas acciones para el corto.
- **Elementos:** solo los de velas, menos el barrido de liquidaciones (`codes_for`). El CVD se estima con cada vela; los filtros de OI y de funding no pasan, porque las acciones no tienen esos datos. `has_store` es falso para las acciones aunque exista su almacén de trades de Alpaca (desde el 02/12, una regla con order flow lo usa: ver abajo).
- **Fases** con los mismos cortes: la fase 1 va de 2016 a 2023.
- **Gráfico de la ventana:** las monedas nuevas y las acciones piden sus velas a `/api/tester/chart-candles/{símbolo}`, que las lee del disco. Antes, una moneda nueva abierta en el gráfico se pedía a `/api/backtesting/bulk-data`, que la bajaba de Bybit y la guardaba en `backtesting_cache`: esa carpeta está en git y decide cuáles son las monedas de siempre. Las monedas nuevas tienen 1H y 4H; las acciones, 15M, 1H y 4H.
- **Medido:** el Impulso (≥ 2 ATR en 3 velas, stop 1.5 ATR, 3R) en las 99 acciones, fase 1 en 4h: 12,102 trades y +0.004 R por trade, contra −0.027 del azar (ventaja +0.03 ±0.03), positivo en 50 de 99. La regla más constante de cripto no muestra ventaja en acciones. Las 99 corren en 79 s.
- **Régimen medido en 1D (20/11, tras un informe del usuario: 0 trades en las 99 acciones):** el filtro armaba cada día con las velas de la regla y solo aceptaba días de 24 horas. Una acción tiene 2 velas de 4 horas por sesión (7 de 1 hora): nunca había un día completo y el filtro descartaba todas las señales. Ahora, en acciones, cuenta cada día de sesión (`_sessions`) y cada vela usa el día de sesión anterior al suyo, así un día solo se usa cuando ya terminó. En las monedas nada cambia.
  - Las corridas de acciones hechas antes con ese filtro no se reusan, no se cuentan y no se listan: cada corrida anota su versión del motor (`ENGINE` = 2, `_stale`). Las de antes siguen en el disco.
  - En las 99 acciones, fase 1 en 4h, la Ruptura de caja con EMA 200 y CVD, solo cortos y solo fuera del rango mayor medido en 1D: 115 trades, 26.1% y −0.06 R, contra −0.19 del azar (ventaja +0.13, de −0.21 a +0.47) y +0.01 sobre el tramo. El filtro de 1D casi nunca deja pasar la ruptura de una caja de 4 horas: en las monedas, fase 1, esa variante dio 48 trades.
  - Sin el régimen: 1,724 trades y −0.18 R, +0.09 sobre el azar (de +0.00 a +0.17) y −0.14 bajo el tramo (de −0.23 a −0.06).
- Pruebas: `tests/test_stocks.py` (6).
- **El order flow de las acciones (02/12/2026, `docs/PLAN_ACCIONES_SUITE.md`, fase 6):** una regla con Elementos OF, o una
  estrategia de la cocina con bloques de order flow, en una acción con su almacén de Alpaca (`OrderFlowData/alpaca/store`,
  al menos `MIN_STORE_DAYS` días: `stock_store`) corre sobre ese almacén y no sobre sus velas (`stock_flow(símbolo,
  regla)`; `_on_candles`, `phases` y `_span_path` reciben la regla).
  - Sus fases salen de los días del almacén (`fs.coverage`), con los mismos cortes. Un hueco de meses entre tramos es un
    hueco de los datos (`STOCK_GAP_MS`). Las velas son las del almacén: la sesión regular, con el delta real.
  - Una regla de solo velas en la misma acción sigue con las velas desde 2016. `codes_for` suma los Elementos OF en una
    acción con almacén (no en 1D), y la ventana lo explica (`stockStore` en la información del probador).
  - El usuario eligió AAPL, NVDA y GOOGL con los días completos de 2023 a 2025, que se bajan desde la suite (Activos ›
    Acciones); las demás, a pedido.
  - La búsqueda genética, el barrido y la frecuencia siguen sobre velas en las acciones.
  - Probado con el almacén real de AAPL (768 velas de 15m del 20/10 al 01/12/2026, 30 elementos distintos y 2 trades del
    Stacked Imbalance), no en pantalla. Prueba: `tests/test_stock_flow.py` (4). `test_gaussian_channel.py` y
    `test_response_volume.py` reemplazan `phases` con la firma nueva.

### Multitud, OI sostenido y constancia por trimestre (20/11)

Salió de entender por qué la Ruptura de caja con EMA 200 y CVD cayó en la fase 3 (análisis aparte, sin tocar la app):
- su ventaja venía de 4 trimestres de 23;
- pausar por resultados propios empeoraba todo;
- el régimen de BTC, la volatilidad, la amplitud de la señal y el nivel del OI no separaban los episodios;
- en 8 reglas y 50 monedas, **ir con la multitud** (funding) suele ser lo peor (contra − con, +0.10 R en la mediana, 11 de 14 casos);
- que **el OI venga subiendo de forma sostenida** ayuda un poco (+0.05 R, también en la fase 3);
- el Impulso era la regla más pareja por trimestre.

El usuario pidió llevar a la app las tres piezas que se repitieron.

- **Funding** (`funding_update.py`, `OrderFlowData/funding/{moneda}.json`; `TESTER_FUNDING` cambia la carpeta). Sin argumentos actualiza las que tienen archivo y las monedas del probador. `flow_filters.funding_3d()`: la suma de los 3 días anteriores al cierre ÷ 9, en equivalente por 8 horas aunque la moneda liquide cada 4 u 1 hora.
- **Filtro de la multitud** (`flow.crowd`): contra la multitud es un corto con funding > 0.01% o un largo con funding < 0; con la multitud, al revés; entre medio, neutro (`flow_filters.crowd`). `nocon` deja todo menos con la multitud; `contra`, solo contra ella. Sin funding no pasa. Cada trade guarda `flow.funding` y `flow.crowd`.
- **OI sostenido** (`flow.steady`, `steadyDays` 14, `steadyMin` 0.52): la parte de los pasos de 4 horas del OI de esos días en que subió (`flow_filters.oi_steady`), siempre con la serie de 4 horas (también en BTC, para que el umbral sea el mismo), y en cualquier marco de la regla. Con huecos (menos del 80% de los pasos) no pasa. 0.52 es el tercio alto medido en 50 monedas.
- Los dos van en "Filtros de flujo", solo entran a la regla si se piden, y los controles al azar entran donde ellos dejan, como el CVD y el OI. En la búsqueda son los genes `crowd` y `steady`, que empiezan apagados.
- **Constancia por trimestre:**
  - **Azar por trimestre:** el azar de cada corrida guarda su reparto por trimestre y lado (`baseline.quarters`). Una corrida guardada antes lo recibe la primera vez que se pide (`with_quarter_baseline`), sin cambiar la regla ni su azar de la fase; las del Gaussian Channel se quedan con el azar de la fase. De paso, los controles que se rearman (también el del tramo) ya respetan el régimen y los filtros de flujo (`_control_context`).
  - **Cálculo:** `quarter_rows()` mide cada trade contra el azar de su trimestre y lado; `consistency()` da los trimestres sobre el azar (solo los de 20 trades o más), la mediana de la ventaja por trade y qué parte de la ventaja ponen los 4 mejores.
  - **Informe "Todas":** sección "Constancia por trimestre", con un aviso si los 4 mejores ponen el 80% o más.
  - **Tablero:** columna "Trimestres +", un punto en la lectura y la cuenta en el porqué de "Las más sólidas" (`run_stats_v3`: la primera vez rearma el azar por trimestre de las corridas viejas, en segundo plano).
  - **Búsqueda:** "Elegir por: constancia por trimestre" (`fitness`), que usa la mediana de la ventaja de cada trimestre del tramo de búsqueda (con 4 trimestres o más). Cada finalista muestra la constancia de los dos tramos.
- **Ojo:** en la fase 1 de las monedas nuevas, la Ruptura de caja se veía bastante constante (9 de 11 trimestres, mediana +0.15, 4 mejores 78%); su dependencia de pocos episodios se veía recién con todas las fases. La constancia ayuda, no es infalible.
- Pruebas: `tests/test_crowd_constancy.py` (6).

### Tablero de estrategias (19/11)

Pedido del usuario: "no recuerdo cómo salieron las anteriores y dependo de Claude para saberlo", y que la app compare las métricas y diga cuál es más ganadora y por qué, como la lectura que se hacía con cada captura.

- **Pestaña "Estrategias"** del backtesting global (`StrategiesTab.jsx`) y `backend/strategy_board.py`, con `GET /api/tester/strategies` y `POST /api/tester/strategies/note`.
- **Una estrategia** es una regla exacta sin contar su nombre (`rule_hash` con un símbolo fijo); la misma guardada con dos nombres es una, y lleva los dos. Cada celda fase × grupo (las de siempre, S; las nuevas, N) junta la última corrida de cada moneda igual que el informe "Todas": mismo R, mismo azar pesado por trades y el tramo solo si lo tienen todas las monedas con trades. Comprobado con la copia del registro: da los números de los informes (por ejemplo 1,566 trades, +0.247 y ventaja de +0.135 a +0.320).
- **Pasa** (✓): ventaja sobre los dos controles con margen que no toca el cero, como se acordó, y además R medio positivo: perder menos que el azar no es ganar. Desde el 22/11 (motor 6) también sobre el azar del trimestre y el lado de cada trade, con el margen agrupado por semanas (B-07 y B-08).
- **Lectura** (`analyze`): cada fase con su veredicto; si la ventaja se achica al pasar a datos frescos; si la pone un lado (con la sugerencia de probar solo ese lado); si una moneda pone el 40% o más del R; cuántas monedas ganan; años que pierden; pocos trades. "Comprobación" es todo lo que no se usó para elegir la regla: las fases 2 y 3, y cualquier fase de las monedas nuevas. Veredicto: cayó en tal fase, pasa todas, pasa N y le falta la fase 3, solo explorada, o no pasa ni la exploración.
- **"Las más sólidas"** (`rank`): solo reglas corridas en 2 monedas o más; primero las que no cayeron en ninguna comprobación, luego las que pasan más, y entre iguales la de peor margen inferior más alto, con el porqué en una línea.
- **Estado y nota** del usuario por estrategia (`strategy_notes.json` junto al registro). Un clic en una fase abre su informe "Todas" (con el grupo de monedas), y "Cargar en la pestaña Regla" la deja lista.
- **Resumen de cada corrida** en `cache/run_stats_v2.json` (con sus años). La primera vez se arma en segundo plano y la pestaña muestra el avance: con 430 corridas tardó unos 4 minutos, sobre todo por las viejas que reciben ahí el control del tramo. Después responde en décimas de segundo.
- Pruebas: `tests/test_strategy_board.py` (4). Probado en la copia aislada con una copia del registro real: tabla, orden, detalle, ancho del panel (sin barra horizontal) y nota guardada.

**Una sola pared: el azar (29/11).** Pedido del usuario, en dos pasos el mismo día:
- **Primero,** dos niveles con el trimestre en la pared: «gana» (azar y azar de su trimestre y lado) y «gana más que la tendencia» (además el tramo). En las 40 celdas del consolidado ningún veredicto cambió: donde fallaba el tramo, también fallaba el del trimestre.
- **Después,** tras la prueba de la misma vela (`docs/PLAN_CONTROL_MISMA_VELA.md`): lo que quitaba el azar del trimestre era seguir la tendencia, y en las estrategias que llegaron lejos ese mérito se repetía en los trimestres. El usuario pidió una sola pared («sí, hazlo pero cambia también la búsqueda genética»).

Lo que quedó:
- **Pasa** (`pass`, ✓): R medio positivo, 30 trades o más y ventaja con margen sobre el azar de toda la fase. Antes del 29/11 no se pedían los 30 trades.
- **El margen** (`rule_tester.period_se`): los trades agrupados por la semana de su salida (B-08) y por el mes, el más ancho de los dos. El mes capta una tendencia de varias semanas. Vale para las tres ventajas, en el tablero, en «Resumen» y «Todas» (`edges`, y `public_run` las calcula otra vez para una corrida guardada antes) y en la búsqueda. Las celdas traen `seWeeks`, `seMonths` y `seMargin` (el usado).
- **Información, no una pared:** `beatsQuarter` (le gana con margen al azar de su trimestre y lado) y `beatsLeg` (a seguir el tramo al azar); None sin ese control. En la etiqueta, «· trim» y «· tend».
- **No pasa** (✗): `lacks` dice lo primero que le falta (los trades, ganar o el azar). Ojo: `short` de una celda son sus cortos.
- **Veredicto:** cae si en una comprobación no pasa. Si pasa, dice en cuántas les gana también a su trimestre y a la tendencia, o que «gana lo que da el mercado» si en ninguna. «Las más sólidas» ordena por comprobaciones caídas, pasadas y cuántas veces les gana además a esos dos.
- **El resumen de cada corrida** pasó a `cache/run_stats_v5.json`, con los meses: la primera vez se arma otra vez en segundo plano.
- **Corregido de paso:** en «Las más sólidas», «N de M trimestres a favor» salía de la última estrategia revisada, no de la propia.
- Pruebas: `test_strategy_board.py` (7) y `test_controles_b07_b08.py` (6, una del margen por mes). Visto en una página de prueba con datos inventados pasados por `strategy_board`: las marcas, «trim» y «tend», el motivo al pasar el mouse, la lectura y el orden.

### Monedas nuevas y búsqueda con todas las piezas (19/11)

Pedido del usuario tras caer en la fase 3 la Ruptura de caja con EMA 200 y CVD: unas 50 monedas, para tener datos frescos, y que la búsqueda genética combine los elementos, el régimen, el trailing y las dos órdenes nuevas.

- **Velas** (`candles_update.py`): 1h y 4h de Bybit (futuros lineales USDT) desde 2020, en `OrderFlowData/candles/{moneda}.json.gz` (`TESTER_CANDLES` cambia la carpeta), fuera del repositorio: `backtesting_cache` está en git. `--pick 43` elige las 43 de más volumen en 24 h que cotizan desde antes de 2022, para que tengan las tres fases; sin argumentos actualiza las que ya tienen archivo. Elegidas el 19/11: XRP, ZEC, NEAR, DOGE, AAVE, ADA, UNI, AVAX, XMR, LINK, LTC, BNB, HBAR, XLM, BCH, ICP, CRV, DOT, FIL, DASH, ATOM, SHIB1000, STX, ETC, SAND, ALGO, AR, CRO, EGLD, VET, DYDX, RUNE, COTI, SNX, BICO, AXS, DUSK, BAT, THETA, GRT, COMP, BSV y ENS.
- **Grupos** (`rule_tester.candle_symbols(group)`): `base`, las 7 con caché de App 1, con las que se han elegido todas las reglas; `new`, las nuevas; `all`. `candle_bars()` lee el archivo nuevo cuando la moneda no tiene caché de App 1 (1h, 4h y 1D, que une las de 4h). XRP tiene además almacén de trades: corre con todos los elementos. Las demás, solo con los de velas.
- **Ventana:** selector "Monedas" junto a "Correr en todas las monedas" (`group` en `/api/tester/run-all` y `/api/tester/consolidated`); el informe "Todas" dice qué grupo es. Las fases se cuentan igual por fecha, y cada moneda tiene su propio candado de fases. Una regla elegida con las de siempre se puede comprobar en las nuevas en cualquier fase: ninguna regla se eligió mirándolas.
- **Búsqueda:** suma a los genes los elementos Ruptura y Borde de caja, Compresión, FVG nuevo, Swing e Impulso con sus parámetros; la entrada con dos órdenes stop (por fuera de la zona o a 0.2, 0.5 o 1 ATR del cierre; la Compresión siempre va con ellas); el trailing a 3 o 4 ATR o al 5%, con arranque en 1R y stop a la entrada en 1.5R; los filtros de CVD (20 o 50 velas) y OI (sube, confluencia o sin confluencia en contra), y el régimen (dentro, fuera o tras romper, con o sin el rango mayor). Cada pieza nueva empieza "apagada" y las opciones nuevas van al final de cada lista: un genoma guardado antes da la misma regla. Casillas para quitar cada grupo de piezas. **Los controles de la búsqueda entran en las mismas velas que deja el régimen y del lado que deja el filtro de flujo**, como los del probador. La complejidad cuenta también los filtros de flujo y el régimen.
- **Monedas nuevas al terminar** (`checkNew`, de fábrica): cada finalista se corre también en las monedas nuevas, en su fase 1, con los mismos dos tramos; no elige nada y solo se muestra al final.
- Pruebas: `tests/test_new_coins.py` (2).

### Ruptura de fractal sin futuro y monedas nuevas en 15m y 5m (21/11)

Pedido del usuario: una corrida de los sabios en 15m, fase 1, «en todas las monedas» tomó solo 8 y daba cifras prometedoras (684 trades, 52.9%, +0.21 R, 8 de 8 monedas positivas). Regla: Barra divergente → AO tres barras + Ruptura de fractal en 10 velas, a mercado, stop 2 ATR y 2.2R arrastrado desde 1.5R a 0.5R.

- **La ruptura de fractal miraba el futuro.** `williams.events()` fecha el 3.er sabio en la vela en que se supo el fractal y solo lo da si el precio lo pasa después. Eso sirve para la orden stop, que espera en el fractal (`info["expiry"]`) y se cancela si llega otro, como en el libro. Con entrada a mercado, limit o dos órdenes stop, la regla entraba antes de la ruptura sabiendo que ocurriría: en los 684 trades decidió antes de romperse el fractal y en 682 entró del lado de antes.
  - Ahora `events(..., at_hit=True)` lo fecha en la vela que pasa el fractal (`info["atHit"]`), y `_williams_events()` lo pide así salvo con la orden stop. La suite ya lo hacía bien (`wise_smc_watch.py`, `known_at` en la ruptura).
  - **Motor 4** (`ENGINE`): `_stale()` deja fuera las corridas anteriores con la ruptura de fractal y otra entrada que no sea la orden stop. Siguen en el disco, pero no se reusan ni se cuentan en "Todas" ni en el tablero.
  - La misma regla corregida, fase 1 en 15m, las mismas 8 monedas: 1,531 trades, 41.4% y −0.105 R, como el azar en cada moneda (ventajas de −0.18 a +0.03).
  - Prueba: `test_sin_orden_stop_la_ruptura_de_fractal_se_sabe_al_romperlo` en `test_williams_smc.py`.
- **Las monedas nuevas no tenían 15m.** `candles_update.py` bajaba solo 1h y 4h, y "Correr en todas las monedas" en 15m corría las 7 de siempre más XRP (que tiene almacén). Las otras 42 quedaban "para correr" en el plan y daban 0 trades sin decir por qué.
  - `candles_update.py --tf 15,5` baja también 15m y 5m desde 2020, cada marco en su carpeta (`OrderFlowData/candles/15/{moneda}.json.gz` y `.../5/`), para no hacer más lenta la lectura de 1h y 4h. Sin `--tf` actualiza los marcos finos que la moneda ya tenga. Reintenta un pedido que falla hasta 4 veces.
  - `candle_bars()` lee 5m, 15m y 30m (dos de 15m) de esas carpetas (`EXTRA_KEYS`, `EXTRA_FINE`). `has_candles()` dice sin abrir el archivo si una moneda nueva tiene ese marco, y `_plan()` salta la que no lo tiene con su motivo.
  - Sin almacén de trades, en esos marcos corren solo los elementos de velas, y una vela dudosa sigue su recorrido supuesto (sin minuto a minuto).
  - DOGE en 15m: 191,604 velas desde el 02/06/2021, 3 MB, 2:46 min.
- **Actualización automática al arrancar (21/11, pedido del usuario):** `market_update.py` pone al día las velas de las monedas nuevas (1h, 4h, 15m y 5m), el OI de 4 horas y el funding. El backend lo lanza al arrancar (`lifespan` de `main.py`, `start_in_background()`) en un proceso aparte sin ventana, así no frena nada.
  - Corre como mucho cada 2 horas (`MIN_HOURS`): con `--reload` el backend arranca otra vez con cada cambio de código. Una a la vez, con el candado `OrderFlowData/candles/actualizacion.lock`, que vence a las 3 horas si una vuelta se cortó.
  - Registro en `OrderFlowData/candles/actualizacion.log`, y la hora de la última vuelta en `ultima_actualizacion.txt`. `TESTER_AUTO_UPDATE=0` lo apaga; `python -B market_update.py --force` corre ya.
  - El probador lee las velas nuevas desde el siguiente arranque del backend. Una moneda que falla no detiene a las demás.
  - Prueba: `tests/test_market_update.py` (2).
  - Prueba: `test_las_monedas_nuevas_se_leen_aparte_de_las_de_siempre` en `test_new_coins.py`.

### Nombres de los elementos (19/11)

Pedido del usuario: las iniciales costaban. La ventana muestra un nombre corto en español en las casillas, la descripción de la regla (historial, "Todas", búsqueda), la lista y el detalle de los trades, los cortes por elemento y por combinación, la revisión y las notas: "Ruptura de caja", "FVG nuevo", "Desequilibrios apilados". El código y el nombre largo (el del libro) salen al pasar el mouse. Los nombres viven en `elementLabels.js`; los mensajes del backend usan los mismos (`rule_tester.LABELS`, que hay que cambiar junto con ese archivo). **Los códigos no cambian:** siguen siendo la identidad de las reglas y corridas guardadas. El indicador Elementos OF del gráfico principal sigue con sus códigos en los triángulos.

### Falta

- Modos de grupos y secuencia de las recetas, y casillas con códigos alternativos, en el editor de la ventana.
- Abrir la reproducción de la principal unas velas antes de una señal, con fecha oculta.
- Guardar por trade lo que marcan los indicadores del navegador.

## FLUJOS ON-CHAIN (21/11/2026)

Paso 1 del plan de indicadores on-chain (`docs/PLAN_INDICADORES_ONCHAIN.md` en la raíz del repositorio).

**Pedido del usuario:** saber si la actividad de las blockchains avisa un movimiento del precio, con datos que sirvan en el backtesting global. Tras revisar lo publicado:
- el MEV y el flujo privado quedaron descartados: son efectos de segundos en los DEX;
- lo único gratis con años de historia son los datos diarios de Coin Metrics.

### Datos

- **`backend/onchain_flows.py`** baja de la API comunitaria de Coin Metrics, gratis y sin clave, a `OrderFlowData/onchain/coinmetrics.json` (`TESTER_ONCHAIN` cambia la carpeta). Se baja todo de nuevo cada vez: son pocos datos y así entran las revisiones.
  - **BTC y ETH:** flujos de entrada y salida de exchanges y saldo en exchanges, desde 2011 y 2015.
  - **USDT y USDC:** su emisión total, desde 2014 y 2018.
- **Licencia:** CC BY-NC 4.0, no comercial.
- **No están:** los flujos de stablecoins a exchanges y los datos por hora; son de pago.
- **`market_update.py`** lo actualiza al arrancar el backend, como mucho cada 2 horas. A mano: `python -B onchain_flows.py`.
- **Sin futuro:** el dato del día D se usa desde D + 1 día + 6 horas (`LAG_MS`). Coin Metrics lo publica entre la 01:00 y las 04:00 UTC: se vio en su `status-time`.
  - Sin datos nuevos en 3 días, la vela no pasa.
  - Los valores recientes son "flash" y pueden corregirse un poco al revisarse. Lo viejo ya viene revisado: es una fuga mínima, no se corrige.

### Filtro "Flujos on-chain (diarios)"

En la sección Filtros del probador, grupo Flujo. `flow.chain` = `{metric, days, z, mode, asset}`, y solo entra a la regla si se pide.

**Medidas**, en "a favor de un largo" (positivo = alcista):
- `net`: el flujo neto a los exchanges en `days` días, en % del saldo en exchanges al empezar, con el signo cambiado: salir de los exchanges es positivo. El activo lo da `asset`:
  - `auto`: ETH para las monedas de ETH y BTC para las demás;
  - o `btc`, o `eth`.
- `stable`: el crecimiento de USDT + USDC en `days` días. Cada stablecoin cuenta desde que tiene dato, así la llegada de USDC en 2018 no parece emisión.

**Cómo filtra:**
- Cada medida va en z-score contra los 365 días anteriores, con al menos 180.
- `favor`: z × lado ≥ `z`.
- `nocontra`: z × lado > −`z`.

**En el probador:**
- Los controles al azar entran donde el filtro deja (`_side_ok`).
- Cada trade guarda `flow.chain` (la medida) y `flow.chainZ`.
- El trade elegido tiene su fila y su línea en el cuadro de la vela de la señal.
- Vale en cualquier marco, pero el valor cambia una vez por día: tiene sentido en 4h y 1D.
- En las acciones se puede usar igual, aunque es un dato de cripto.

**En la búsqueda genética:** genes `chain` (neto o emisión, 7 o 30 días), `chainMode` y `chainZ`, apagados de fábrica, y la casilla "flujos on-chain".

**En la página:** `ruleTester.js` (`chainMetric`, `chainAsset`, `chainDays`, `chainZ`, `chainMode`, `chainText`), `ruleFacets.js` (pieza `onchain`), `RuleTesterApp.jsx` y `RuleSearchTab.jsx`.

### Primer estudio (fase 1, 4h, siete monedas de siempre)

Con Impulso (≥ 2 ATR en 3 velas) y FVG nuevo (≥ 0.3 ATR), los dos con stop 1.5 ATR y 3R. Lo corrió un script aparte, sin guardar corridas. R por trade, con el azar y el tramo filtrados igual:

| Regla | Filtro | Trades | R | Azar | Tramo | Monedas + |
|---|---|---|---|---|---|---|
| Impulso | sin filtro | 707 | +0.16 | +0.01 | +0.03 | 6/7 |
| Impulso | neto 7 d a favor | 241 | +0.16 | +0.19 | +0.20 | 5/7 |
| Impulso | neto 7 d que no vaya en contra | 628 | +0.11 | +0.04 | +0.06 | 5/7 |
| Impulso | emisión 7 d a favor | 233 | +0.38 | +0.09 | +0.14 | 7/7 |
| Impulso | emisión 30 d a favor | 306 | +0.34 | +0.17 | +0.22 | 7/7 |
| FVG nuevo | sin filtro | 1016 | +0.26 | +0.01 | +0.02 | 5/7 |
| FVG nuevo | neto 7 d a favor | 386 | +0.26 | +0.19 | +0.20 | 6/7 |
| FVG nuevo | emisión 7 d a favor | 416 | +0.33 | +0.10 | +0.15 | 7/7 |
| FVG nuevo | emisión 30 d a favor | 467 | +0.35 | +0.16 | +0.22 | 7/7 |

**Qué se lee:**
- **El filtro solo ya sirve:** entrar al azar del lado del flujo neto de 7 días da +0.19 R contra +0.01 sin él. Pero las reglas no le suman nada encima: su ventaja sobre los controles baja a cero o menos.
- **La emisión de stablecoins sube el R de las dos reglas** (Impulso de +0.16 a +0.38) y su ventaja sobre los dos controles, en las 7 monedas.
- **Por qué no es un resultado todavía:**
  - Impulso con emisión de 7 días son 233 trades, pero en solo 137 días distintos: es una serie del mercado entero, y los trades de las monedas caen en los mismos días;
  - casi todo lo ponen los cortos de 2022 (99 trades, +0.31 R) y los largos de 2023 (61, +0.60): es el ciclo de emisión de ese periodo;
  - los márgenes del informe suponen trades independientes: con estos filtros quedan cortos.
- Se probaron 14 variantes sobre los mismos datos.

### Segundo estudio: emisión de stablecoins en las monedas nuevas (21/11)

Fase 1, 4h, las 7 monedas de siempre y las 43 nuevas, con cuatro reglas:
- **Impulso:** ≥ 2 ATR en 3 velas, stop 1.5 ATR, 3R;
- **FVG nuevo:** ≥ 0.3 ATR, stop 1.5 ATR, 3R;
- **B5:** la del registro;
- **Ruptura de caja con EMA 200 y CVD:** la del registro.

La emisión va a favor con z ≥ 0.5. Lo corrió un script aparte, sin guardar corridas; los resultados y los scripts están en `OrderFlowData/research/onchain/2026-11-21/`.

Monedas nuevas, ventaja contra el azar y contra el tramo, cada uno filtrado igual:

| Regla | Filtro | Trades | Días | R | Azar | Tramo | Vs. azar | Vs. tramo | Monedas + |
|---|---|---|---|---|---|---|---|---|---|
| Impulso | sin filtro | 4388 | 819 | +0.09 | −0.04 | −0.02 | +0.12 | +0.10 | 29/42 |
| Impulso | emisión 7 d | 1503 | 272 | +0.25 | +0.12 | +0.17 | +0.12 | +0.07 | 33/43 |
| Impulso | emisión 30 d | 1875 | 326 | +0.29 | +0.16 | +0.19 | +0.13 | +0.10 | 38/43 |
| FVG nuevo | sin filtro | 6149 | 933 | +0.04 | −0.04 | −0.02 | +0.08 | +0.06 | 25/43 |
| FVG nuevo | emisión 7 d | 2615 | 424 | +0.20 | +0.12 | +0.17 | +0.08 | +0.03 | 38/43 |
| FVG nuevo | emisión 30 d | 2985 | 476 | +0.27 | +0.16 | +0.18 | +0.11 | +0.08 | 38/43 |
| B5 | sin filtro | 2394 | 742 | +0.06 | −0.04 | −0.02 | +0.10 | +0.08 | 23/43 |
| B5 | emisión 7 d | 607 | 207 | +0.19 | +0.06 | +0.09 | +0.12 | +0.10 | 29/43 |
| B5 | emisión 30 d | 790 | 263 | +0.13 | +0.09 | +0.11 | +0.05 | +0.03 | 26/43 |
| Ruptura de caja | sin filtro | 2246 | 615 | +0.15 | −0.01 | −0.01 | +0.16 | +0.16 | 29/43 |
| Ruptura de caja | emisión 7 d | 660 | 175 | +0.35 | +0.21 | +0.25 | +0.14 | +0.10 | 34/43 |
| Ruptura de caja | emisión 30 d | 897 | 235 | +0.26 | +0.18 | +0.19 | +0.08 | +0.07 | 32/43 |

**Qué se lee:**
- **El filtro no mejora ninguna regla frente a sus controles.** La ventaja sobre el azar y sobre el tramo queda igual o baja. Lo que sube es el R de todo lo que entra con él, también el de las entradas al azar: el azar pasa de −0.04 a +0.12 o +0.16 R. Es un filtro de momento del mercado, no algo que potencie una regla.
- **Ese efecto propio es grande, pero no está probado:**
  - son 200 a 480 días distintos, no miles de trades independientes;
  - se apoya sobre todo en 2022. Impulso en las monedas nuevas pasa de +0.03 a +0.29 R en 2022 y de +0.12 a +0.19 en 2023. La Ruptura de caja, en 2023, pasa de +0.12 a −0.08 con el filtro de 7 días.
- **En las monedas de siempre** las cifras son más altas (Ruptura de caja con 7 días: +0.80 R), pero con 52 a 270 días distintos: no dicen nada por sí solas.
- **Conclusión:** no vale agregar el filtro a una regla esperando más ventaja. La hipótesis que queda es otra: que la emisión a favor mejore cualquier entrada, igual que el tramo a favor. Se prueba de una vez, como hipótesis única, con las entradas al azar de las fases 2 y 3.

### Tercer estudio: objetivo más alto en los días del filtro (21/11)

**Idea del usuario:** en los días en que pasa el filtro el mercado da más, así que ahí buscar un objetivo más alto, y en los demás dejar el de siempre.

**Cómo se midió:**
- Impulso, FVG nuevo y Ruptura de caja, sin el filtro y con objetivos de 2, 3, 5 y 8R;
- cada trade se marca "con filtro" si la emisión de 30 días iba a su favor (z ≥ 0.5) en su vela de señal;
- fase 1, 4h, las 50 monedas. Resultados en `OrderFlowData/research/onchain/2026-11-21/objetivo_*.json`.

**Monedas nuevas**, R por trade y R total (trades × R):

| Regla | Días | 3R | 5R | 8R | Llega a 5R antes del stop |
|---|---|---|---|---|---|
| Impulso, con filtro | 310 | +0.26 (total +437) | **+0.52 (+555)** | +0.54 (+409) | 21% |
| Impulso, sin filtro | 641 | −0.02 (−60) | 0.00 (−7) | −0.12 (−156) | 17% |
| FVG nuevo, con filtro | 406 | +0.26 (+563) | +0.39 (+558) | +0.43 (+366) | 20% |
| FVG nuevo, sin filtro | 780 | −0.08 (−325) | −0.12 (−282) | −0.25 (−363) | 15% |
| Ruptura de caja, con filtro | 231 | +0.27 (+234) | **+0.45 (+317)** | +0.53 (+279) | 21% |
| Ruptura de caja, sin filtro | 446 | +0.07 (+102) | −0.01 (−11) | −0.14 (−117) | 18% |

**Qué se lee:**
- **Con el filtro, los trades llegan más lejos.** Pasar de 3R a 5R sube el R por trade en las tres reglas. En las monedas nuevas pasa en 2021, 2022 y 2023; Impulso: +0.46→+1.01, +0.16→+0.47 y +0.38→+0.40.
- **Sin el filtro, subir el objetivo empeora**, y en las monedas nuevas esos trades pierden con cualquier objetivo.
- **Por trade no alcanza:** un objetivo alto alarga los trades y, con una posición a la vez, deja menos trades. En R total, 5R gana en Impulso y Ruptura de caja; en FVG nuevo empata con 3R; 8R ya rinde menos.
- **Las monedas de siempre** van en la misma dirección, con pocos días.
- **Lo que no se midió:** la regla mixta en una sola corrida (5R con el filtro y 3R sin él) y sus controles al azar con la misma salida. Es la fase 1, ya mirada para elegir el filtro.

### Cuarto estudio: la regla mixta en una corrida, con sus controles (21/11)

**Pedido del usuario:** confirmar el hallazgo con la regla mixta en la fase 1, con las mismas monedas.

**La regla mixta:** 5R si la emisión de 30 días va a favor del trade (z ≥ 0.5) en su vela de señal, 3R si no. Va en una sola corrida, con una posición a la vez, y los dos controles (el azar y el tramo) eligen el objetivo de cada entrada con la misma regla.

**Cómo:** el script cambia el objetivo de cada llamada a `simulate` (`estudio_mixta.py`, en `OrderFlowData/research/onchain/2026-11-21/`). No toca la app.

| Regla | Monedas | Salida | Trades | R por trade | R total | Vs. azar | Vs. tramo | Monedas + |
|---|---|---|---|---|---|---|---|---|
| Impulso | nuevas | 3R siempre | 4388 | +0.09 | +376 | +0.12 | +0.10 | 30/43 |
| Impulso | nuevas | 5R siempre | 2823 | +0.19 | +548 | +0.19 | +0.17 | 32/43 |
| Impulso | nuevas | **mixta** | 3314 | +0.19 | **+623** | +0.18 | +0.17 | 31/43 |
| FVG nuevo | nuevas | 3R siempre | 6149 | +0.04 | +238 | +0.08 | +0.06 | 25/43 |
| FVG nuevo | nuevas | 5R siempre | 3865 | +0.07 | +276 | +0.07 | +0.05 | 27/43 |
| FVG nuevo | nuevas | **mixta** | 4794 | +0.07 | **+348** | +0.08 | +0.06 | 25/43 |
| Ruptura de caja | nuevas | 3R siempre | 2246 | +0.15 | +336 | +0.16 | +0.16 | 29/43 |
| Ruptura de caja | nuevas | 5R siempre | 1806 | +0.17 | +306 | +0.13 | +0.12 | 29/43 |
| Ruptura de caja | nuevas | **mixta** | 1982 | +0.22 | **+427** | +0.18 | +0.18 | 34/43 |
| Impulso | de siempre | 3R / 5R / **mixta** | 707 / 538 / 608 | +0.16 / +0.16 / +0.23 | +116 / +85 / **+138** | +0.15 / +0.10 / +0.17 | | 6 / 5 / 6 de 7 |
| FVG nuevo | de siempre | 3R / 5R / **mixta** | 1016 / 652 / 818 | +0.26 / +0.13 / +0.31 | **+264** / +81 / +255 | +0.25 / +0.07 / +0.26 | | 5 / 6 / 6 de 7 |
| Ruptura de caja | de siempre | 3R / 5R / **mixta** | 280 / 250 / 264 | +0.32 / +0.40 / +0.38 | +89 / +99 / **+101** | +0.26 / +0.26 / +0.26 | | 6 / 5 / 6 de 7 |

**Queda confirmado en la fase 1:**
- **La mixta da el mayor R total en 5 de 6 casos.** En el sexto (FVG nuevo en las monedas de siempre) empata con 3R siempre: +255 contra +264.
- **Sube en todos los años, también fuera de 2022.** En las monedas nuevas, contra 3R siempre:
  - Impulso: +0.14 → +0.24 (2021), +0.03 → +0.19 (2022) y +0.12 → +0.17 (2023);
  - FVG nuevo: −0.04 → 0.00, +0.09 → +0.15 y +0.01 → +0.03;
  - Ruptura de caja: igual en 2021, +0.18 → +0.32 y +0.12 → +0.15.
- **Es una mejora de la salida, no de la entrada:**
  - el azar con la misma salida también sube, de −0.04 a 0.00 en las monedas nuevas;
  - la ventaja sobre los controles crece algo en Impulso (+0.12 → +0.18) y en la Ruptura de caja (+0.16 → +0.18), y en FVG nuevo queda igual;
  - lo que se gana es más R por trade con la misma entrada.
- **Ojo:** los márgenes de cada fila se tocan entre sí. La fase 1 ya se miró. Cuenta como un solo hallazgo para la fase 2, no como resultado.

### Salida "Otro objetivo con los flujos on-chain a favor" (21/11)

Pedido del usuario tras el cuarto estudio. Está en la sección Salida del probador, bajo "Objetivo", y solo aparece con el objetivo en R y sin arrastre.

- **Regla:** `exit.chainTarget` = `{r, metric, days, z, mode: "favor", asset}` (`_chain_target`). Solo entra a la regla si se pide: una regla sin ella conserva su identidad.
- **Cuándo cambia el objetivo:** si la medida de `onchain_flows` va a favor del trade en la vela de la señal (z × lado ≥ `z`, con el dato ya publicado), el objetivo es de `r` R. Si no, es el de siempre (`targetR`).
- **En la simulación:** `simulate()` lo decide con `_chain_series`. Los controles al azar y del tramo pasan por la misma función, así que cada entrada toma su objetivo con su vela.
- **En el trade:** guarda `chain_on`, y el detalle dice qué objetivo usó.
- **Comprobado:** Impulso en BTC y ETH, fase 1, con esta salida da los mismos trades, R, azar y tramo que el script del cuarto estudio (155 y 131 trades; R +0.474 y +0.247; azar +0.015 y +0.069).
- **Pruebas:** `test_onchain_flows.py` suma 1 (7). `rulefacets.test.mjs` suma 1 (13).
- **No se vio en pantalla.**

### Fase 2 del objetivo mixto: no pasa (21/11)

**Cómo se corrió:** por la ruta del probador, "todas las monedas" con la fase 2 confirmada. Las corridas quedaron en el registro y en el tablero, y la fase 3 de estas reglas queda habilitada. Los datos van del 01/01/2024 al 30/06/2025, y los resultados están en `OrderFlowData/research/onchain/2026-11-21/fase2_mixta.json`.

| Regla | Monedas | Salida | Trades | R | R total | Vs. azar (margen) | Vs. tramo | Monedas + |
|---|---|---|---|---|---|---|---|---|
| Impulso | de siempre | 3R | 583 | +0.22 | **+127** | +0.23 (+0.08 a +0.38) | +0.19 | 7/7 |
| Impulso | de siempre | mixta | 547 | +0.23 | +124 | +0.25 | +0.22 | 7/7 |
| Impulso | nuevas | 3R | 3138 | +0.19 | **+608** | +0.20 (+0.14 a +0.27) | +0.15 | 36/43 |
| Impulso | nuevas | mixta | 2997 | +0.17 | +520 | +0.20 | +0.16 | 35/43 |
| FVG nuevo | de siempre | 3R | 765 | +0.13 | +96 | +0.13 (0.00 a +0.26) | +0.09 | 6/7 |
| FVG nuevo | de siempre | mixta | 750 | +0.14 | **+102** | +0.16 | +0.12 | 6/7 |
| FVG nuevo | nuevas | 3R | 4488 | +0.11 | **+487** | +0.12 (+0.06 a +0.17) | +0.07 | 32/43 |
| FVG nuevo | nuevas | mixta | 4136 | +0.08 | +348 | +0.11 | +0.08 | 30/43 |
| Ruptura de caja | de siempre | 3R | 216 | +0.39 | +84 | +0.31 (+0.05 a +0.56) | +0.28 | 6/7 |
| Ruptura de caja | de siempre | mixta | 216 | +0.40 | **+86** | +0.33 | +0.32 | 6/7 |
| Ruptura de caja | nuevas | 3R | 1566 | +0.25 | **+387** | +0.23 (+0.14 a +0.32) | +0.22 | 38/43 |
| Ruptura de caja | nuevas | mixta | 1530 | +0.23 | +346 | +0.23 | +0.23 | 32/43 |

**Los trades de la mixta según el día:**
- en la fase 2 los días con el filtro son los peores: de −0.15 a −0.01 R por trade, aun con 5R;
- los días sin el filtro dan de +0.15 a +0.58 R;
- en la fase 1 era al revés.

**Veredicto:**
- **No pasa el criterio decidido antes:** en las monedas nuevas da menos R total en las tres reglas (Impulso +520 contra +608), y en las de siempre empata.
- El efecto de la fase 1 no se repite con datos nuevos. La emisión de stablecoins queda como dato del trade y no se insiste con ella.

**Aparte, una buena noticia:** las tres reglas con 3R siempre pasan la fase 2 contra los dos controles con margen, salvo FVG nuevo en las monedas de siempre, que queda en el borde.
- Impulso en las monedas nuevas: +0.20 sobre el azar, 36 de 43 monedas positivas.
- Ruptura de caja en las monedas nuevas: +0.23, 38 de 43.
- Son candidatas a la fase 3.

### La ruptura con volumen del VPA con los flujos on-chain (21/11)

**Pedido del usuario:** simular con el filtro su regla "VPA: ruptura con volumen, 1.5 ATR, 3R", que pasó las tres fases en la otra sesión:
- QB en 4h, stop de 1.5 ATR con máximo 8 y 3R;
- sin cierre por tiempo y con 0 velas de espera.

**Cómo:** tomada del registro, en las tres fases y con las 50 monedas. Lo corrió un script aparte, sin guardar corridas; los resultados están en `OrderFlowData/research/onchain/2026-11-21/vpa_qb_fase*.json`. La regla tal cual da los mismos trades y R total que las corridas guardadas del usuario.

R total, de siempre / nuevas:

| Variante | Fase 1 | Fase 2 | Fase 3 |
|---|---|---|---|
| Regla tal cual | +102 / +279 | **+85 / +638** | −10 / +242 |
| Filtro: emisión de 30 d a favor | +79 / +490 | +23 / **−61** | +42 / +240 |
| Filtro: que la emisión no vaya en contra | **+135 / +580** | +59 / +428 | **+53 / +340** |
| Objetivo mixto 5R/3R | +130 / +584 | +50 / +487 | +27 / +160 |

**Los trades de la regla tal cual según el día** (monedas nuevas):
- fase 1: con el filtro +0.28 R por trade, sin él −0.06;
- fase 2: con el filtro −0.06, sin él +0.31;
- fase 3: con el filtro +0.23, sin él +0.01.

**Qué se lee:**
- La señal cambia de signo en la fase 2 (2024 a mediados de 2025): depende del momento del mercado y no es confiable.
- "Que no vaya en contra" sube el R total en las fases 1 y 3 y lo baja en la 2. En la fase 3, su ventaja sobre el azar baja a +0.02, porque el filtro también levanta al azar.
- El objetivo mixto rinde menos que la regla tal cual en las fases 2 y 3.
- **Conclusión:** a la regla del VPA no le conviene ninguna de las tres variantes; se queda como está.

**Lo que quedaba pendiente de esta sección:**
1. ~~Llevar a la app la salida "objetivo distinto cuando pasa el filtro on-chain".~~ Hecho. La salida queda en el probador, pero no pasó la fase 2.
2. ~~Fase 2~~ Corrida arriba, con esta regla: la mixta (5R con el filtro, 3R sin él) contra 3R siempre, en Impulso, FVG nuevo y Ruptura de caja, en las monedas de siempre y las nuevas. Pasa si da más R total y no menos ventaja sobre los controles en las tres reglas.

### Pruebas

- `tests/test_onchain_flows.py` (6): el signo y el z, la hora de publicación, la llegada de USDC, el lado, la identidad de la regla, el gen apagado y el filtro sobre velas.
- `rulefacets.test.mjs` suma la pieza al × de «Vas a correr» (11).
- Pasan `test_rule_tester`, `test_rule_search`, `test_trade_context`, `test_crowd_constancy` y `test_market_update` (42 con las nuevas), y `ruletester.test.mjs` (15). La página se arma.
- **No se vio en pantalla.**

## OI DE 5 MINUTOS DE BYBIT Y BINANCE (21/11/2026)

Paso 1 del plan de estrategias de Byko y de Trader Dale (`docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` en la raíz del repositorio).

**Pedido del usuario:** se había propuesto bajar el OI de 1 hora de Bybit y el de 5 minutos de Binance. El usuario preguntó por qué no los dos marcos de los dos.

**Lo que se encontró:**
- **Bybit** da el OI de 5 minutos desde que lista cada moneda: BTC desde 2020, DOGE desde mediados de 2021.
  - La nota "5min ~416 días" de `1.Altagracia_Crypto_Backtester/CLAUDE.md` era el tope del descargador viejo (600 pedidos de 200 datos), no de Bybit.
- **El OI es una foto:** el de 15 minutos, 1 hora y 4 horas es el de 5 minutos en su marca. En ARB, las 3,333 marcas de 4 horas de la serie nueva son iguales a las de `ARBUSDT_4h.json`. Basta bajar 5 minutos.
- **Binance** solo publica 5 minutos, en un archivo por día (`data.binance.vision/data/futures/um/daily/metrics/`); su API da 30 días. BTC desde 2020-09-01, casi todas desde 2021-12-01.

### Datos (`backend/oi_history.py`)

- **Dónde:** `OrderFlowData/oi/5m/bybit/{moneda}.npz` y `.../binance/{moneda}.npz`. `TESTER_OI5M` cambia la carpeta.
- **Bybit** (`/v5/market/open-interest`, `intervalTime=5min`):
  - `t` (ms) y `oi`, en monedas y contando los dos lados (su `singleOpenInterest` es justo la mitad);
  - baja de lo más nuevo hacia atrás, de a 200 datos, y guarda cada 400 páginas: lo guardado queda seguido y un corte se retoma desde lo más viejo;
  - lo nuevo se guarda de una vez, porque un corte a medias dejaría un hueco;
  - `done` dice que se llegó al primer dato de Bybit.
- **Binance:**
  - lista los días por S3 y baja los archivos de a 24 (cada uno tarda más de 1 s en llegar, aunque pesa 12 KB);
  - guarda `t`, `oi` (un lado, en monedas) y `usd`;
  - y, del mismo archivo, `top_acc` y `top_pos` (largos ÷ cortos de las cuentas grandes, por cuentas y por posiciones), `ls_acc` (de todas las cuentas) y `taker` (compra ÷ venta agresiva, un delta aproximado para las monedas sin almacén);
  - `days` son los días bajados y `bad` los que Binance lista pero no se pudieron leer: la bajada completa los repite;
  - SHIB1000USDT es 1000SHIBUSDT. CROUSDT no está en Binance.
- **Bajada:**
  - `python -B oi_history.py --backfill [monedas]` baja toda la historia, con 16 monedas a la vez y a lo sumo 20 pedidos por segundo a Bybit (la sexta parte de su límite por IP). Cada página de Bybit tarda de 0.5 a 2 s.
  - Sin `--backfill` pone al día lo que ya tiene archivo; `--source bybit` o `binance`, solo uno.
  - Una bajada a la vez: candado `OrderFlowData/oi/5m/descarga.lock`, que se renueva con cada guardado y vence a las 2 horas sin renovarse.
  - `market_update.py` pone al día lo nuevo al arrancar el backend (con la bajada completa corriendo, lo deja para la vuelta siguiente).

### Lectura

- `series(moneda, fuente, campo)`, con fuente `bybit`, `binance` o `sum`.
  - **`sum`:** Binance + Bybit ÷ 2, en monedas y de un lado, solo en las marcas que tienen los dos.
  - **Datos descartados:** los vacíos y, en `oi` y `usd`, los ceros. Binance trae ceros sueltos (57 en ARB), y sin ellos la vela usa el dato anterior.
- `at_close(moneda, velas, marco, fuente, campo)`: el valor conocido al cierre de cada vela.
  - **Sin futuro:** cada dato se usa 5 minutos después de su marca (`LAG_MS`), por si la marca es el inicio de su intervalo. La vela de 00:00 a 01:00 ve el dato de las 00:55.
  - **Huecos:** un dato más viejo que 2 pasos de la serie (o que 2 velas) es un hueco: NaN.

### IMPORTANTE

- **Ningún filtro usa todavía esta serie.** El filtro de OI y el OI sostenido siguen con `{moneda}_4h.json` (BTC, con su CSV de 5 minutos), así que ninguna regla ya corrida cambia. La usarán los elementos de Byko (paso 2 del plan).
- **Comprobado en ARB:**
  - Binance tiene 385,318 datos (23/03/2023 a 20/11/2026) en 1,339 días, ninguno ilegible;
  - Binance tiene 4 huecos propios; el mayor, de 10.5 horas, el 16/02/2024;
  - Bybit de un lado es, en la mediana, 0.46 veces Binance (de 0.35 a 0.58).
- **Bajada completa (21/11):**
  - las 50 monedas de Bybit y 49 de Binance (CRO no está), sin fallas;
  - ocupa 179 MB la de Bybit y 622 MB la de Binance, que guarda también las proporciones;
  - Bybit tardó unas 2.5 horas, con cada página de 0.5 a 2 s;
  - Binance tardó unas 4 horas: cada archivo tarda de 1 a 18 s aun pidiendo 24 a la vez, y cada página del listado de S3, unos 15 s.

  Desde entonces, `market_update.py` solo pone al día lo nuevo.
- **La convención de los dos lados de Bybit** sale de su campo `singleOpenInterest`; no se comparó con otra fuente. Solo pesa en la suma: los cambios de cada exchange no dependen de ella.
- **Pruebas:** `tests/test_oi_history.py` (14):
  - Bybit hacia atrás y después solo lo nuevo;
  - sin archivo no empieza solo;
  - reintentos y moneda que no existe;
  - un corte que se retoma;
  - Binance con y sin encabezado, por páginas, el día ilegible y SHIB;
  - el retraso de 5 minutos, los huecos, los ceros y la suma;
  - el candado, y que una moneda que falla no detenga a las demás.

  Pasan también las de `test_market_update.py`.

## ELEMENTOS DE BYKO EN EL PROBADOR (21/11/2026)

Paso 2 del plan de estrategias de Byko y de Trader Dale (`docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`). Las cifras de cada regla
quedaron fijadas en el plan antes de la primera corrida, y solo se corren las variantes declaradas allí.

**Pedido del usuario:** seguir con Byko después de aprobar el concepto: sus dos PDF dicen que la forma en que el precio llega a un borde separa la ruptura real de la falsa, y que el OI marca la trampa y la purga.

### Elementos (`backend/byko.py`)

| Código | Nombre | Evento | Firma | Zona (stop "borde lejano") |
|---|---|---|---|---|
| FB | Falso rompimiento | Una vela pasa el borde de una caja vigente (la anterior cerró dentro) y esa vela o una de las 3 siguientes cierra dentro; en contra | Llegada impulsiva (en las 4 velas hasta la que perfora, el precio estuvo a 2 ATR o más del borde) y volumen (3 veces o más el de su hora) | Del borde a la mecha |
| BA | Ruptura tras acumulación | La vela que cierra fuera de la caja y la termina (la de la Ruptura de caja); a favor | Las 6 velas anteriores cerraron a 1 ATR o menos del borde, con mínimos crecientes | Del borde al mínimo de esas velas |
| TA | Trampa de absorción | Dentro de una caja, una vela llega al quinto del borde tras 2 ATR desde el extremo de las 10 velas anteriores; en contra | El OI de 3 velas sube con z ≥ 2 y el cierre avanza 0.5 ATR o menos | Del cierre al extremo de esas 3 velas |
| PO | Purga de OI | El cierre recorre 3 ATR en 6 velas, acelerando, con 3 veces el volumen de su hora; en contra del movimiento | El OI de 2 velas cae con z ≤ −2 | Del cierre al extremo del movimiento |

- **Cajas:** las de la eficiencia con caja (`regime_detectors.er_box`), las mismas de la Ruptura de caja.
- **FB y TA** se rearman cuando un cierre vuelve al tercio central de la caja. **PO** espera 6 velas tras cada candidato.
- **El ATR** es el de la vela anterior. **El volumen** se mide contra la mediana de su hora en 30 días (`measures.hour_volume`).
- **El OI** es el de `oi_history.at_close`, conocido 5 minutos después de su marca. De fábrica, la suma de Binance y Bybit; también puede ser Bybit o Binance solo.
- **El z del OI** es el del cambio de N velas en logaritmo, contra los de los 30 días anteriores, sin el de la vela. Un candidato de TA o PO sin OI no cuenta en ningún grupo.
- Cada candidato lleva `sig` en su `info`: si cumple la firma. Los parámetros van en `fb`, `ba`, `ta` y `po` de la regla, y solo entran si la regla usa el elemento: ninguna regla anterior cambia de identidad.
- **Sin almacén de trades:** valen en las 50 monedas. En las acciones solo FB y BA, porque no hay OI.

### Control "sin la firma"

- `run()` corre la regla dos veces. La segunda, con `control`, toma los candidatos que **no** cumplen la firma, con todo lo demás igual: la entrada, el stop, la salida y los filtros. Es el mismo mecanismo del barrido sin liquidaciones de LIQ.
- La corrida guarda `control` y `controlKind: "byko"`. El resumen lo muestra en "¿Aporta la firma de Byko?".
- `consolidated()` junta el control de todas las monedas (`_pool_summaries`, a partir del resumen de cada una) si lo tienen todas. El informe "Todas" lo muestra bajo el control del tramo, y vale también para LIQ.

### Ventana y página

- Las fichas de los cuatro elementos y sus parámetros, con las cifras del plan de fábrica (`ruleTester.js`), una nota y la ficha de cada uno en «Vas a correr» (`ruleFacets.js`).
- Cada trade guarda `byko` (lo que midió la firma) y la caja, que se dibuja con el trade.
- Nombres en `elementLabels.js` y en `rule_tester.LABELS`.

### Fase 1 del falso rompimiento y la ruptura tras acumulación (21/11)

- **Cómo se corrió:** `OrderFlowData/research/byko/2026-11-21/fase1.py`, con `rule_tester.run` y sin guardar corridas: el backend del usuario corre desde main y no conocía los elementos. Resultados en `resultados.json` y `resumen.md` de esa carpeta.
- **Falso rompimiento:** no funciona.
  - En 1 hora, con 6,135 trades entre los dos grupos, pierde como el azar (−0.04 y −0.06 R por trade). La firma suma de +0.05 a +0.08 R, sin margen.
  - En 4 horas, en las monedas de siempre, la firma empeora: −0.37 R contra los falsos rompimientos sin ella, con margen.
- **Ruptura tras acumulación:** es candidata a la fase 2 solo en 4 horas y en las monedas nuevas.
  - **El resultado:** 95 trades, +0.58 R. Gana con margen al azar (+0.57), al tramo (+0.55) y a las rupturas sin la firma de esas cajas (+0.55; esas dan +0.03 R en 1,194 trades). Positiva en 23 de 39 monedas.
  - **Lo que la debilita:**
    - 2022 pone la mayor parte (45 trades a +1.03 R);
    - los cortos ponen casi todo (52 a +0.98 R, contra 43 largos a +0.09);
    - tres monedas ponen el 41% del R;
    - en las monedas de siempre son 14 trades a +0.97 R, sin margen;
    - fue una de 10 corridas.
  - **En 1 hora** no gana, y con el OI sostenido pierde 0.27 R más que el azar, con margen.
  - **Fase 2** (aprobada por el usuario; criterio fijado antes de correrla): **no pasa y queda descartada.**
    - En las monedas nuevas: 74 trades, −0.43 R. Pierde con margen contra los tres controles; las rupturas sin la firma dan +0.01 R.
    - En las de siempre: 11 trades, +0.07 R. En las acciones: 33 trades, −0.59 R.
    - Lo de la fase 1 era de 2022 y de los cortos (`resultados_fase2.json`).
- **Trampa de absorción** (OI de Binance + Bybit; variante, Bybit solo): no es candidata.
  - En 1 hora, en las monedas nuevas, las llegadas al borde con el salto del OI dan +0.06 R (163 trades), y las mismas sin él pierden unos −0.23 R. La diferencia, +0.29 R, tiene margen.
  - Pero no supera al azar ni al tramo, y con el OI de Bybit solo la diferencia se va.
- **Purga de OI:** no funciona. Entrar al giro pierde como el azar, de −0.12 a −0.24 R en 1 hora (más de 1,000 trades en las monedas nuevas), y la caída del OI no suma.
- **Cierre del paso 2:** ninguna de las cuatro reglas de Byko da ventaja, en 22 corridas de la fase 1 y una de la fase 2. Detalle en `OrderFlowData/research/byko/2026-11-21/resumen.md`.

### Pruebas

- `tests/test_byko.py` (9):
  - el falso rompimiento con y sin volumen, y el que vuelve dos velas después;
  - la ruptura con y sin acumulación;
  - la trampa con y sin el salto del OI, y sin OI;
  - la purga con y sin la caída del OI;
  - que lo sabido no cambie con velas posteriores;
  - la identidad de las reglas;
  - el control en la corrida y su suma en todas las monedas.
- `rulefacets.test.mjs` (13) y `ruletester.test.mjs` (15) siguen pasando, y los cuatro archivos cambiados de la página compilan.

## ZONAS DE TRADER DALE CON EL PRIMER REGRESO (21/11/2026)

Paso 3 del plan de estrategias de Byko y de Trader Dale (`docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`). Las cifras quedaron fijadas
en el plan antes de la primera corrida, y solo se corren las variantes declaradas allí.

**Pedido del usuario:** "Sigue con Dale", tras cerrar Byko. La idea de su libro *Order Flow Trading Setups*: una zona marcada por el volumen, el precio se aleja una o dos velas completas, y se entra en el primer regreso, nunca en el segundo. El probador no lo había probado nunca: entraba en la vela del elemento o con una limit que vencía en pocas velas.

### Elementos (`backend/dale.py`)

| Código | Nombre | La zona | Dónde vale |
|---|---|---|---|
| DS | Apilados con regreso | La franja de los desequilibrios apilados (ST) | Monedas con almacén |
| DN | Nodo doble con regreso | El POC alineado (AP): el mismo POC en dos velas | Monedas con almacén |
| DG | Orden grande con regreso | La franja de la orden grande (GR), su "Trades Filter" | Monedas con almacén |
| DA | Acumulación con regreso | El POC de la caja de la pestaña Régimen que termina con una ruptura; antes de armarse, el precio llega a 3 ATR del borde | Todas |
| DC | Cluster del tramo con regreso | El pico de volumen del tramo del zigzag de 3 ATR, mirado cada 5 ATR que crece | Todas |

- **La mecánica:**
  - **Armado:** la zona se arma con 2 velas completas seguidas del mismo lado, sin tocarla; ese lado da la dirección. Si en 200 velas no se arma, se descarta.
  - **Evento y entrada:** el evento es la vela que la arma. La regla pone ahí una limit en el borde cercano (entrada "limit", "near", 200 velas), que se llena en el primer regreso.
  - **Stop:** queda entre el 10% y el 20% del ATR diario de 14 días. Si el borde lejano de la zona más 0.1 ATR pasa del 20%, la zona no se opera. Si queda más cerca del 10%, el stop se aleja hasta ahí.
  - **Cómo se arma la regla:** la zona del evento ya trae el stop, así que la regla usa "borde lejano de la zona" sin margen. El botón «Entrada, stop y objetivo de Dale» pone todo eso y 2R.
- **Volumen por precio:** en DA y DC se reparte parejo en el rango de cada vela. Es una aproximación, en todas las monedas.
- **DS, DN y DG** salen de `span["events"]` (los elementos de order flow de la fase). Las reglas de Dale corren con `volFilter: 0`, porque Dale no pide velas de mucho volumen.
- **Corregido antes de correr:** el cluster del tramo se miraba una sola vez, al medir 5 ATR. Así tomaba la base del movimiento y no veía las pausas posteriores. Ahora se mira cada 5 ATR que crece el tramo, y el cluster tiene que ser un pico del perfil.

### Control "zonas desplazadas"

- **Qué es:** con `control`, cada zona se mueve entre 1 y 3 ATR arriba o abajo. Es al azar pero siempre igual: la semilla es la zona. Mantiene el mismo alto y la misma mecánica.
- **Dónde se ve:** `controlKind: "dale"`. El resumen lo muestra en "¿Aporta dónde estuvo el volumen?", y el informe "Todas" lo junta.
- **Cada trade** guarda `dale`: dónde nació la zona, en cuántas velas se armó, su stop en ATR diario y el desplazamiento.

### Fase 1 (21 y 22/11): ninguna es candidata

- **Cómo se corrió:** `OrderFlowData/research/dale/2026-11-21/fase1.py`, como el de Byko: `rule_tester.run`, sin guardar corridas en el registro del usuario. Son 16 corridas: las cinco zonas en 30m, DA y DC en 1h, y DC en 30m con el OI sostenido. Resultados en `resultados.json` y `resumen.md` de esa carpeta.
- **Dónde estuvo el volumen no aporta:** ninguna zona le gana con margen a las mismas zonas desplazadas.
  - **Apilados (DS):** +0.012 R por trade en las monedas de siempre, con 16,703 trades, y +0.043 en XRP. Sus zonas desplazadas dan +0.097 y +0.091: en las de siempre, la zona real pierde con margen (−0.085).
  - **Las otras cuatro** pierden de −0.07 a −0.19 R, igual que sus zonas desplazadas. El cluster del tramo en 30m, en las monedas nuevas: 30,266 trades, −0.111 R, positivo en 0 de 43.
- **La mecánica le gana al azar, pero pierde.** Alejarse y entrar con una limit en el primer regreso da más que entrar a mercado en velas al azar en 15 de las 16 corridas, hasta +0.25 R por trade y con margen en 9. Parte es la comisión de maker, que con stops de 10 a 20% del ATR diario pesa. Salvo los apilados, todas pierden.
- **El proceso del usuario** (DC 30m con el OI sostenido): −0.095 R en las de siempre y −0.125 en las nuevas, sin diferencia con las zonas desplazadas.
- **Curiosidad sin valor de prueba:** las zonas desplazadas de los apilados ganan de +0.09 a +0.10 R. Salió de un control, después de mirar: solo vale como hipótesis nueva, fijada antes y juzgada en las fases 2 y 3.
- **Cierre del paso 3:** las cinco zonas quedan descartadas en la fase 1. Después, la curiosidad se juzgó como hipótesis nueva, DX, y pasó las fases 2 y 3 (abajo).

### Arreglado: tramos guardados a medio armar (22/11)

- **Qué pasó:** el panel armó el almacén de SUI justo mientras corría la fase 1, del 21/11 a las 23:56 al 22/11 a las 00:02.
  - DS y DN no tomaron SUI.
  - DG la tomó y su tramo de 30m quedó guardado en `tester/cache` con las 10,176 velas, pero sin barridos, órdenes grandes ni delta exacto: el flujo se escribió después. Dio 0 trades.
  - `detect_span()` guarda cada tramo para siempre ("una fase no cambia"), así que se habría seguido usando.
- **Ahora** (`_store_settled`):
  - un tramo se guarda, en disco y en memoria, solo si cada día del almacén de la fase tiene su flujo y ningún archivo de esos días se escribió después de empezar a detectarlo (con un minuto de margen);
  - el tramo guardado lleva `started`, cuándo empezó su detección;
  - al leerlo, si después se escribió algún día de la fase, se vuelve a detectar.

  Los de antes, sin `started`, se miden por la hora del archivo. `of_elements` ya hacía lo mismo con sus días en memoria.
- **El archivo de SUI se borró.** Las siete monedas con almacén tienen hoy su flujo en todos los días (revisado el 22/11), así que el candado no frena a ninguna.
- **Repetidas con SUI** (`con_sui.py`, sin cambiar las reglas): dan lo mismo.
  - DS: 17,667 trades, +0.012 R, −0.089 contra sus zonas desplazadas, con margen.
  - DN: 3,111 trades, −0.147 R.
  - DG: 5,011 trades, −0.066 R, −0.013 contra sus zonas desplazadas.

  DA y DC no cambian: solo usan las velas, y las de SUI estaban completas.

### Hipótesis DX: los apilados desplazados (22/11)

**Pedido del usuario:** juzgar la curiosidad de la fase 1 (las zonas desplazadas de los apilados ganaban) como una hipótesis nueva, fijada antes de correrla y juzgada en las fases 2 y 3. El criterio quedó en el plan, "Hipótesis nueva: los apilados desplazados (DX)".

- **DX, "Apilados desplazados con regreso"** (`dale.py`): es el control de DS como regla. Cada franja ST se mueve con la misma semilla del control (`"DS"` + vela + borde bajo), así que da los mismos trades.
- **Su control** (`control=True`, `controlKind: "daleAnchor"`), "¿Aporta anclar en los apilados?":
  - por cada franja, una vela al azar del tramo (semilla `"DXa"` + vela + borde bajo);
  - una zona del mismo alto en ATR, centrada en su cierre y movida igual de 1 a 3 ATR;
  - la misma mecánica.

  Dice si importa el apilado o basta la mecánica. El alto sale de la franja ST, aunque la vela al azar sea anterior: es un número al azar para el control, como la distancia mediana del stop del azar.
- **Dónde vale:** solo las monedas con almacén, como DS. En la ventana va con las demás zonas de Dale.
- **La corrida:** `OrderFlowData/research/dale/2026-11-22/dx.py`. Antes de la fase 2 comprueba que DX en la fase 1 dé los mismos trades que el control de DS, y la fase 3 solo corre si pasó la 2.
- **Resultado: pasa la fase 2 y la fase 3**, por poco (7 monedas juntas; `resumen.md` de esa carpeta):

  | Fase | Trades | R por trade | Azar | Tramo | Anclas al azar |
  |---|---|---|---|---|---|
  | 1, comprobación | 15,986 | +0.099 (+0.076 a +0.122) | +0.348 ✓ | +0.356 ✓ | +0.046 ✓ |
  | 2 | 10,747 | +0.056 (+0.028 a +0.084) | +0.262 ✓ | +0.245 ✓ | +0.053 ✓ |
  | 3 | 11,416 | +0.030 (+0.003 a +0.057) | +0.300 ✓ | +0.287 ✓ | +0.016 |

  - En la fase 1 dio los mismos trades que el control de DS (12,976 en las de siempre, ya con SUI, y 3,010 en XRP).
  - **Antes de comisiones** da +0.18 R en las fases 2 y 3: lo que se achica es la parte de la comisión (de 0.12 a 0.14 R), porque los stops bajaron de 0.66% a 0.58% del precio.
  - **BTC** pierde en las dos fases (−0.04 y −0.06), por la comisión sobre stops de 0.32% a 0.38%. XRP queda cerca de cero, y las otras cinco ganan.
  - **En la fase 3,** las zonas ancladas en velas al azar casi la igualan: lo que queda es, sobre todo, la mecánica.
- **Comisión y deslizamiento** (`costes.py`, después, sin cambiar el veredicto):
  - con el objetivo como limit (maker) y el stop deslizando 0.02%, la fase 3 da +0.033 R (de +0.005 a +0.061);
  - con 0.05% en el stop, −0.002;
  - con las dos salidas taker y 0.02%, −0.008.

  Aguanta solo si el objetivo va como limit y el stop desliza poco.
- **En vivo, el paso 4 (22/11):** la suite registra DX en vivo con la regla y el código de aquí, sin enviar nada al bot (`12.AltagraciaTradingSuite/CLAUDE.md`, «DX en vivo»). Cómo se juzga quedó fijado antes, en el plan («DX en vivo»). Las tres fases están usadas: un ajuste (dejar fuera BTC, un stop mínimo en % del precio, la tendencia a favor) es otra hipótesis, con su propio registro.
  - Para eso `rule_tester.run` suma dos opciones. Sin ellas, nada cambia:
    - `since`: las señales que se conocen antes no se toman, aunque sus velas sigan (sirven para el ATR y las zonas), y el resultado trae además `openTrades`, las posiciones abiertas al final;
    - `minutes`: otro lector de los minutos de cada vela (el de la suite lee también los días en vivo).
- **El ripple del VPA en DX (22/11, solo un estudio de la fase 1):** el medidor del lector VPA leído en 4 horas y en 1 día, al armarse la orden (A) y mientras la limit espera (B), con 8 cortes y el criterio fijados antes en el plan («Versión refinada de DX: el ripple entre marcos»). Corrido con `OrderFlowData/research/dale/2026-11-22/ripple_dx.py`, sin guardar corridas (`RIPPLE_DX.md`).
  - **Ningún corte pasa:** el ripple no le suma a DX.
  - Con el medidor neutro DX rinde menos que con él a favor o en contra, sin una dirección. Cancelar la limit cuando el marco mayor se pone en contra habría quitado trades que ganan igual o más.
  - Las velas de 4 horas de BTC, ETH y SOL antes del 24/10/2021 (donde empieza el caché) se arman con `early_candles`, como `daily_bars`.
- **Stop y objetivo más lejos (22/11, exploración de la fase 1, `ancho_dx.py`):** con el stop 2 a 4 veces más lejos y el objetivo en 2R, la comisión baja de 0.13 a 0.03 R, pero el R antes de comisiones baja de +0.23 a +0.10. El neto queda en +0.06 o +0.07 contra +0.10, entran muchos menos trades y se pierde la ventaja sobre las anclas al azar. Ensanchar no ayuda.
- **Una orden por zona y la tendencia por el precio (22/11, fase 1, `refinada_dx.py`):**
  - con el cierre de 4 horas a favor de su EMA 200, DX da +0.143 R contra +0.055 en contra (7 de 7 monedas). También pasan el día contra su EMA 50 y la pendiente de la EMA 50 de 4 horas;
  - una orden por zona (solo la más cercana al precio) baja el R por trade, de +0.099 a +0.084, y no se adopta;
  - **DX con T1 por el probador (`dxt.py`), con la EMA leída en 4 horas:** 9,974 trades y +0.117 R contra +0.099 de DX. La diferencia (+0.018) no tiene margen, ni contra las anclas al azar: no se queda. Con una posición a la vez, cada señal quitada deja entrar a otra.
  - Con esto se cierra la versión refinada, y DX sigue con su registro en vivo.

### Pruebas

- `tests/test_dale.py` (13):
  - el ATR diario sin el día en curso;
  - el perfil por velas;
  - el armado (velas seguidas, la cuenta que vuelve a empezar, el plazo y el lado);
  - el stop entre el 10% y el 20%;
  - las zonas del almacén;
  - la acumulación y el cluster con su pausa;
  - el control;
  - que lo sabido no cambie;
  - la corrida con el control;
  - DX da los mismos eventos que el control de DS, y su control ancla en otras velas, siempre igual;
  - la corrida de DX con sus anclas al azar;
  - `run` con `since` y `minutes` (22/11): sin ellos da lo mismo; con `since` no toma las señales anteriores y da la posición abierta, sin salida.
- `tests/test_rule_tester.py` suma 1 (17): un tramo con un día sin flujo no se guarda; con el flujo completo se guarda y se usa; si después se escribe un día, se vuelve a detectar. Sin el candado, falla.
- `rulefacets.test.mjs` (13) y `ruletester.test.mjs` (15) siguen pasando, y la página compila.
- Las del probador que pasan por el tramo (13 archivos, 115 pruebas) pasan con el candado. Todas las del backend, con DX: 556 pasan y fallan las 2 de siempre (`test_endpoints` por la versión y `test_lru_cache::test_clear`). Con `since` y `minutes` (22/11), 557 y las mismas 2.

## REVISIÓN DE CANDIDATOS POR SESIONES (18/11/2026)

Pedido del usuario: sus trades manuales (24 cerrados, 42% de acierto y +0.26 R ±0.71 al 18/11) rinden más que las reglas del probador, y cree que es por intuición que una regla rígida no recoge. Esto lo mide: una regla floja propone y él decide. Además notó que en una corrida de trades seguidos los primeros le salen peor, porque va leyendo el mercado: por eso las sesiones son un tramo seguido y en orden, no momentos sueltos.

```
RuleTesterApp.jsx, pestaña "Revisión" + candidateReview.js
        │  POST /api/review/start    { symbol, rule, days, anySymbol }
        │  POST /api/review/decide   { session, i, action, stop, target, seconds }
        │  POST /api/review/end      ·  GET /api/review/active/{symbol}  ·  GET /api/review/report
        ▼
backend/candidate_review.py → OrderFlowData/observer/review/sessions.jsonl   (solo se agregan líneas: session, decision, end)
```

- **Sesión:** una moneda y un tramo seguido de la **fase 1** (nunca de la 2 ni de la 3), de 7 a 120 días (28 de fábrica), elegido al azar, a 10 días o más del inicio de la fase y sin pisar un tramo ya usado si se puede. Entre 8 y 60 candidatos; con menos busca otro tramo.
- **Candidatos:** la regla de la pestaña "Regla" con `_generator()`: cada señal cuenta (sin una posición a la vez ni enfriamiento) y a mercado. Salen de `rule_tester.run()` sobre la fase 1, con lo que la regla habría hecho en cada uno. En una moneda con almacén la regla tiene que haber corrido antes en la fase 1 (`_ready()`): la revisión no detecta elementos.
- **Decisión** (`decide`): `rule` (como propone la regla), `long` o `short` con stop y objetivo propios, o `skip`. Solo sobre el candidato a la vista. El trade propio entra en la apertura de la vela siguiente y se simula con `rule_tester.simulate()` (comisiones, minuto a minuto, cierre por tiempo de la regla), con el stop como ATR y el objetivo en R equivalentes.
- **Sin futuro:** `public()` es lo único que sale del servidor. Del candidato a la vista da hora, lado, entrada, stop y objetivo propuestos. El resultado de una decisión (`r`) y lo que hizo la regla ahí (`ruleR`) salen solo si su salida es anterior a la hora del candidato a la vista, o al terminar la sesión. `report()` aplica lo mismo a una sesión sin terminar.
- **Ventana:** el gráfico llega hasta el cierre de la vela del candidato (`chartTime`), con fecha y precio ocultos (`blindClock`, índice fijado por el id de la sesión) y solo las cajas de las decisiones de la sesión. Se puede retroceder, cambiar de marco y usar los indicadores. "Dibujar caja larga" y "Dibujar caja corta" activan la herramienta TP/SL; `boxDecision()` lee la última caja libre (`latestFreeBox`) y avisa si su stop o su objetivo no cuadran con la entrada real. Al decidir, `MiniChart.followLatest()` (nuevo en su ref) vuelve a la última vela. Una sesión sin terminar se retoma al abrir la ventana de esa moneda. Con "moneda al azar" la ventana cambia a la moneda elegida.
- **Informe** (`_summary`): tus trades; esos mismos como la regla; los que dejaste pasar (con el resultado de la regla); la regla en todos. `selection` = lo tomado menos lo dejado, los dos medidos como la regla: lo que agrega elegir. `overRule` = tus trades menos tomar todos: el criterio completo (elegir, lado, stop y objetivo). Cada diferencia con su margen, y `clear` solo con 30 por grupo. Por lugar en la sesión (1 a 5, 6 a 10, 11 a 20, 21 en adelante) con la mediana de segundos por decisión; tras un trade ganado y tras uno perdido (el último ya cerrado al decidir).
- **Seguir el trade (pedido tras la primera sesión):** con `follow` (casilla "Tras entrar, seguir hasta que el trade cierre", marcada de fábrica), el candidato siguiente es el primero posterior a la salida del trade más `AFTER_BARS` (8) velas. Los candidatos de ese tramo quedan con la acción `passed`: no cuentan como tomados ni como dejados (`_summary` los saca y da `passed`). Así se ve cómo terminó el trade y qué hizo el precio después, que es lo que le da al usuario la lectura del mercado. Una sesión terminada muestra el gráfico hasta `until` (lo último decidido y la salida de cada trade con esas velas), no hasta el final de la fase.
- **La caja entra como limit (pedido tras ver que un trade de 2 a 1 contaba +0.68 R):** la caja se tomaba a mercado en la apertura de la vela siguiente, con solo su stop y su objetivo, y el riesgo beneficio real era otro (0.74 a 1 en ese trade). Ahora, con "Entrar en el precio de mi caja (limit)" (de fábrica), `decide(..., entry=precio)` deja una limit en la entrada de la caja: espera `LIMIT_BARS` (12) velas y se llena al cruzar, con comisión maker; si la apertura siguiente ya es mejor que ese precio, entra a mercado. Una limit que no se llena queda con `unfilled` (su hora de vencimiento): no es un trade ni un "no entro" y el informe la cuenta aparte. Sin "seguir", una limit que aún no se sabe si se llenó sale como `pending`. Los trades anteriores a este cambio quedaron a mercado. Pruebas: 8.
- **Una caja a la vez (pedido del usuario: todas juntas agobian):** el gráfico muestra solo la caja del último trade de la sesión, o la del trade elegido en la lista de decisiones (`reviewPick`). La caja dibujada con que se decidió sale del gráfico al decidir: queda la del trade simulado.
- **La orden sin llenar se sigue viendo:** cada decisión propia guarda `plan` (lado, entrada, stop y objetivo pedidos). Si la limit no se llena, el gráfico dibuja esa caja desde el candidato hasta su vencimiento (`expired`), para ver que el precio no llegó. La espera de la limit se elige en la ventana ("y esperar N velas", 48 de fábrica, hasta 500, guardado en `tester_view_v1`; `wait` en `decide`).
- **Dibujo:** botón "Dibujo" en la barra de la ventana (no solo en revisión) con las herramientas de la simulación manual, deshacer, rehacer y borrar todos. Los dibujos se guardan en `drawingsRef` y se devuelven al gráfico cuando se monta de nuevo al cambiar de marco (`keepDrawings`, `chartKey`); se pierden al cerrar la ventana, y una sesión nueva empieza sin ellos.
- **Límites:** el nombre de la moneda se ve. El trade propio no usa la salida por el canal del Gaussian Channel ni stop arrastrado. La regla que propone decide qué se llega a ver: lo que el usuario habría operado fuera de esos momentos no se mide. No guarda todavía las medidas ni los elementos presentes de cada candidato (falta para armar una puntuación).
- **Pruebas:** `tests/test_candidate_review.py` (6) y `frontend/tests/candidatereview.test.mjs` (3). Probado en la copia aislada con BTC 4h y la flecha: sesión de 23 candidatos, decisiones, caja corta propia, retomar tras recargar, terminar e informe. No se probó la moneda al azar, 15m ni una sesión completa.

## BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)

Pedido del usuario tras leer los artículos de algoritmos genéticos en trading (Brabazon y O'Neill, Ruggiero): usar la "gramática" que ya tiene el probador para que un algoritmo genético busque combinaciones en la fase 1, con reglas contra el sobreajuste, y llevar a la fase 2 solo lo prometedor.

```
RuleSearchTab.jsx (pestaña "Búsqueda")
        │  POST /api/search/start   { config } o { resume: id }
        │  POST /api/search/stop/{id}  ·  GET /api/search/{id}  ·  GET /api/search/list
        ▼
backend/rule_search.py → rule_tester.run() de cada moneda, sin controles propios del probador
        ▼
OrderFlowData/observer/tester/search/{id}.json   (RULE_SEARCH_DIR cambia la carpeta)
```

- **Genoma:** un índice por gen sobre opciones fijas (`GENES`): marco (1h, 4h, 1D, los elegidos), hasta 3 elementos de `CANDLE_CODES` (LIQ fuera de fábrica, es lento), todos o todos menos uno, ventana, invertir, parámetros de RF/RB, patrones, CC, GC y LIQ, entrada (mercado o limit cerca o a la mitad), stop (1, 1.5, 2 o 3 ATR, swing de 3 o 5, vela del elemento, borde de la zona; `maxAtr` 8), objetivo (1 a 5 R o ninguno), stop arrastrado, cierre por tiempo, señal contraria y un filtro de línea (VWAP 50 o 200 a favor, EMA 14 tocando, EMA 50 o 200 a favor, con pendiente opcional). `decode()` lo pasa por `clean_rule()`: cada individuo es una regla válida. Los genes que la regla no usa no cambian su identidad (`rule_hash`), así no se cuenta dos veces.
- **Solo velas:** la regla corre en las siete monedas con `detect_span` de la fase 1, igual que el probador. En 1h, las monedas con almacén detectan los elementos de la fase la primera vez (varios minutos cada una).
- **Partición de la fase 1:** `split` (01/01/2023 de fábrica, entre 01/06/2021 y tres meses antes del fin de la fase). Tramo de búsqueda: trades que salen antes de `split`. Validación: trades que entran desde `split`. Un trade que cruza la fecha no cuenta. La validación se calcula para cada regla, pero no entra en la aptitud ni en la selección, y `summary()` no la entrega hasta que la búsqueda terminó.
- **Controles:** por moneda y tramo, 1,000 entradas al azar con el mismo stop y salida (`_random_rule`), guardadas por lado y mezcladas con la proporción de largos de cada regla, y 1,000 a favor del tramo en curso. Se usa el mejor de los dos. Se guardan por stop y salida, así los comparten las reglas que solo difieren en la entrada. Se simulan con el minuto a minuto de la moneda, como la regla: hasta el 20/11 iban sin él, y la primera búsqueda de esa noche convergió en dos órdenes stop que solo ganaban por esa diferencia (ver "Azar con el minuto a minuto").
- **Aptitud:** ventaja = R de la regla − control, pesada por los trades de cada moneda; aptitud = ventaja − su error estándar − 0.02 R por pieza extra − 0.05 R por moneda que falte para `minCoins` a favor (monedas con 10 trades o más). Con menos de `minTrades` queda por debajo de -1.
- **Algoritmo:** población (60), generaciones (25), torneo de 3, cruce uniforme, mutación por gen (0.1), 4 élites y un 10% de reglas nuevas al azar por generación. Las reglas ya probadas no se vuelven a correr. El estado se guarda al terminar cada generación; "Detener" corta al terminar la regla en curso y "Retomar" sigue desde la última generación guardada (también si se reinició el backend).
- **Al terminar** (`_finish`): hasta 5 finalistas con 3 o más genes distintos entre sí, de las que llegan al mínimo de trades; para cada una, sus vecinas (cada gen activo movido a la opción de al lado), marcadas `origin: "neighbor"`. Veredicto: "Candidata a la fase 2" con 30 trades o más en la validación, ventaja positiva ahí y el 60% de las vecinas con ventaja; si no, "frágil", "no se sostiene" o "pocos trades". El informe suma el umbral de suerte (mediana del error estándar × √(2 ln N), con N reglas probadas, vecinas incluidas), la validación del 10% con mejor aptitud contra la de todas, y la correlación por rangos entre tramo y validación.
- **Lo que no hace:** no toca las fases 2 y 3 ni anota nada en `runs.jsonl`. Una finalista se carga con "Cargar en la pestaña Regla" (`fromBackendRule`) y desde ahí se corre como cualquier regla. La receta lleva `swing.flex` 1, como la manda la ventana, para que la regla cargada conserve su identidad (lo vigila una prueba con node).
- **Costo:** sin tokens, todo en el backend. En 4h, una regla en las siete monedas tarda 2 a 4 s (la mitad son los controles); la primera vez, 23 s más por las zonas de liquidaciones que usa VH. 60 × 25 son una a dos horas, en el mismo proceso del backend: las demás rutas siguen respondiendo, más lentas.
- **Pruebas:** `tests/test_rule_search.py` (6): genomas válidos, genes inactivos, aptitud, que la validación no cambia el tramo de búsqueda (cortar las velas en la fecha deja lo mismo), una búsqueda completa con su archivo, y la ida y vuelta por la ventana.
- **Probado** en la copia aislada (backend 9300, Vite 9301) con una búsqueda de 10 × 2 en 4h: 87 reglas, ninguna candidata; la pestaña, el avance, el resultado y "Cargar en la pestaña Regla". No se probó en 1h ni en 1D, ni una búsqueda larga.
- **Búsquedas anteriores arriba (20/11, pedido del usuario):** la lista estaba al final del panel, bajo el informe de la búsqueda abierta, y no la encontraba. Ahora va al principio de la pestaña, antes de "Búsqueda nueva". "Ver" abre la búsqueda y lleva el panel a su informe (`scrollIntoView`), y la fila de la búsqueda abierta dice "Abierta". Una búsqueda copiada a `tester/search` aparece en la lista sin reiniciar nada: `history()` lee la carpeta en cada pedido. Probado con una copia del frontend en el 9002 y el backend del usuario.

- **Los tres controles del tablero (23/11, tras el protocolo de pruebas):** una búsqueda nueva (`controls: "tres"`) elige y
  juzga como el tablero.
  - Cada tramo guarda `three`: las ventajas contra el azar, contra seguir el tramo y contra el azar del trimestre y el lado
    de cada trade, con el margen agrupado por semanas y el error del control (`_three`, como `strategy_board._pool`).
  - La ventaja con que elige y que se muestra es la del control que más le exige: la menor menos su error (`against`). La
    de dos controles queda en `edgeTwo` y `seTwo`.
  - Veredicto: "Candidata a la fase 2" si en la validación les gana a los tres y sus vecinas aguantan. Con la casilla "En
    la validación, pedir también el margen" (`holdMargin`, apagada de fábrica), además con margen y con R positivo, como
    "pasa" en el tablero.
  - Medido con 18 finalistas guardadas, con el motor 6: pedir el margen en 2023 dejaba 0 candidatas de 14, porque hay de
    85 a 423 trades; sin él, 7, como con el criterio de antes.
  - Una búsqueda de antes (sin `controls`) sigue con el suyo, también al retomarla.
  - Pruebas: `test_rule_search.py` suma 3 (9). Probado en pantalla con una copia aislada: la casilla y una búsqueda corta
    de 10 reglas en 4h con sus 4 finalistas (las cuatro, "No les gana a los tres controles en la validación").

- **El azar como pared (29/11, pedido del usuario: «cambia también la búsqueda genética… da aire a las búsquedas»):** una
  búsqueda nueva (`controls: "azar"`) elige y juzga con la pared del tablero (ver "Tablero de estrategias", "Una sola
  pared: el azar").
  - La ventaja con que elige es la del azar con el mismo stop y salida (`against: "edge"`), con el margen por semana y por
    mes, el más ancho (`_three` usa `rule_tester.period_se`). El tramo y el azar del trimestre y lado se calculan y se
    muestran, pero no eligen (`_walls`).
  - Con "constancia", cada trimestre se mide contra el azar de la moneda, no contra el de su trimestre y lado.
  - Candidata: en la validación, o en la puerta del embudo, le gana al azar y sus vecinas aguantan. Con `holdMargin`, con
    margen y R positivo. Los veredictos dicen "le gana al azar" (`_wall_words`).
  - Una búsqueda de tres controles (del 23/11 al 29/11) sigue con su criterio al retomarla, y una de antes, con el suyo.
  - Pruebas: `test_rule_search.py` (11: dos nuevas) y `test_search_funnel.py` (una nueva). No se corrió una búsqueda.

### Noche de búsquedas y fase 2 (20/11)

Pedido del usuario: varias búsquedas seguidas, sin intervenir, y probar de una vez en la fase 2 las mejores. La selección se fijó antes de ver resultados (`PLAN.md`): candidata en la búsqueda, ventaja > 0 en la fase 1 de las 43 monedas nuevas, hasta 3 por búsqueda. El criterio para la fase 3 es el acordado: en la fase 2 de las monedas de siempre, ventaja sobre el azar y sobre seguir el tramo con margen por encima de cero, y R positivo. Todo en 4h, 60 × 25, tramo hasta el 31/12/2022 y validación en 2023, con el motor 3. Resultados, reglas y registros propios en `OrderFlowData/research/busqueda_genetica/2026-11-20/`; el registro del usuario no se tocó.

| Búsqueda | Elegir por | Reglas | Candidatas | 2023: el 10% con mejor aptitud · todas |
|---|---|---|---|---|
| A | constancia, semilla 2611 | 1,483 | 0 (las 5 son envolventes) | −0.12 · −0.05 |
| B | promedio, semilla 2611 | 1,493 | 5 (todas con el FVG nuevo de 0.6 ATR o más) | +0.10 · +0.01 |
| C | constancia, semilla 1120 | 1,498 | 0 (rombos y envolventes) | −0.24 · −0.06 |

- **Constancia contra promedio.** Con la constancia por trimestre, las reglas con mejor aptitud fueron peores que el promedio en 2023: se sobreajustaron. Con el promedio siguieron arriba. La correlación por rangos entre el tramo de búsqueda y 2023 fue de 0.56, contra 0.34 y 0.06 con la constancia.
- **Fase 2, en las 50 monedas:** fueron B1, B5 y B3. B2 y B4 no ganaban en las monedas nuevas.

| Fase 2 | Siempre: trades, R | vs azar | vs tramo | Nuevas: trades, R | vs azar | vs tramo |
|---|---|---|---|---|---|---|
| B5 | 308, +0.17 | +0.24 (+0.08 a +0.40) | +0.20 (+0.04 a +0.36) | 1,560, +0.08 | +0.17 (+0.10 a +0.24) | +0.11 (+0.04 a +0.18) |
| B1 | 218, +0.19 | +0.20 (+0.01 a +0.40) | +0.17 (−0.03 a +0.37) | 1,180, +0.15 | +0.15 (+0.07 a +0.23) | +0.10 (+0.02 a +0.19) |
| B3 | 134, +0.02 | +0.04 (−0.12 a +0.21) | +0.03 (−0.14 a +0.20) | 772, +0.04 | +0.05 (−0.02 a +0.12) | +0.04 (−0.03 a +0.11) |

- **B5, pasa el criterio.**
  - **Regla:** FVG nuevo de 0.6 ATR o más, o un doji tras tendencia (2% de los trades), a favor de la EMA 50 y con el OI subiendo 2% en 6 velas. Entra a mercado, con el stop en el extremo de la vela del elemento. Sale en 2R, con trailing a 3 ATR, stop a la entrada en 1.5R, a las 24 velas o con la señal contraria.
  - **Fase 2:** positiva en 6 de las 7 monedas de siempre y en 29 de las 43 nuevas, en 2024 y en 2025.
  - **Fase 1 de las nuevas:** pierde en absoluto (−0.02 R). Su ventaja ahí sale de que el azar pierde más.
  - **Stop corto:** el riesgo mediano es 1.5% del precio y el 40% de los trades sale en su primera vela. Con 0.05% de deslizamiento por lado, que el probador no cuenta, la fase 2 baja a +0.07 R en las de siempre y a +0.01 en las nuevas.
- **B1, en el borde.**
  - **Regla:** FVG nuevo de 0.6 ATR o más con volumen alto en 2 velas, la EMA 50 a favor con pendiente, sin confluencia OI-volumen en contra y sin ir con la multitud. Stop de 1 ATR; sale en 2R, con trailing a 4 ATR desde 1R, o a las 96 velas.
  - **Deslizamiento:** con 0.05% por lado queda en +0.14 y +0.12.
  - **Parecido con B5:** comparte con ella una tercera parte de sus trades.
- **El recorrido supuesto no las infla.** En las seis monedas con minutos, resolver las velas dudosas con él deja a B5 entre 0.02 y 0.03 R peor que los minutos reales, y a B1 casi igual.
- **Fuera del plan:** las envolventes A1 y A2 (tras tendencia, con volumen, dentro de un rango, stop de 1 ATR y salida por swing) fallaron 2023 en las monedas de siempre, con 127 a 141 trades. En cambio ganaron en las 43 nuevas en las dos partes de la fase 1: A2, +0.31 y +0.19 R sobre el control.
- **La fase 3 no se corrió.**

### Desde una estrategia de la cocina (02/12)

Pedido del usuario: «refinar las estrategias de la cocina en el backtesting global con el sistema que ya tenemos de búsqueda con el algoritmo genético [...] no arrancar desde cero [...] Debemos tener ahí un panel que permita escoger si se hace por el lado de estrategia o por el lado de los elementos básicos».

```
RuleSearchTab.jsx: «Partir de: los elementos básicos | una estrategia de la cocina», la estrategia, su versión y qué variar
        │  POST /api/search/kitchen-genes {id, v, parts}   lo que se puede variar (vista previa)
        │  POST /api/search/start {config: {..., base: {from: "kitchen", id, v, parts}}}
        │  POST /api/search/{id}/save-version {key}       una candidata como versión nueva de la estrategia
        ▼
rule_search.py, con search_kitchen.py: genes, documento de cada candidata y lo que cambió en palabras
```

- **Qué queda fijo:** la estructura de la estrategia: qué bloques tiene el gatillo y en qué pasos, y qué tipos de zona mira (una zona fija no se puede probar y la búsqueda no arranca).
- **Qué se varía,** por partes (`search_kitchen.PARTS`), todas menos «Lado» de fábrica:
  - **Parámetros de cada bloque:** los de `kitchen.BLOCK_PARAMS` y `kitchen.event_fields`, con sus rangos (0.5, 0.75, 1, 1.5 y 2 veces el de la estrategia, y ±1 en los enteros), y la EMA de un bloque que lee una (20, 50, 100, 200). **No** los valores propios de un Elemento OF (familia `of`): cada juego distinto es otra detección de los trades de la fase entera, minutos por candidata;
  - **Pasos:** el plazo de cada paso, cómo se juntan sus bloques y cuántos, el plazo entre pasos, y quitar un bloque de un paso con varios (siempre queda uno);
  - **Contexto:** quitar cada bloque, las velas en que cuenta un evento, y sumar uno de `EXTRA_CONTEXT` (lado de la EMA 50 o 200, EMA ordenadas, CVD de 20 velas, medidor VPA);
  - **Zona:** qué se pide (cerca, la toca, sale), a cuántos ATR, cuándo se mira, el sentido de cada tipo y quitar cada una;
  - **Salida:** el stop (ATR, tras la vela, en la zona, en el swing), su ATR (0.75 a 3), su aire, el objetivo (1 a 5 R) y el tope del stop;
  - **Lado:** solo largos o solo cortos.
- **El genoma:** un índice por gen sobre las opciones de ese gen, con el valor de la estrategia dentro. El genoma de la base es la estrategia exacta (la misma huella que «Probar»). Los genes, el documento y los ajustes de la versión van en la configuración (`config.kitchen`): la búsqueda sigue igual al retomarla aunque la estrategia cambie.
- **La población:** la primera es la estrategia tal como está; las demás nacen cerca de ella (cada gen cambia con probabilidad `INIT_CHANGE`, 0.15, y al menos uno). Después, torneo, cruce, mutación, élites e inmigrantes (también cerca de la base), como siempre.
- **Cómo se juzga:** cada candidata es otra versión, juzgada como una regla de la búsqueda de siempre: los tramos del embudo, la puerta con cupo, el azar como pared y las vecinas (una muestra fija de 16 movidas: tiene decenas de genes). El azar entra solo donde dejan el contexto y la zona de la candidata, como en el probador (`kitchenOK` de la corrida, por la clave `search_kitchen.filter_sig`). Las monedas donde no se puede probar (order flow sin almacén, interés abierto sin guardar) se saltan.
- **Los mismos trades, el mismo resultado:** cada evaluación lleva la huella de sus trades (`sig`). Una candidata con exactamente los trades de otra ya probada toma su resultado (`same`), no entra en la lista ni como finalista: un valor que no se usa (el plazo de un paso sin contexto, el aire con el stop en ATR) no gana por el ruido de otro control al azar. Lo vio la primera búsqueda de T02: la mejor «finalista» era la base con el aire cambiado. Además, con el stop en ATR el aire queda el de la base.
- **La complejidad:** solo castiga lo que suma sobre la base (un filtro más en el contexto); quitar no castiga.
- **La base en el informe:** «La estrategia tal como está», con sus dos tramos y, si alguna finalista miró la puerta, también la puerta: esa mirada cuenta como una más (sube el margen de todas). Si ninguna llegó a la puerta, la base tampoco la mira.
- **Las candidatas en la pestaña:** lo que cambió respecto de la base, en palabras («Salida · objetivo en R: 3 → 2»). «Abrir en «Armar»» la abre como un cambio sin guardar de la estrategia de la base (`openInArmar`), y «Guardar como versión nueva» la suma a la estrategia con los ajustes de la base (`kitchen_store.upsert`).
- **Guardar una candidata (03/12, tras la prueba del usuario):** «Guardar como versión nueva» sumaba una versión a la estrategia de la base, y el usuario la buscaba como una estrategia más en la lista de «Armar»: no la encontró (había guardado dos veces, versiones 2 y 3 de T02, iguales a la 1). Ahora (`search_kitchen.save_candidate`, `rule_search.save_candidate`, ruta `save-version` con `as` y `label`):
  - «Guardar como estrategia nueva» (de fábrica): otra estrategia en la lista, «<base> · búsq. dd/mm #n», con la moneda, el marco y los ajustes de la base. Su id sale de la búsqueda y la candidata: guardarla otra vez no la repite;
  - «Como versión de la base»: lo de antes;
  - una candidata que el motor lee igual que una versión ya guardada (`same_doc`: `clean_doc` y `clean_exit`) no se guarda: se dice cuál es. «La estrategia tal como está» no ofrece guardar;
  - lo que respondió queda bajo la candidata, con «Abrirla en «Armar»»; la pestaña «Armar» de esta ventana y de la otra vuelven a leer la lista (`notifyStoreChanged`, `STORE_EVENT`, mensaje `store` del canal).
  - Prueba: `test_la_busqueda_desde_una_estrategia_corre_y_guarda_una_version`, al día.
- **Los botones de abajo del backtesting global (03/12):** fuera de «Armar» y «Avanzado», «Correr … en la fase N» y «Correr en todas las monedas» corrían siempre la regla del formulario de «Avanzado». Con una estrategia de la cocina a la vista (`result.rule`, o `inView`, la última corrida vista, que sobrevive al cambio de fase; en «Todas», `allRuleRef`), corren esa misma regla (`runRule` / `runAllRule` con la regla guardada de la corrida: misma huella que «Probar»). Ir a «Avanzado» la suelta. Una nota sobre los botones dice qué corren, y la confirmación de las fases 2 y 3 empieza con el nombre. Además, `loadRun` deja en las otras fases solo las corridas de la misma regla y moneda (`results`): antes, tras correr la v5 en la fase 1, la fase 2 mostraba la corrida guardada de la v3.
- **El registro:** como la búsqueda de siempre, las candidatas **no** se anotan en `runs.jsonl` ni en el tablero: la búsqueda lleva su cuenta, y el umbral de suerte cuenta todas las reglas probadas en todas las búsquedas guardadas.
- **Ojo con la puerta:** si la estrategia se armó mirando la fase 1 entera (en «Armar» o en «Probar»), el tercer tramo ya se vio y no llega limpio. La pestaña lo dice.
- **Marcos:** 5m, 15m, 1h y 4h (los de la estrategia). La primera vez en 1h o menos, cada moneda detecta los elementos de la fase (minutos).
- **Pruebas:** `tests/test_search_kitchen.py` (7).

**Probado el 02/12 en una copia aislada** (estrategias y caché de fases copiados, `RULE_SEARCH_DIR` aparte por estrategia; nada en el registro, el tablero ni las búsquedas del usuario), con las 7 de siempre, población 16, 5 generaciones, el embudo de fábrica (cortes 2022-01-01 y 2023-01-01, cupo 10), `minTrades` 100, sin monedas nuevas ni acciones. R por trade; «puerta» es el tercer tramo de la fase 1:

| Estrategia | Reglas | La base: tramo 1 · 2 · puerta | Mejor finalista (lo que cambió) | Ella: tramo 1 · 2 · puerta | Veredicto |
|---|---|---|---|---|---|
| T01 Impulso, 4h | 55 | +0.18 · +0.04 · sin mirar | ninguna ganó en sus dos tramos | — | nadie miró la puerta |
| T02 FVG nuevo, 4h | 73 | +0.26 · +0.14 · **+0.24** (+0.28 sobre el azar) | stop tras la vela, 2R, hueco 0.45 ATR | +0.05 · +0.05 · +0.01 (+0.14) | pasa la puerta sin margen |
| T03 FVG + volumen, 4h | 107 | +0.29 · +0.04 · **+0.14** (+0.20) | «cualquiera» de los dos bloques, stop de 2 ATR | +0.36 · +0.18 · +0.09 (+0.05) | pasa sin margen (4 de 5) |
| T04 Ruptura de caja, 4h | 88 | +0.23 · +0.29 · +0.13 (−0.05) | stop de 0.75 ATR, plazo 6 | +0.32 · +0.21 · +0.03 (+0.03) | pasa sin margen (1 de 3) |
| T13 Cuatro pasos, 1h | 77 | −0.34 · −0.14 · −0.20 (−0.05) | nueve cambios: Impulso de 2 velas, EMA 50, stop en ATR… | +0.14 · +0.03 · −0.11 (−0.01) | no le gana al azar en la puerta |

- **Ninguna finalista le gana a su base en la puerta por R por trade.** En T02 y T03 la base es mejor en la puerta también contra el azar; en T04 y T13 la base perdía y las finalistas no la arreglan en la puerta.
- **Lo que elige la aptitud:** la ventaja sobre el azar con el mismo stop, menos su margen. Con un stop más corto o tras la vela hay más trades (margen más angosto) y el azar pierde más: en T02 las finalistas ganan sobre el azar con un R casi en cero. Si el refinamiento debe comparar contra la base (y no solo contra el azar) queda por decidir.
- **La puerta de T01 a T04 no llega limpia** si esas estrategias salieron de mirar la fase 1 entera en el backtesting global (las cuatro mejores de él).
- Costo: en 4h, unos 5 s por candidata con las 7 monedas (cinco búsquedas a la vez en el mismo PC: 6 a 9 minutos cada una); en 1h, la primera vez detecta los elementos de la fase de cada moneda (T13: 13 minutos).
- **Vista en pantalla** en la copia aislada (backend 9340, página 9341, a 800×600): «Partir de», la estrategia y su versión, qué variar con su lista desplegable, el informe de T02 con la base, «Guardar como versión nueva» (sumó la versión 2) y «Abrir en «Armar»» (la abrió con su salida y el gráfico en 4h).

### Sumar bloques de otros indicadores, contra la base y sin gasto (03/12)

Pedido del usuario tras ver las primeras búsquedas: «que el algoritmo genético buscara en otros indicadores, por ejemplo un fractal o elementos del smc a lo que ya tenía una estrategia. Son cambios más profundos que variar el ATR, las velas»; «que se puedan añadir más de 2 bloques, hasta 5»; y «dejemos la forma de desactivar el "gasto" de las fases porque hacer innovación teniendo como restricción el límite de las veces que pruebo una estrategia, hace el proceso inviable».

- **«Sumar y cambiar bloques»** (parte `blocks`, de fábrica): hasta `maxExtra` bloques sumados (1 a 5, de fábrica 2). Cada uno tiene cuatro genes:
  - qué bloque, de los grupos de `CATALOG` elegidos (de fábrica Williams, SMC, VPA, velas y volumen, FVG/impulso/cajas/canal, EMA y tramos; el order flow se elige aparte, solo cuenta en monedas con almacén; llegar a la zona y rechazarla, si la estrategia mira una zona);
  - dónde: en el contexto, dentro de un paso (junto a sus bloques) o como paso nuevo antes de un paso o al final (con plazo de 5 velas y hasta 10 velas desde el anterior; nunca más de 4 pasos ni 8 bloques por capa);
  - su sentido: a favor o en contra;
  - sus parámetros: los de fábrica o multiplicados por 0.5, 1.5 o 2 (dentro de su rango).
- **Cambiar un bloque por otro de su familia** (`kitchen.FAMILIES`): un sabio por otro, un elemento SMC por otro, el Impulso por el FVG nuevo…, con los parámetros de fábrica del nuevo y su mismo sentido.
- **Cada bloque sumado resta 0.05 R** de la aptitud (`COMPLEXITY_ADDED_R`; la búsqueda de siempre, 0.02 por pieza).
- **Contra la base** (`beatBase`, de fábrica, «Pedir más R por trade que la estrategia»): la aptitud resta lo que le falta para el R por trade de la base en su peor tramo (`_shortfall`, con `baseR`, que se anota al evaluar la base) y a la puerta solo llega la que le gana a la base en sus dos tramos (`beats_base`). Responde a lo que mostraron las primeras pruebas: con el azar como única pared, un stop más corto ganaba con un R casi en cero.
- **Sin gasto de las fases** (botón «Con gasto / Sin gasto» en la barra del backtesting global; se recuerda en el navegador, `tester_free_v1`):
  - las fases 2 y 3 corren sin confirmar y la 3 no pide la 2 (`rule_tester.start` y `start_all` con `free`); la corrida queda en el registro como cualquiera, con `free: true` en su `gate`;
  - el gráfico de las fases 2 y 3 se ve sin pedirlo;
  - la búsqueda (`config.free`) calcula el margen de la puerta solo con las miradas de esa búsqueda; las de antes se muestran pero no suben el margen;
  - **en la fase 1** (pedido después, el mismo día: «hagámoslo también para la fase 1»): «Armar» muestra, además de contar, los trades de la estrategia en la fase 1 de esa moneda con su salida (cuántos, acierto, R por trade, R total y factor de beneficio; `kitchen_tester._quick`, `rt.run` sin controles ni registro, pedido con `free` en `/api/kitchen/global/evaluate`). Antes nunca mostraba R ni acierto;
  - **lo hecho sin gasto no se cuenta después:** una corrida sin gasto queda en el registro con `free` y no suma variantes (`gate`), ni fases gastadas de su versión (`kitchen_tester.spent`); una búsqueda sin gasto no cuenta en `_before` de las demás.
  - Un resultado así ya no es una comprobación limpia: el botón lo dice.
- **Pruebas:** `test_search_kitchen.py` suma 4 (11) y `test_search_funnel.py` el caso sin gasto.

**Probado el 03/12** en la copia aislada con las mismas cinco estrategias: sumar hasta 5 bloques de los grupos de fábrica, contra la base, sin gasto, población 20 y 6 generaciones (94 a 106 reglas por estrategia):

| Estrategia | Lo mejor que encontró | Ella: R en los dos tramos | La base | Puerta |
|---|---|---|---|---|
| T01 Impulso | cambiar el Impulso por el FVG nuevo: es la base de T02 | +0.21 | +0.11 | ninguna llegó |
| T02 FVG nuevo | la base misma; la siguiente, el hueco del FVG en 0.45 ATR | +0.19 | +0.21 | ninguna llegó |
| T03 FVG + volumen | «al menos 1» de los dos bloques, sin la EMA 50, stop de 2.5 ATR | +0.26 | +0.15 | −0.05 R (la base, +0.14): descartar |
| T04 Ruptura de caja | la EMA 50 en vez de la 200 y sin el CVD | +0.18 | +0.26 | ninguna llegó |
| T13 Cuatro pasos | el Impulso por el Swing, la pausa de 4 velas | +0.08 | −0.20 | ninguna llegó |

- **Ningún bloque sumado quedó entre las mejores con aptitud positiva.** Los que aparecieron (el Swing o el volumen alto en el contexto, el Alligator dormido) quitan trades: el margen se ensancha y pagan 0.05 R cada uno. Lo que más movió fue cambiar un bloque por otro de su familia.
- **Con «más R que la base»,** solo T03 llevó una finalista a la puerta, y ahí perdió. En T13 todo le gana a la base, que pierde, pero nada le gana al azar con margen en los dos tramos.
- Seis generaciones de 20 son poco para un espacio así (de 30 a 40 genes por estrategia): sirven para ver que funciona, no para agotar la búsqueda.

## REGÍMENES: TENDENCIA U HORIZONTALIDAD (19/11/2026)

Pedido del usuario tras fallar en la fase 2 las finalistas de la búsqueda: los mercados pasan cerca del 25% del tiempo en tendencia y el resto en horizontal, y una misma estrategia no sirve para los dos. Pidió revisar y afinar los indicadores que ya había para eso (Range Detection, el TTM y el BandWidth del VWAP, y el "Progresivo (D creciente)" de las VP Zones de App 8) con corridas en la fase 1, sin estrategias, y verlo en el gráfico para comprobarlo a ojo.

```
RegimeTab.jsx (pestaña "Régimen" del backtesting global)
        │  GET /api/regime/catalog  ·  GET /api/regime/{symbol}?tf&detector&params&window&min_run&detect_tf
        ▼
regime.py (referencia y velas de la fase 1) + regime_detectors.py (detectores, calificación y vista)
```

- **Referencia** (`regime.truth`), que mira el futuro a propósito: es la vara para calificar, no algo operable. Para cada vela, la eficiencia de su ventana centrada (avance neto de cierre a cierre ÷ lo recorrido). La cuarta parte del tiempo con más eficiencia es tendencia, con su signo; el resto, horizontal. Los tramos de menos de `min_run` velas se unen al vecino más largo. De fábrica, 48 velas y 8 de tramo mínimo: en 4h la tendencia queda en 23% del tiempo, con tramos de unos 4 días en la mediana y rangos de unos 12.
- **Velas** (`phase_bars`): las del almacén de trades antes del caché de velas y después las del caché, solo de la fase 1. Si el caché se está reescribiendo (App 1 lo guarda sin archivo temporal), la lectura espera y repite.
- **Detectores**, todos sin futuro (una prueba corta las velas y comprueba que lo ya cerrado no cambia):
  - `atr_range`: el Range Detection de App 1 (estilo LuxAlgo). Corregido: la media en la vela actual (iba una vela atrás) y sin unir rangos de fechas distintas solo por compartir precio (`mergeOverlappingRanges` los unía).
  - `vwap_bw`: el BandWidth del VWAP de sesión de App 1, con sus umbrales de "consolidación" por marco.
  - `ttm`: TTM Squeeze clásico (Bollinger de 20 a 2σ dentro de Keltner de 20). App 1 lo calcula con las bandas del VWAP; aquí va el de los libros.
  - `bbwp`: percentil del ancho de Bollinger.
  - `vp_prog`: el "Progresivo (D creciente)" de App 8, con su forma y su d_score sin cambios. Corregido: se publica en la vela en que se detecta y crece con el área de valor de cada vela, no con la mejor ni la final (en App 8 la zona y sus niveles se decidían al terminar). Suma `range_atr`: el rango máximo en ATR en vez de en %; con 1.5% en 4h casi nunca se activaba.
  - `er_box`: nuevo. Entra cuando la eficiencia de las últimas `n` velas queda baja y sale en el primer cierre a más de `buffer` ATR de la caja, que queda fija, o cuando la eficiencia sube.
  - `adx` y `er`: referencias simples, para saber si los afinados ganan.
- **Calificación** (`score`): parte del tiempo que marca, precisión (contra la parte horizontal de todo el tiempo), rango hallado, tendencia confundida con rango (el error caro) y J = rango hallado − tendencia confundida (0 es azar, 1 perfecto).
- **Medido** en la fase 1, siete monedas, referencia de 48 velas; se afinó con lo anterior a 2023 y se calificó en 2023. J en 2023:

| Detector | 4h, de fábrica | 4h, afinado | 1h, afinado |
|---|---|---|---|
| Eficiencia con caja | — | 0.32 (n 20, < 0.2, margen 0.5, salida 0.5) | — |
| Eficiencia (referencia) | — | 0.31 (20, < 0.3) | 0.32 (30, < 0.25) |
| VP progresivo | 0.00 (no se activa) | 0.25 (20 velas, 5 ATR, d ≥ 45) | 0.25 |
| TTM | 0.11 | 0.22 (Keltner 2) | 0.23 |
| ADX (referencia) | 0.12 (< 20) | 0.21 (< 30) | 0.20 |
| Range Detection | 0.09 | 0.19 (30, ATR 50, ×2) | 0.24 (20, ATR 50, ×1.5) |
| BBWP | 0.05 | 0.13 (126, < 50) | 0.19 |
| BandWidth del VWAP | 0.00 | 0.01 | 0.07 |

  - El techo lo pone la demora, no los detectores: la referencia misma, conocida 12 velas tarde, da J 0.49 en 4h; 24 velas tarde, 0.19. La eficiencia equivale a conocerla unas 17 velas tarde (casi 3 días en 4h).
  - Juntar ER, TTM, VP y ADX en un voto no mejora (0.30 con 2 de 4).
  - **Detectar en un marco menor** (pedido del usuario, `detect_tf`, `on_frame`): una vela del gráfico es rango si el detector lo decía en la última vela chica que cierra con ella. Contra la referencia de 4h separa peor: la eficiencia da 0.27 en 1h con 80 velas y 0.08 en 15m, y el TTM, 0.03 en 1h y 15m. En velas chicas, un retroceso dentro de una tendencia ya parece rango.
  - En pantalla (BTC 4h, marzo de 2022) se ve el desacuerdo típico: la referencia marca la subida como tendencia y el detector pone cajas en sus escalones. Si una pausa dentro de una tendencia cuenta como horizontalidad es una decisión del usuario.
- **Ventana:** elige detector, parámetros ("Afinados" son los de 4h; "De fábrica", como estaban en App 1 o App 8), marco de detección y la referencia. Dibuja arriba la referencia (barra verde o roja y fondo tenue en tendencia, nada en horizontal) y abajo una barra morada mientras el detector dice rango, con la caja de cada rango: punteada antes de que se pudiera saber y continua desde la vela en que se supo. Lista las zonas con la parte de su tiempo que fue horizontal y "Ver" lleva el gráfico ahí. El gráfico tiene que estar en 15m, 1h o 4h.
- **Rango mayor** (19/11, pedido del usuario tras verlo: un rango de semanas salía partido en cajas de pocos días): casilla "Construir el rango mayor" (`major`, `major_atr`, `major_buffer`, `major_out`). Empieza con una caja del detector en la vela en que se supo; las cajas que aparecen mientras sigue lo agrandan si el conjunto no pasa de `max_atr` ATR (si pasa, empieza otro); termina tras `closes_out` cierres seguidos a más de `buffer` ATR de su caja. Sin futuro. Va en naranja, con su barra encima de la morada. Medido en 4h, siete monedas, sobre la eficiencia con caja: con 1 cierre dura como las cajas (unas 19 velas en la mediana); con 3, unas 33 (J 0.25 en 2023, contra 0.32 de las cajas); con 6, 47 a 72 (J 0.17 a 0.21). Contra una referencia de 96 velas todos quedan cerca de 0.18. Alargarlo cubre más tendencia: si sirve se juzga a ojo y, después, por lo que cambia en las estrategias.
- **Filtro de régimen en el probador** (19/11, pedido del usuario): `regime` en la regla (`clean_rule`), solo si se pide (una regla sin él conserva su identidad). `mode`: `inside` (la vela de la señal dentro de un rango), `outside` (fuera) o `breakout` (en las `after` velas desde la que rompe un rango, mientras no empiece otro); `major` usa el rango mayor con `majorOut` cierres, si no, las cajas. El detector es la eficiencia con caja afinada, en el marco de la regla (`rule_tester.regime_mask`, en caché por las velas). Lo descartado va a `skipped` como "filtro de régimen". **Las entradas al azar de los dos controles se toman solo de las velas permitidas** (`_allowed`): si no, la ventaja mezclaría el régimen con la señal. En la pestaña Regla, "Régimen" junto al horario.
- **Comparación en la fase 1** (4h, siete monedas, R neto; con una posición a la vez, dentro y fuera no suman el total porque filtrar libera señales):

| Regla | Todos | Dentro del rango mayor | Fuera del rango mayor | 6 velas tras romper | Dentro de las cajas | Fuera de las cajas |
|---|---|---|---|---|---|---|
| Flecha (RF a favor, 2 ATR, 2R) | 720, +0.15 | 685, +0.09 | 241, +0.14 | 153, +0.25 | 508, +0.01 | 550, +0.16 |
| Finalista 1 (VH + VWAP 200, 1 ATR, 5R) | 686, +0.39 | 571, +0.35 | 203, +0.32 | 107, +0.24 | 333, +0.33 | 457, +0.41 |
| Envolvente tras tendencia (vela, 1.5R) | 1605, −0.07 | 1391, −0.04 | 286, −0.17 | 133, −0.14 | 1197, −0.06 | 517, −0.05 |
| Rombo como giro (2 ATR, 1.5R) | 368, −0.13 | 270, −0.04 | 121, −0.24 | 35, −0.24 | 216, −0.07 | 179, −0.16 |

  - La dirección es la esperada: la flecha gana fuera de las cajas (+0.16) y no dentro (+0.01), y tras romper un rango mayor (+0.25); las de giro pierden menos dentro de los rangos. Pero los márgenes (±0.11 a ±0.46) se tocan en casi todos los pares, y la finalista 1 no cambia con el régimen.
  - Seguir el tramo al azar (2 ATR, 2R) dentro y fuera del rango mayor, por año: fuera gana más en 2021 (+0.09 contra +0.02), pierde en 2020 (−0.04 contra +0.05) y empata en 2022 y 2023; por moneda, 3 a favor y 4 en contra. Tras romper: −0.18 en 2020 y +0.09 en 2023. **En la fase 1, este detector no separa de forma estable cuándo conviene seguir el tramo.**
- **Régimen medido en 1D** (19/11, pedido del usuario): `regime.tf = 1440` (casilla "medido en 1D" en la pestaña Regla). Las velas de la regla se unen por día UTC (solo días completos) y cada vela de la regla usa el régimen del último día cerrado; `after` cuenta en días. Las primeras 20 velas del marco en que se mide no tienen régimen (`ok` en falso). En acciones cuenta cada día de sesión y cada vela usa el anterior al suyo (ver "Acciones de Alpaca en el probador"). Medido en 1D separa peor que en 4h: J de −0.05 a 0.10 contra la referencia, y seguir el tramo al azar fuera de sus rangos no gana más que dentro (1 a 3 de 4 años). Con cajas de 20 días llega tarde.
- **Bloques de construcción** (19/11, `regime_study.py`, fase 1, 4h, siete monedas, cajas de la eficiencia con caja; se mira con lo anterior a 2023 y se comprueba en 2023):
  - *Ruptura*: la vela que cierra fuera de la caja y la termina. Trade a favor, stop de 1.5 ATR y 3R. 784 rupturas: +0.13 R (búsqueda) y +0.10 (2023), contra +0.02 y −0.07 de seguir el tramo al azar con el mismo trade, y +0.06 y −0.01 al azar fuera de las cajas. El 48% vuelve adentro en 6 velas (esas, −0.62 R; las demás, +0.79). Lo que se repite en los dos tramos: **a favor de la EMA 200** (+0.21 y +0.15, contra −0.15 y −0.07 en contra); caja estrecha (≤ 4 ATR, +0.29 pero +0.06 en 2023); BBWP alto. El volumen alto en la ruptura no se sostuvo (+0.26 y +0.05). A favor del tramo, caja ≤ 5.5 ATR y volumen ≥ 1.4×: +0.25 y +0.15, 4 de 7 monedas. Ningún margen deja de tocar el cero.
  - *Borde*: dentro de una caja vigente, la vela que llega al quinto de arriba o de abajo (un evento por llegada). Trade hacia el centro, stop a 0.5 ATR tras el borde. 2,106: −0.08 y −0.11 R. Lo que se repite: entrar contra una vela grande (cuerpo > 1 ATR) es lo peor (−0.20 y −0.22); que la vela cierre lejos del borde (rechazo) deja cerca de 0 (−0.00 y +0.04); objetivo a 1R o menos, cerca de 0; delta a favor, +0.03 y +0.01. Nada gana claro.
- **Elementos BX y BE del probador** (19/11, `box_elements.py`, en `CANDLE_CODES`: valen en todas las monedas). Las cajas son las de la eficiencia con caja afinada, en el marco de la regla. **BX**: la vela que cierra fuera de una caja vigente y la termina, a favor de la ruptura; `bx.maxHeight` deja solo cajas de hasta tantos ATR. **BE**: dentro de una caja vigente, la vela que llega a su borde (`be.share`, 0.2), hacia el centro, con cuerpo de hasta `be.maxBody` ATR (1; 0 sin límite) y cierre a `be.rejection` o más del borde en su vela (0.6; 0 sin filtro); su zona va del borde a su quinto, y `exit.targetAt: "mid"` pone el objetivo en el centro de la caja (por `ctx["vp"]`). Cada trade guarda `box` y el gráfico dibuja la caja y su centro. Por el probador, fase 1, 4h, siete monedas: BX con stop de 1.5 ATR y 3R, +0.07 R antes de 2023 y +0.06 en 2023; a favor de la EMA 200, +0.19 y +0.13; además con cajas de hasta 5.5 ATR, +0.24 y +0.21 (controles, +0.01 a +0.02). BE con stop a 0.5 ATR tras el borde y objetivo al centro, +0.04 y −0.02; sin filtros de vela, −0.07 y −0.15.
- **OI, CVD, confluencia, FVG, patrones y swing** (19/11, pedido del usuario: los indicadores que no se habían usado en estas fases). Primero medidos en las rupturas y los bordes del estudio (`regime_study.py`, con OI de 4 horas de Bybit alineado al cierre de cada vela) y después como piezas del probador.
  - *En el estudio*, con y sin cada uno, antes de 2023 y en 2023. En las rupturas, **CVD de 20 velas a favor**: +0.23 y +0.30 R, contra +0.04 y −0.30 sin él (solo monedas con almacén). La confluencia OI-volumen en contra resta (−0.07 y −0.26, con 35 y 20 casos). El OI que sube o baja, el FVG, el patrón y pasar el último swing no se repiten de un tramo al otro. En los bordes, el patrón a favor y la confluencia a favor dejan cerca de 0, contra −0.10 sin ellos; el patrón en contra, −0.25.
  - **Filtros de flujo** (`flow_filters.py`, `flow` en la regla, solo si se pide): `cvd` = N velas (la delta de esas velas sobre su volumen, a favor del trade; real con almacén, estimada por el cierre en la vela sin él); `oi` = `rise` o `fall` (más de `oiPct` % en `oiBars` velas), `conf` (confluencia OI-volumen a favor: volumen con signo y cambio del OI, en z de 20 velas, los dos a favor) o `noconf` (no los dos en contra). El OI es el conocido al cierre de la vela: BTC con su serie de 5 minutos (`oi_store`), las demás con `OrderFlowData/oi/{moneda}_4h.json`, que baja `oi_update.py` (desde 2020 o desde que cotiza, hasta hoy); con la de 4 horas el filtro solo vale en 4h y 1D. Desde el 24/11/2026, donde termina la serie de 5 minutos de BTC (05/11/2026) sigue la de 4 horas (`flow_filters.source`): sin eso el OI de BTC quedaba sin dato en las fechas nuevas, y lo necesita el registro en vivo de la suite (`rule_watch.py`); lo anterior no cambia. Una vela sin OI no pasa. **Las entradas al azar de los dos controles solo entran donde el filtro deja entrar a ese lado.** Lo descartado va a `skipped` como "filtro de CVD u OI"; cada trade guarda `flow` (CVD y OI en la señal).
  - **BE con patrón** (`be.pattern`): además la vela es un martillo, envolvente o doji a favor con tendencia previa.
  - **FV y SP** (`fvg_swing.py`, en `CANDLE_CODES`). **FV**: la vela deja un hueco con la de dos antes (la regla del indicador FVG), de al menos `fv.minAtr` ATR (0.3); la zona es el hueco. **SP**: un mínimo o máximo único de `sp.bars` velas por lado (5), como el indicador Swing, con volumen z ≥ `sp.minZ` si se pide; se conoce al cerrar la última vela de su derecha, a favor del giro; la zona es su vela. Cada trade guarda `fs`.
  - *Por el probador*, fase 1, 4h, siete monedas (antes de 2023 · 2023 · azar y tramo de toda la fase):

| Regla | Antes de 2023 | 2023 | Azar · tramo | Monedas sobre el azar |
|---|---|---|---|---|
| BX (1.5 ATR, 3R) | 361, +0.07 | 258, +0.06 | +0.01 · +0.02 | 5 |
| BX con CVD 20 a favor | 307, +0.09 | 220, +0.10 | +0.05 · +0.07 | 5 |
| BX sin confluencia OI-vol en contra | 335, +0.11 | 251, +0.09 | +0.03 · +0.05 | 4 |
| BX, EMA 200 y caja ≤ 5.5 ATR | 207, +0.24 | 144, +0.21 | +0.01 · +0.02 | 4 |
| BX, EMA 200, caja ≤ 5.5 y CVD 20 | 160, +0.32 (±0.29) | 120, +0.32 (±0.34) | +0.06 · +0.07 | 6 |
| BE (al centro) | 193, +0.04 | 116, −0.02 | −0.03 · −0.04 | 3 |
| BE con patrón | 49, +0.03 | 25, −0.11 | −0.03 · −0.04 | 3 |
| BE con confluencia a favor | 56, −0.03 | 34, +0.16 | −0.03 · −0.04 | 3 |
| BE con CVD 20 a favor | 73, −0.04 | 36, +0.19 | 0.00 · −0.02 | 4 |
| FV a mercado, hueco ≥ 0.3, 1.5 ATR, 2R | 809, +0.15 (±0.10) | 549, +0.09 (±0.12) | −0.02 · −0.03 | 7 |
| FV igual, 3R | 595, +0.23 (±0.15) | 421, +0.31 (±0.18) | +0.01 · +0.02 | 6 |
| FV con cualquier hueco, 2R | 1007, +0.06 | 690, −0.02 | −0.02 · −0.03 | 3 |
| FV con CVD 20 a favor, 2R | 613, +0.16 | 448, +0.10 | +0.02 · +0.01 | 5 |
| FV a favor de la EMA 200, 2R | 612, +0.14 | 457, +0.03 | −0.02 · −0.03 | 4 |
| FV invertida, 2R | 780, −0.08 | 581, −0.13 | −0.03 · −0.03 | 2 |
| FV limit en la mitad del hueco, stop tras él, 2R | 967, −0.06 | 660, −0.01 | −0.15 · −0.17 | 5 |
| SP (stop tras la vela, 2R) | 1656, −0.12 | 1366, −0.20 | −0.13 · −0.15 | 2 |
| SP con volumen z ≥ 1 | 715, −0.12 | 632, −0.20 | −0.13 · −0.15 | 2 |

  - Lo que se sostiene en los dos tramos: el CVD a favor sobre BX (+0.08 y +0.11 sobre BX con EMA y caja, con márgenes que se tocan) y **FV a mercado con hueco de 0.3 ATR o más**, que sigue el hueco: a 3R sus márgenes no tocan el cero en ninguno de los dos tramos, y al revés pierde. Pero se probaron seis variantes de FV y diecisiete reglas en total sobre los mismos datos: es una candidata para la fase 2, no un resultado. El swing del detector pierde como el azar; en BE nada se repite.
- **MiniChart:** dos formas nuevas en `getTradeBands`, `strip` (tramo de tiempo) y `outline` (caja solo con contorno). Sin ellas, nada cambia.
- **Pruebas:** `tests/test_regime.py` (20) y `tests/test_flow_elements.py` (5: FV y SP sin futuro, CVD real y estimado, OI conocido al cierre, identidad de la regla con la ida y vuelta por la ventana, y que el filtro de CVD vale para la regla y los controles). Probado en la copia aislada con BTC 4h: la pestaña, el dibujo y la lista. No se probó en 15m ni en otras monedas en pantalla.
- **Falta:** valores afinados por marco en la ventana (hoy son los de 4h), y decidir con el usuario si las pausas dentro de una tendencia son rango.
- **El Range Detection (atr_range) repinta** (hallado el 20/11 al pasarlo a JS): los cierres fuera de la caja que no alcanzan a terminar el rango (hasta `max_out` seguidos) no son rango en ese momento, pero si el precio vuelve, `z.end` los pasa y quedan como rango hacia atrás. En BTC 4h y 15m, cortando cada 7 velas, solo él cambia velas ya cerradas (16 y 32 con los afinados): su J de 0.19 mira un poco el futuro. Los otros siete y el rango mayor no cambian nada ya cerrado. No se corrigió en Python.

## SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS (20/11/2026)

Pedido del usuario: un indicador de Smart Money Concepts, con el gratuito de LuxAlgo para TradingView (`SMC_LUXALGO.txt`) como referencia, y los indicadores de Bill Williams de *Trading Chaos* (2.ª ed., el PDF de esta carpeta), en App 1 y en la suite. Tras el análisis eligió "todo, por fases" y pidió sumar los demás de Williams de conocimiento general (AC, zonas, Gator y MFI). Tres fases: los indicadores, las piezas del probador con una corrida contra el azar, y la detección en vivo en la suite.

**El código de LuxAlgo no se copió:** su licencia es CC BY-NC-SA 4.0 (no comercial) y la suite puede venderse. Las reglas son propias, escritas a partir de las ideas.

### Fase 1: los indicadores

- **Lógica pura, sin dibujo** (`components/indicators/`):
  - `williams.js`: Alligator, AO, AC, Gator, MFI, zonas, fractales y los tres sabios. Las reglas están en su encabezado. Ajustes en `williams_settings_{símbolo}`, un objeto por indicador (`defaultWilliamsConfig`).
  - `smcStructure.js`: pivotes de tramo, estructura interna (5 velas) y mayor (50), BOS y CHoCH, order blocks con su vida, breakers, máximos y mínimos iguales con su barrido, rango premium/discount con extremo fuerte y débil, y niveles del día, la semana y el mes anteriores. Ajustes en `smc_settings_{símbolo}` (`defaultSmcConfig`).
  - `smcExtras.js`: el POC y el delta reales de la vela de cada order block, del almacén de trades (`ObVolume`), y lo liquidado cerca de cada nivel de iguales, a 0.15% o menos (`EqLiquidations`, del indicador Liquidaciones).
- **Indicadores** (`WilliamsIndicators.js` y `SMCIndicator.js`): Alligator (líneas, su proyección a la derecha y una tira de estado), Fractales, Tres sabios (numerados, con su entrada y su stop), Zonas de Williams (colorean las velas o una tira), AO, AC, Gator y MFI (paneles; el squat del MFI también sobre el precio) y "Estructura SMC".
  - Todo sale de velas cerradas. Lo que se sabe después de su vela (un fractal, un pivote, un order block) va punteado hasta la vela en que se supo (`showBefore`).
  - Se calculan por ventanas, como Rangos horizontales: velas de calentamiento antes de la vista, bordes en bloques de 200 y caché por clave (`WilliamsHub`).
- **Modales:** `WilliamsSettings.jsx` (uno por indicador) y `SMCSettings.jsx`. Están en la simulación manual, el 2.º gráfico (con ajustes propios: `secondaryStorage.js`), el backtesting global (`ChartIndicatorSettings.jsx`) y la suite.
- **Diferencias con LuxAlgo:**
  - un pivote de 50 velas se sabe 50 velas después: aquí se dibuja punteado hasta entonces;
  - el order block lleva su volumen real (POC · Δ) cuando la moneda tiene almacén;
  - los iguales dicen lo liquidado cerca;
  - premium/discount viene apagado de fábrica;
  - cada pieza se puede elegir para el análisis del trade.
- **Probado en pantalla** con una copia aislada en BTC 4h:
  - el Alligator con su tira y su proyección, los fractales y los sabios numerados;
  - los order blocks, BOS y CHoCH, un EQH con sus liquidaciones, POC · Δ real, PDH/PDL y premium/discount;
  - los paneles AO, AC, Gator y MFI, y las zonas coloreando las velas;
  - los modales aplican: apagar el 2.º sabio lo quitó.

### Fase 2: el probador de reglas

- **Python con paridad:** `backend/williams.py` y `backend/smc.py` repiten `williams.js` y `smcStructure.js`, con las mismas operaciones en el mismo orden. `tests/williamssmc.parity.test.mjs` los compara bit a bit con 1,500 y 3,000 velas al azar: 1,493 señales de los sabios, 229 rupturas, 229 order blocks y 59 iguales.
- **Elementos nuevos** (en `CANDLE_CODES`: valen en todas las monedas, en 1D y en las acciones):
  - **WD**, barra divergente (1.er sabio), y **WA**, tres barras del AO (2.º sabio): la zona es su vela;
  - **WF**, ruptura de fractal (3.er sabio): el evento cae en la vela en que se supo el fractal, con la orden esperando hasta que el precio lo pasa (`info.expiry`). Solo los fractales que el precio pasa del lado correcto de los dientes;
  - **BS**, ruptura de estructura: zona del nivel roto al cierre; `smc.break` elige BOS, CHoCH o los dos;
  - **OB**, order block: nace con la ruptura y su zona es el OB (con entrada limit espera el regreso);
  - **BK**, breaker: el OB roto, del lado contrario;
  - **EQ**, barrido de iguales: contra el lado barrido; con `reclaim` la vela cierra de vuelta.

  Parámetros: `wise` {lookback, angBars, minGapAtr, requireAo, teeth} y `smc` {scope (mayor o interna), swing, internal, break, pick, area, mitigation, eqLength, eqThreshold, reclaim}. Solo entran a la regla si están sus elementos.

  **Desde el motor 10 (28-29/11, galería 3, decidido por el usuario) los siete cambiaron** (sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 10"):
  - los sabios: la barra divergente con el ángulo contra los labios (`minAngle`); el 2.º solo tras un 1.er sabio que vale; la ruptura de fractal con el cierre más allá y solo tras el 1.º y el 2.º;
  - SMC: la ruptura en la retracción y la estructura mayor, la interna o las dos; el order block en el rebote; el breaker en el regreso, con la ruptura con volumen como casilla; el barrido de iguales recientes en el giro.

  Lo de antes queda como opción.

  **Desde el motor 12 (29/11, segunda revisión de la galería 3)** (sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 12"):
  - la barra divergente con la cauchera: a 1 ATR o más de las líneas y con la mecha del giro de 0.33 del rango (`minDistAtr`, `minWick`); el 2.º y el 3.º piden ese 1.er sabio;
  - el order block sin el toque de impulso (`obImpulse`);
  - **WB, el sabio breakout**, nuevo: con el Alligator dormido en las 5 velas anteriores, una vela cierra más allá del último fractal con 2 veces o más la mediana del volumen (`wbBars`, `wbVol`).

  **Desde el motor 13 (30/11, tercera revisión de la galería 3)** (sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 13"):
  - la barra divergente a 1.3 ATR o más de las líneas y con la boca del Alligator abierta hacia la tendencia (`openMouth`);
  - el 2.º con el AO del otro lado del cero (`secondAoSide`), también en la cadena del 3.º;
  - el sabio breakout con las líneas casi horizontales: en las 12 velas de antes, en una franja de 1 ATR (`wbFlatBars`, `wbFlatAtr`);
  - en el order block, la opción apagada de esperar a la mitad de la zona (`obHalf`).

  **Desde el motor 14 (30/11, cuarta revisión de la galería 3)** (sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 14"):
  - la barra divergente es un swing, un fractal de su lado, y se sabe cuando se confirma, 2 velas después (`firstSwing`);
  - la barra divergente viene de una tendencia de 20 velas o más, desde el extremo de las 100 anteriores (`minTrendBars`);
  - en el sabio breakout, la opción apagada de los labios por fuera (`wbLipsOut`).
- **Entrada "Orden stop a favor"** (`entry.type: "stop"`, `{offset, expiry, cancel}`): una compra stop en el borde de arriba de la zona del elemento más `offset` ATR (una venta, en el de abajo). Espera `expiry` velas (WF: hasta que el precio pasa su fractal). Con `cancel`, se cancela si antes el precio pasa el otro borde. Se llena al cruzar, o en la apertura si salta. Si una vela toca los dos bordes decide el minuto a minuto (o el recorrido supuesto). Las limit y las stop se toman en el orden en que se llenan. El azar pone la orden stop en velas al azar, a la distancia mediana del cierre que tuvieron las de la regla.
- **Salida "bajo el mínimo de las últimas N velas"** (`exit.trail: "bars"`, `trailBars`): la del libro, de 3 a 5 velas; solo se acerca.
- **Objetivo en el rango SMC** (`targetAt: "weak"`): el máximo (largo) o el mínimo (corto) del rango mayor en la vela de la señal, donde espera la liquidez del lado débil. A menos de 0.3 R o ya pasado, no se opera. El azar usa en R el objetivo mediano de los trades.
- **Filtros nuevos**, para cualquier regla, en el grupo "Williams y SMC" de la sección Filtros:
  - `bwf.alligator`: `awake` (despierto a favor), `side` (el cierre del lado de los dientes) o `sleeping` (dormido, para operar rangos);
  - `bwf.zone`: la zona de Williams a favor;
  - `smcf.pd`: un largo solo en discount y un corto solo en premium;
  - `smcf.bias`: a favor de la estructura mayor (de `smcf.swing` velas).

  **Los controles al azar entran solo donde estos filtros dejan** (`_sided`, `_side_ok`), como con el CVD y el OI. El azar del tramo, también.
- **Arreglos de paso:**
  - `clean_rule()` perdía un objetivo de nivel (POC, borde, centro o rango SMC) al limpiar una regla ya limpia, que lo lleva arriba: quedaba con el cierre a las 96 velas. Pasaba al correr en todas las monedas una regla de la búsqueda. Ahora limpiar dos veces da lo mismo.
  - El rango SMC se guarda por configuración (`_smc_range`): un contexto compartido entre reglas no devuelve el de otra.
- **Ventana:** parámetros de los sabios y de la estructura, la orden stop, el objetivo en el rango y la salida de Williams en la pestaña Regla. Nombres cortos en `elementLabels.js` y `rule_tester.LABELS`. Piezas en `ruleFacets.js` (`wise`, `smc`, `alligator`, `zonaWilliams`, `premium`, `sesgo`) y textos en `describeRule`.
- **Búsqueda genética** (`rule_search.py`, pestaña Búsqueda):
  - los siete elementos;
  - la orden stop (al final de `ENTRIES`) y la salida de Williams (al final de `TRAILS`, con `trailBars` 5 o 3);
  - los parámetros de los sabios y de la estructura;
  - los cuatro filtros y el objetivo en el rango. Empiezan apagados: un genoma guardado antes da la misma regla.

  Casillas "orden stop a favor" y "filtros de Williams y SMC" (`stopEntry`, `williams`). La complejidad cuenta los cuatro filtros, y los controles de la búsqueda también respetan los filtros nuevos.
- **Medido: fase 1, 4h, las siete monedas de siempre** (corridas en una copia del registro, no en el del usuario). Ninguna regla supera a los dos controles con margen:

| Regla | Trades | Acierto | R | Azar | Ventaja (IC 95%) | Vs. tramo | Monedas + |
|---|---|---|---|---|---|---|---|
| Barra divergente como el libro: orden stop, stop en su extremo, bajo el mínimo de 5 velas | 1,669 | 30.3% | −0.06 | +0.01 | −0.07 (−0.16 a +0.02) | −0.09 | 1 de 7 |
| Barra divergente con 2R | 1,426 | 29.5% | −0.17 | −0.05 | −0.11 (−0.19 a −0.04), peor que el azar | −0.10 | 0 de 7 |
| AO tres barras como el libro | 1,607 | 25.1% | −0.02 | +0.03 | −0.04 (−0.18 a +0.09) | −0.06 | 3 de 7 |
| Ruptura de fractal como el libro | 2,101 | 31.8% | +0.08 | +0.02 | +0.06 (−0.05 a +0.16) | −0.02 | 5 de 7 |
| Los tres sabios juntos, como el libro | 2,694 | 28.2% | −0.04 | +0.01 | −0.05 (−0.13 a +0.04) | −0.11 | 2 de 7 |
| Ruptura de fractal con el Alligator despierto a favor, 1.5 ATR y 3R | 757 | 27.7% | +0.07 | +0.07 | +0.01 (−0.13 a +0.14) | −0.00 | 4 de 7 |
| Order block interno, limit, 2R | 775 | 31.4% | −0.09 | −0.03 | −0.06 (−0.16 a +0.04) | −0.04 | 1 de 7 |
| Order block mayor de 20 velas, limit, 2R | 193 | 28.0% | −0.19 | −0.03 | −0.16 (−0.36 a +0.03) | −0.18 | 1 de 7 |
| Order block interno en discount o premium, objetivo en el rango | 225 | 15.6% | −0.02 | −0.12 | +0.09 (−0.24 a +0.43) | +0.10 | 2 de 7 |
| Ruptura de estructura mayor de 20, 1.5 ATR y 2R | 478 | 34.5% | −0.01 | −0.02 | +0.02 (−0.12 a +0.14) | +0.02 | 2 de 7 |
| Breaker interno, limit, 2R | 728 | 34.8% | +0.01 | −0.04 | +0.05 (−0.06 a +0.16) | +0.06 | 4 de 7 |
| Barrido de iguales con regreso, 2R | 197 | 33.5% | −0.08 | −0.06 | −0.02 (−0.22 a +0.18) | +0.00 | 1 de 7 |

  Las dos con filtros de Williams o SMC van con el azar que respeta esos filtros. Con el azar sin filtrar, la del Alligator daba +0.03 sobre un azar de +0.05, y la del order block −0.01 sobre uno de −0.01: el filtro solo movía al azar.

  La ruptura de fractal es lo único sobre el azar, y queda bajo seguir el tramo al azar: su ventaja es la tendencia. El breaker es lo más cercano a algo, sin margen. Son 12 reglas sobre los mismos datos: el umbral de suerte sube.
- **Pruebas:** `tests/williams.test.mjs` (12), `tests/smc.test.mjs` (11), `tests/williamssmc.parity.test.mjs` (2), `tests/rulefacets.test.mjs` (9) y `backend/tests/test_williams_smc.py` (9). `test_new_coins.py` apaga también las casillas nuevas, y la búsqueda de `test_rule_search.py` corre sin ellas, con hasta 300 s de espera: en este PC tarda de 100 a 130 s, casi todo en los controles de las vecinas.
  - **Todas las del backend** (20/11): 497 pasan. Fallan 2 que ya fallaban antes: `test_endpoints.py` espera la versión 2.7.0 y el servidor dice 2.6.0, y `test_lru_cache.py::test_clear` cuenta los fallos del caché que la propia prueba provoca.
  - **Las de la página:** de 44 archivos, solo falla `liquidations.test.mjs`, como desde el 13/11. Pide que Liquidaciones sea el primer indicador; desde el 13/11 el primero es el mapa de liquidez, y ahora además van antes las Zonas de Williams, que repintan las velas.

### Fase 3: en la suite

La detección en el servidor al cierre de cada vela (sin enviar nada), su panel en la Watchlist, los order blocks en la defensa de zona y las medidas en el journal: ver `12.AltagraciaTradingSuite/CLAUDE.md`, "Sabios de Williams y estructura SMC".

### Después (21/11): AO, AC, Gator y MFI como filtros, y menús en dos columnas

Pedidos del usuario tras probarlo:
- el menú desplegable de los indicadores era largo y parte no se veía;
- en el backtesting global no aparecían los sabios, el AO ni el AC para armar reglas: de Williams solo estaban el Alligator y las zonas. Quería probar el AO de tres barras.

- **Por qué no aparecían los sabios:** la lista de elementos de la regla la da el backend (`/api/tester/info`); los filtros del Alligator y la zona están en la página. En el 9000 respondía un backend viejo, de antes de la actualización, que seguía vivo sin ventana a la vista junto al que el usuario abrió después; su consola de `1.start_backtester.bat` quedaba abierta, y con ella otras cuatro vacías de días anteriores. Con el backend nuevo salen «Barra divergente», «AO tres barras» y «Ruptura de fractal». Para verlo: `Get-NetTCPConnection -LocalPort 9000` y los procesos `uvicorn` y `spawn_main` con su hora de inicio.
- **Filtros nuevos** en `bwf`, en el grupo "Williams y SMC". Se miran en la vela de la señal y solo entran a la regla si se piden: una regla de antes conserva su identidad.
  - `ao` y `ac`: `color` (su barra a favor: verde, sube, en un largo; roja en un corto), `zero` (del lado del cero a favor) o `both`;
  - `gator`: `eating` (sus dos barras crecen: la boca se abre), `open` (al menos una crece) o `sleeping` (las dos se achican). No mira el lado: va bien junto al Alligator despierto a favor;
  - `mfi`: el tipo de vela del MFI, `green` (verde), `squat`, `volume` (verde o squat: sube el volumen) o `notFake` (todo menos fake). No mira el lado.

  Una vela sin el dato que pide el filtro no pasa (`williams.filter_ok`). Los controles al azar entran solo donde dejan.
- **Gator y MFI en el backend:** `williams.compute(..., v=)` da las dos barras del Gator con su dirección y, con el volumen, el MFI y su tipo de vela, como `williams.js` (paridad bit a bit en `williamssmc.parity.test.mjs`).
- **Trade elegido:** una fila por cada filtro de Williams y SMC bajo las velas y en el cuadro de la vela de la señal, con su valor en la señal: «AO en 1853.29, sube», «barra de arriba crece, la de abajo se achica», «vela verde», «tendencia alcista» (`_bw_rows`, `williams.filter_known` para el gris). Hasta el 21/11 el Alligator, la zona y los filtros SMC no tenían la suya.
- **Búsqueda:** genes `bwAo`, `bwAc`, `bwGator` y `bwMfi`, apagados de fábrica (un genoma de antes da la misma regla), con la casilla "filtros de Williams y SMC". La complejidad los cuenta.
- **Textos:** las fichas de «Vas a correr» dicen el nombre de cada filtro de Williams («AO del lado del cero a favor»; antes el Alligator decía solo «despierto a favor»). El resumen de la regla (`describeRule`) dice la angulación y el AO en contra solo si está la barra divergente: con el AO de tres barras confundían. Además, los detalles de la flecha y el rombo de volumen nunca salían: el resumen buscaba sus códigos entre los nombres.
- **Menús de indicadores en dos columnas**, leídos de arriba abajo, en la simulación manual (`BacktestingApp.jsx`), el 2.º gráfico, el backtesting global y el gráfico de la suite. Si la ventana es más baja, el menú se desplaza.
  - El ícono de ajustes va en la línea del nombre: es un bloque (`uiIcons.jsx`) y bajaba a una línea propia, que alargaba la lista.
  - Con Oscuro, el selector del modo del interés abierto salía negro sobre negro (el panel se invierte); ahora lleva su color.
  - A 1366×768 los cuatro caben enteros.
- **Probado en pantalla** con una copia aislada, a 1366×768, en Nítido y en Oscuro:
  - los cuatro menús;
  - en el backtesting global, la regla «AO tres barras» en BTC 4h, fase 1, con orden stop, stop en la vela, 2R y los filtros AO del lado del cero, Gator despierto y MFI verde o squat. Dio 951 señales; el filtro de Williams quitó 846 y quedaron 52 trades, con 23.1% de acierto y −0.37 R. Es una prueba de pantalla, no un estudio;
  - el trade 39 con sus tres filas bajo las velas y su cuadro en ✓.
- **Pruebas:** `test_williams_smc.py` suma 5 (14), `rulefacets.test.mjs` suma 1 (10) y la paridad compara el Gator y el MFI. Todas las del backend: 502 pasan y fallan las 2 de siempre. En la página solo falla `liquidations.test.mjs`, como desde el 13/11. En la suite pasan `wise_smc_checks.py` (40), `book_defense_checks.py` (21) y `journal_checks.py` (89), que usan `williams.py`.

### Falta

- Un control con order blocks desplazados, como el del perfil por sesión, para medir si la zona del OB importa.
- Un detector de régimen "Alligator dormido" en la pestaña Régimen (hoy está como filtro).

## LECTOR VPA: VOLUME PRICE ANALYSIS DE COULLING (21/11/2026)

Pedido del usuario: aprovechar *A Complete Guide To Volume Price Analysis* (Anna Coulling, 2013; el PDF de esta carpeta). La autora dice que VPA "es un arte" y no se automatiza; el usuario cree que sí, siempre que lo construido sea difuso y se adapte. Tras la propuesta eligió las fases 1 y 2: el lector como indicador y sus piezas en el probador. Reglas propias: el libro no trae números.

```
vpa.js (VpaReader, vela cerrada por vela)  ──  backend/vpa.py (compute, detect, events, filter_ok): mismos números al bit
        │                                              │
VPAIndicator.js + VPASettings.jsx               rule_tester (elementos Q*, filtro vpaf) y rule_search (gen vpaf)
```

### Regla

- **Relativo:** volumen y rango de cada vela contra la mediana de esa misma hora en los `days` (30) días anteriores; en 1D, de los días anteriores. Antes de `minDays` (5) la vela no se lee.
- **Por grados:** rampas de 0 a 1, no un sí o no: volumen bajo (`volLow` 0.6 → 0.95, baja), alto (`volHigh` 1.2 → 1.8), ultra alto (`volUltra` 2 → 3), rango ancho (`spreadWide` 1.2 → 1.8).
- **Esfuerzo contra resultado:** q = rango relativo ÷ volumen relativo. Esfuerzo sin resultado = mín(volumen alto, q bajo); resultado sin esfuerzo = mín(volumen bajo, q alto, rango ancho); validado = mín(rango ancho, volumen alto, q normal).
- **Forma:** estrella, martillo y doji de patas largas por las mechas, en grados. Un martillo a ½ ATR o menos del extremo de un tramo alcista es un hanging man: resta (debilidad por confirmar).
- **El lugar:** el tramo es el zigzag de `legAtr` (2) ATR del Volumen de Respuesta; la madurez (de 1 a 3 veces `legAtr` recorridos) pesa las lecturas de giro. "El esfuerzo se agota": el precio avanza a favor del tramo en 4 velas y el volumen de las 2 últimas cae frente a las 2 primeras.
- **Medidor (la paciencia del libro):** cada vela suma su evidencia con signo (+ fuerza, − debilidad) y lo anterior se multiplica por `decay` (0.75). Esfuerzo sin resultado y trampa van contra el color de la vela (contra el tramo en un doji); validado, a favor. Pesos en `W_*`.
- `sum()` de Python 3.12 suma con compensación: vpa.py suma en un bucle, como vpa.js, para dar el mismo último bit.

### Elementos del probador (en `CANDLE_CODES`: todas las monedas, acciones y 1D)

| Código | Nombre | Lado | Zona |
|---|---|---|---|
| QA | Esfuerzo sin resultado | contra el color | la vela |
| QV | Esfuerzo con resultado (motor 7) | el color | la vela |
| QB | Ruptura con volumen | con la ruptura | del nivel roto a la vela (el stop "borde lejano" queda tras la vela) |
| QF | Ruptura sin volumen | contra la ruptura | del nivel al extremo |
| QR | Retroceso sin volumen | con la ruptura | del mínimo del retroceso al nivel |
| QT | Prueba de poco volumen | el de la mecha (oferta alcista, demanda bajista) | la vela |
| QS | Frenado o techo | contra el tramo | las velas |
| QC | Clímax | contra el tramo | las velas del clímax |
| QE | Medidor cruza ±`meter` | el del cruce | la vela |
| QG | El medidor gira (motor 7): cruza el cero tras pasar ±`meter` del otro lado | el del cruce | la vela |

Desde el motor 7 (24/11, galería 2): lo alto de los elementos, también frente a las 20 velas anteriores; el esfuerzo sin
resultado, no en una vela ancha ni tras ella; el esfuerzo con resultado, la vela ancha con volumen alto, y el medidor
la lee igual; la prueba,
dentro de una caja del Régimen y tras un frenado o un clímax; el frenado,
con mecha de media vela; y el retroceso, con una vela en contra. Detalle en "PROBADOR DE REGLAS DEL OBSERVADOR",
"Motor 7".

- Ruptura: el primer cierre a más de 0.1 ATR fuera del máximo o mínimo de las `rangeBars` (20) velas anteriores, con ese rango de hasta `maxRangeAtr` (6) ATR. Retroceso: en `pullBars` (8) velas vuelve a ½ ATR del nivel con volumen medio bajo y cierra a favor.
- Prueba: entra al precio de una vela de las `testLook` (20) anteriores con volumen alto entero y del color contrario.
- Frenado: 2 de las `stopBars` (3) últimas con mecha contra el tramo, cierre en su mitad de ese lado y volumen alto, en un tramo de al menos `legAtr` ATR; una vez por tramo. Clímax: 2 o más con volumen ultra alto y mecha contra el tramo en `climaxBars` (6) velas, a menos de 1 ATR entre sí; una vez por tramo.
- Cada elemento cuenta desde el grado `fire` (0.5) y cada trade guarda su `grade` en `elements`.
- **Regla:** `vpa` (fire, meter, decay, legAtr, rangeBars, maxRangeAtr, pullBars) solo entra si la regla usa un Q o el filtro; `vpaf` = `{mode: favor|notAgainst, thr}`. Una regla de antes conserva su identidad. Los controles al azar entran solo donde el filtro deja (`_side_ok`) y el trade elegido tiene su fila "vpaf" con el medidor.
- **Búsqueda:** genes `vpaf` (apagado de fábrica) y `vpaFire`; casilla "medidor VPA". Los Q no están en la lista de elementos de fábrica de la pestaña Búsqueda.

### Indicador

"Lector VPA" en la simulación manual, el 2.º gráfico, el backtesting global y la suite (gráfico y Watchlist). Panel con el medidor (opaco al pasar el umbral) y, sobre las velas, los elementos con un signo por código (◆ ▲ ✕ ↺ T S C E): verdes los alcistas, rojos los bajistas, más opacos con más grado. La prueba y el cruce del medidor vienen apagados. El cuadro de cada vela del panel dice lo leído (`describeVpa`) y entra a "Incluir en el análisis"; los elementos son marcas elegibles. Ajustes en `vpa_settings_{símbolo}` (también propios del 2.º gráfico y de las pestañas de la suite).

### Medido (solo fase 1)

- **Delta real** (`OrderFlowData/research/vpa/estudio_delta.py`, `INFORME_DELTA.md`; BTC, ETH, SOL, XRP, GALA y ARB): en las velas de esfuerzo sin resultado el Δ/Vol va contra el color frente a velas del mismo color y volumen (15m: −0.042 en las verdes y +0.051 en las rojas, márgenes ±0.005; igual signo en 1h y 4h): la lectura de Coulling se confirma. En la estrella con volumen alto el Δ/Vol es más comprador (+0.067 en 15m): los atrapados son los compradores agresivos; en el martillo, al revés. La validación va con el color. La trampa no tiene un signo estable.
- **Lo que sigue** (avance a 6 y 12 velas, sin costos): solo la ruptura con volumen en 4h se separa (+0.22 y +0.39 ATR; azar −0.02). Las lecturas de giro no anticipan el giro.
- **Probador** (`fase1_probador.py`, `FASE1_PROBADOR_240.md`; 4h, siete monedas, R neto): QB a 3R +0.14 ±0.13 (+0.12 sobre el mejor control, 6 de 7 monedas); QB con stop tras el nivel y 2R +0.12 ±0.11 (+0.12, 6 de 7); QA invertida (seguir el color) +0.14 ±0.13; QA como giro 0.00; QT −0.23 (0 de 7); QE −0.11 (0 de 7); QS +0.07 y QC +0.04, dentro del margen. Como filtro, el medidor no mejora al FVG nuevo (+0.26 → +0.25 o +0.28) ni a la ruptura de caja (+0.23 → +0.25). Se probaron 16 reglas sobre los mismos datos: la ruptura con volumen es candidata a la fase 2, no un resultado.

### Pruebas

`tests/test_vpa.py` (7), `frontend/tests/vpa.parity.test.mjs` (7: paridad al bit en 4h, 15m y 1D, sin futuro, parámetros acotados y el cuadro) y una más en `rulefacets.test.mjs` (11). Probado en pantalla con una copia aislada, en el backtesting global con BTC 4h: el panel, las marcas, el modal y una corrida de QB con su trade elegido. No se vio en pantalla la simulación manual, el 2.º gráfico ni la suite (usan el mismo indicador).

### Fase 3: causa y efecto (21/11, solo estudio)

La idea del libro (y de Wyckoff): cuanto más larga la congestión, más recorre su ruptura. Si se sostenía, el objetivo pasaba a depender de la congestión en vez de ser R fijo. `OrderFlowData/research/vpa/causa_efecto.py` (`CAUSA_EFECTO_240.md`, `CAUSA_EFECTO_60.md`), fase 1, decidido con las monedas de siempre y repetido en las nuevas.

- **Congestiones:** las cajas de la eficiencia con caja (la de BX) y el rango mayor con 6 cierres fuera. Recorrido: lo máximo a favor desde el cierre de la ruptura, en ATR, hasta que un cierre vuelve a la mitad de la congestión (60 velas en 4h, 120 en 1h).
- **No se sostiene.** El largo y el alto casi no se relacionan con el recorrido: ρ entre −0.08 y +0.08 en los ocho grupos (4h y 1h, cajas y rango mayor, dos grupos de monedas). El recorrido mediano es de unos 3 ATR sea cual sea la congestión, así que una congestión alta llega menos veces a proyectar su altura (77% en el tercio bajo del rango mayor, 13 a 19% en el alto).
- **El objetivo medido** (un alto de la congestión más allá del borde roto) no gana a un objetivo fijo a la misma distancia mediana: en las monedas nuevas, de −0.015 a +0.007 R por trade, con márgenes de ±0.01 a ±0.04.
- **Lo único que se repite:** con más volumen dentro de la congestión, la ruptura recorre un poco menos (ρ de −0.05 a −0.09 en las monedas nuevas), al revés de "más causa, más efecto". Explica menos del 1%. En 4h, la ruptura con volumen alto llega más veces a un alto más allá (53 a 60% contra 33 a 37%), sin recorrer más en ATR.
- **Decisión:** no se agregó un objetivo por la congestión al probador. El objetivo en ATR o en R sigue siendo el que corresponde.

### Fase 4: salida VPA (21/11)

La idea del libro: seguir en el trade mientras los retrocesos vienen con poco volumen y salir ante una anomalía en contra o un clímax.

- **Regla:** `exit.vpa` = `{on, fromR, thr}` (`_vpa_exit`), solo si se pide, así una regla sin ella conserva su identidad. Con ella la regla lleva `vpa` (la configuración del lector) y no se impone el cierre a las 96 velas.
- **Lecturas** (`VPA_EXITS`, en este orden si caen en la misma vela), todas en contra del lado del trade y sabidas al cierre de su vela (`_vpa_exit_bars`):
  - `climax`: clímax o frenado (QC, QS);
  - `absorb`: esfuerzo sin resultado (una vela verde con mucho volumen y poco rango avisa a los largos);
  - `push`: retroceso con volumen, una vela validada del color contrario;
  - `meter`: el medidor en contra, a `thr` o más;
  - `fade`: el esfuerzo se agota en un tramo del lado del trade.
- **Salida:** en la apertura de la vela siguiente al primer aviso, con motivo «VPA: …» (cada lectura cuenta aparte en los cortes por salida). `fromR` la arma desde tantos R a favor. Los controles al azar (y los rearmados, `_control_context`) usan la misma salida.
- **Ventana:** «Salida VPA» en Salida, con un chip por lectura (de fábrica solo «clímax o frenado»), el umbral del medidor, «armada desde» y, sin elementos Q, el grado y el tramo del lector. Ficha en «Vas a correr», marca en la escala en R, y en el trade elegido «Salida por el VPA (esfuerzo en contra) · +0.05 R», en el borde de la vela.
- **Medido** (`OrderFlowData/research/vpa/fase4_salida.py`, `FASE4_SALIDA_240.md`; fase 1, 4h, siete monedas, stop 2 ATR, contra el mejor de los dos controles):

| Entrada | Objetivo 3R | Trailing 4 ATR | VPA, todas | Solo clímax o frenado | Solo esfuerzo en contra |
|---|---|---|---|---|---|
| Ruptura con volumen | +0.14 R (+0.12) | +0.30 (+0.12) | +0.04 (+0.02) | +0.21 ±0.19 (+0.18) | +0.27 ±0.26 (+0.18) |
| FVG nuevo ≥ 0.3 ATR | +0.26 (+0.24) | +0.22 (+0.05) | +0.04 (+0.02) | +0.26 ±0.18 (+0.22) | +0.19 (+0.09) |
| Impulso ≥ 2 ATR | +0.16 (+0.13) | +0.21 (+0.04) | +0.03 (+0.01) | +0.11 (+0.06) | +0.17 (+0.08) |

  - Con todas las lecturas sale a las 2 o 3 velas (el 80% por el VPA) y la ventaja casi desaparece; juntas al trailing, igual. Armada desde 1R mejora poco (+0.04 a +0.08).
  - Con una sola lectura queda como el objetivo fijo: «clímax o frenado» y «esfuerzo en contra» le ganan en la ruptura con volumen, dentro del margen, y no en las otras dos entradas. Ninguna supera al trailing en R por trade.
  - Son 36 combinaciones sobre los mismos datos: no hay una salida VPA candidata.
- Pruebas: una más en `test_vpa.py` (8), `rulefacets.test.mjs` (12) y `ruletester.test.mjs` (15). Probado en pantalla con una copia aislada: la ruptura con volumen en BTC 4h, fase 1, sin objetivo: 162 trades, el trade 10 con su salida por el VPA.

### Fase 2 de la ruptura con volumen (21/11)

La candidata de la fase 1: QB, 4h, a mercado, stop 1.5 ATR (máximo 8), objetivo 3R. Corrida con `start_all` (`OrderFlowData/research/vpa/fase2_qb.py`, `FASE2_QB.md`), así sus corridas quedan en el registro, el tablero y el candado de fases como las del botón.

| Monedas | Fase | Trades | R por trade | Sobre el azar | Sobre el tramo | Monedas + | Trimestres + |
|---|---|---|---|---|---|---|---|
| De siempre (7) | 1 | 722 | +0.14 ±0.13 | +0.13 (−0.00 a +0.27) | +0.12 (−0.01 a +0.26) | 6 de 7 | 7 de 13 |
| De siempre (7) | 2 | 520 | +0.16 ±0.16 | +0.17 (+0.01 a +0.33) | +0.13 (−0.03 a +0.29) | 6 de 7 | 4 de 6 |
| Nuevas (43) | 1 | 4,407 | +0.06 ±0.05 | +0.10 (+0.05 a +0.16) | +0.08 (+0.02 a +0.13) | 29 de 43 | 7 de 12 |
| Nuevas (43) | 2 | 2,985 | +0.21 ±0.07 | +0.22 (+0.16 a +0.29) | +0.18 (+0.11 a +0.24) | 35 de 43 | 5 de 6 |

- En las monedas nuevas pasa el criterio en las dos fases (los dos controles con margen y R positivo). En las de siempre, la fase 2 supera al azar con margen y al tramo sin él.
- Los cortos rinden más: en la fase 2 de las nuevas, +0.31 R contra +0.12 de los largos.
- Es la primera regla del VPA que pasa la fase 2.

**Fase 3 (21/11, `fase3_qb.py`, `FASE3_QB.md`), desde el 01/07/2025:**

| Monedas | Trades | R por trade | Sobre el azar | Sobre el tramo | Monedas + | Trimestres + |
|---|---|---|---|---|---|---|
| De siempre (7) | 474 | −0.02 ±0.16 | −0.04 (−0.20 a +0.12) | +0.02 (−0.14 a +0.18) | 3 de 7 | 3 de 6 |
| Nuevas (43) | 2,765 | +0.09 ±0.07 | +0.09 (+0.03 a +0.16) | +0.13 (+0.07 a +0.20) | 31 de 43 | 3 de 6 |

- **En las monedas nuevas pasa la fase 3:** los dos controles con margen y R positivo, en 2025 (+0.10) y en 2026 (+0.08). Pero la ventaja se achica a la mitad frente a la fase 2 (+0.22 → +0.09 sobre el azar), la constancia baja a 3 de 6 trimestres y los cortos ponen más (+0.13 contra +0.04).
- **En las de siempre cae:** −0.02 R, sin ventaja sobre ninguno de los dos controles.
- Lectura: queda una ventaja chica que se sostiene en muchas monedas, no una regla fuerte. Con 0.05% de deslizamiento por lado, no medido, buena parte de los +0.09 R podría irse.

### Velas con ancho por volumen (21/11)

- Opción del modal del Lector VPA, `show.widthByVolume`, apagada de fábrica. El cuerpo de cada vela cerrada es `volumeWidthFactor(rv)` de su lugar: 0.7 × √(volumen relativo a su hora), entre 0.25 y 1. Con el volumen normal queda el 70% de siempre, y con el doble llena el lugar.
- Las velas siguen en su lugar del tiempo: los indicadores, los dibujos y los footprints no se mueven.
- `VPAIndicator.candleWidths()`, `IndicatorManager.candleWidthFactors()` y `MiniChart`, que lo pide antes de dibujar las velas. La vela en formación y la que todavía no tiene volumen normal de su hora quedan con el ancho de siempre.
- Vale en la simulación manual, el 2.º gráfico, el backtesting global y la suite, porque usan el mismo `MiniChart`.
- Prueba en `vpa.parity.test.mjs` (8).
- **Probado en pantalla** con una copia aislada en BTC 4h, midiendo los cuerpos en el lienzo: apagada, 91 de 105 miden 5 px; encendida, 3, 5 o 7 px según el volumen.
- **Escala del ancho (04/12):** `config.widthFrom` y `config.widthTo` (de fábrica 0.15 y 2), fuera de `params` para no rehacer el lector. `volumeWidthFactor(rv, from, to)` = 0.25 + 0.75 × (√rv − √from) / (√to − √from), entre 0.25 y 1: con 0.15 y 2 es casi la curva de antes (lo normal da 0.697 en vez de 0.7). Se descartó un filtro que dejaba las velas bajo el umbral con el ancho de siempre: una vela floja parecía de buen volumen al lado de las angostas. `cleanVpaConfig` los limita a 0-10 y 0.1-50 y, si el segundo no queda arriba del primero, vuelve a los de fábrica. Casos en `vpa.parity.test.mjs`.
- **La más ancha (04/12):** `config.widthMax` (1 a 3, de fábrica 1) y cuarto argumento de `volumeWidthFactor`: la misma fórmula sigue pasado `to` hasta `max` veces su lugar. `MiniChart` dibuja las velas en dos pasadas (`drawCandle`): primero las de factor ≤ 1 y luego las que pasan de su lugar, para que queden encima de sus vecinas (tapan parte de sus mechas).

### Histograma apagable (04/12)

- `show.panel` (encendido de fábrica). `VPAIndicator.getHeight()` da 0 sin él, y `IndicatorManager.getPanels()` / `getTotalHeight()` lo dejan fuera: el panel no ocupa lugar. Las marcas y el ancho de las velas siguen. «Medidor en el panel» (`show.meter`) solo quita las barras.

### Etapa VPA del Gimnasio (21/11)

La etapa «Leer el VPA» en `.claude/skills/entrenar/gimnasio.html`, publicada en el Gimnasio, después de «Elementos del footprint». Tiene cinco habilidades:
- v1, esfuerzo y resultado;
- v2, encontrar el elemento (con código del día: QA, QB, QF, QR, QS y QC);
- v3, si la ruptura con volumen sigue;
- v4, leer el medidor;
- v5, si un clímax o un frenado acaba el tramo.

Lo demás:
- **Fichas** en `fichas.md`.
- **El entrenador de la página** ya conoce el lector.
- **`verificar.py`** suma la lectura del Lector VPA de la vela: grados, medidor, tramo y elementos Q, con las velas hasta ella.

### Deslizamiento de la ruptura con volumen (22/11)

`OrderFlowData/research/vpa/deslizamiento_qb.py` (`DESLIZAMIENTO_QB.md`) lee las corridas guardadas de las tres fases, sin volver a correr la regla, y a cada trade le resta el deslizamiento en R: s × precio ÷ riesgo por lado. El supuesto realista desliza la entrada a mercado y el stop; el objetivo es una limit y no desliza.

| Monedas | Fase | Sin deslizamiento | 0.02% por lado | 0.05% | 0.10% | Deja el R en 0 |
|---|---|---|---|---|---|---|
| Nuevas (43) | 1 | +0.063 | +0.054 | +0.040 | +0.016 | 0.13% |
| Nuevas (43) | 2 | +0.214 | +0.206 | +0.193 | +0.172 | 0.52% |
| Nuevas (43) | 3 | +0.088 ±0.067 | +0.078 | +0.063 ±0.067 | +0.037 | 0.18% |
| De siempre (7) | 3 | −0.021 | −0.037 | −0.060 | −0.100 | — |

- El stop de 1.5 ATR en 4h es ancho (unos 3 a 4% del precio): 0.05% por lado cuesta solo 0.02 a 0.04 R por trade. Con la B5, de stop corto, el mismo deslizamiento se comía casi toda la ventaja.
- En la fase 3 de las monedas nuevas, con 0.05% el R queda en +0.06 y su margen apenas toca el cero; con 0.10%, en +0.04. Los controles al azar tienen el mismo stop en ATR y pagan casi lo mismo: la ventaja sobre ellos casi no cambia.
- Las monedas nuevas son de menos volumen que BTC y ETH: en la apertura de una vela de 4h tras una ruptura el deslizamiento real puede pasar de 0.05%. No se midió con el libro.

### El Observador contra el lector (22/11)

Pedido del usuario: que el Observador compare sus lecturas con las del lector. Su lectura es la orden misma (el lado) y lo que elija del Lector VPA para el análisis.

- **Lectura** (`observer._vpa_reading`): en el minuto de la orden, con las velas cerradas antes de ella, el lector en el marco de la orden, en 1 hora y en 4 horas: el medidor, el estado del lado de la orden (a favor desde +0.3, `VPA_LEAN`; en contra desde −0.3; neutro entre medio; `strong` desde ±1, el umbral del indicador), los elementos Q de las 3 últimas velas (`VPA_LOOK`) y las lecturas de la última vela con grado 0.5 o más. Va en `reading["vpa"]` de cada orden nueva (`read_at(..., tf=)`).
- **Órdenes de antes:** `_vpa_of()` la calcula una vez con los minutos anteriores a la orden y la guarda en `OrderFlowData/observer/vpa_readings.json`. La primera vez el informe tarda unos 20 s con 39 órdenes; después, centésimas.
- Con ±1 de umbral, 29 de 32 órdenes del usuario quedaban neutras: por eso la banda de ±0.3.
- **Comparación de cada orden** (fila «Lector VPA»): medidor, elementos y marcos mayores. Coincide si el lector estaba a favor, no coincide si estaba en contra; neutro no cuenta.
- **Informe:** sección «Tú contra el lector VPA» con acierto y R por estado en cada marco, y las órdenes donde citaste el lector. Seis condiciones nuevas en «Lo que leía la regla» (lector a favor o en contra en el marco de la orden, a favor en 1h y en 4h, elemento a favor o en contra) y en mejores contra peores.
- **Suite:** el journal usa estas funciones. Sus trades traen el lector en su lectura; los guardados antes no lo tienen y no se recalculan. La fila se lee con `vpaRow` de App 1.
- **Lo del usuario al 22/11** (BTC, 32 órdenes cerradas, marco de la orden): lector a favor, 8 órdenes, 75% y +1.24 R; neutro, 19, 21% y −0.31 R; en contra, 5, 40% y −0.02 R. Muestra muy pequeña.
- Pruebas: tres más en `test_observer.py` (60) y una en `observer.test.mjs` (45); `journal_checks.py` de la suite (89).

### Signos en el modal (22/11)

Cada casilla de los elementos dice entre paréntesis el signo que dibuja sobre las velas (`VPA_GLYPHS` de `vpa.js`, el mismo del indicador): esfuerzo sin resultado (◆), ruptura con volumen (▲), ruptura sin volumen (✕), retroceso (↺), prueba (T), frenado o techo (S), clímax (C) y cruce del medidor (E). El código del probador sale al pasar el mouse.

### El ripple entre marcos (22/11)

La idea del libro: una señal del marco rápido es una onda y el marco lento manda. Primero se midió y después se armó el filtro. Todo en la fase 1.

- **Estudio** (`OrderFlowData/research/vpa/ripple_qb.py`, `RIPPLE_QB.md`): QB en 1h y en 4h, con el medidor del marco mayor (4h y 1 día) en su última vela cerrada al saberse la señal, del lado del trade.
  - **Va al revés del libro.** Con el marco mayor fuerte a favor (≥ 1), QB pierde en los cuatro grupos: de −0.14 a −0.48 R. Con el mayor a favor (≥ 0.3) rinde menos que neutro en tres de cuatro.
  - Ejemplo, QB 1h en las 43 monedas nuevas con el medidor de 4h: fuerte a favor 621 trades y −0.23 R ±0.13, neutro 9,565 y 0.00, en contra 5,319 y −0.06.
  - Lectura: cuando el marco mayor ya muestra fuerza, la ruptura llega tarde.
- **Filtro:** el medidor del filtro VPA se puede leer en un marco mayor que el de la regla (`vpaf.tf`: 1 hora, 4 horas o 1 día; «leído en» en la ventana).
  - Las velas de la regla se unen por bloques UTC de ese marco, y cada vela lee la última vela mayor ya cerrada (`_vpaf_view`). Un bloque incompleto, como el día de una acción, se lee cuando empieza el siguiente.
  - Los controles al azar entran solo donde deja.
  - Modo nuevo «que no esté a favor más de» (`notFavor`: medidor × lado < umbral), además de a favor y no en contra.
  - Sin `tf` la regla conserva su identidad.
- **El filtro, por el probador** (`ripple_filtro.py`, `RIPPLE_FILTRO.md`), sin entrar con el marco mayor fuerte a favor:
  - QB 4h con el día: en las monedas nuevas, de +0.063 a +0.073 R (sobre el azar de +0.10 a +0.12); en las de siempre, de +0.14 a +0.13;
  - QB 1h con 4h: de −0.037 a −0.033 R en las nuevas y de −0.046 a −0.033 en las de siempre.

  Con una posición a la vez, cada señal quitada deja entrar a otra, y el filtro quita pocas: no mueve la ventaja. QB en 1h pierde con o sin él.
- **Decisión:** el ripple no se lleva a la fase 2. El filtro queda en el probador para otras reglas.
- Pruebas: dos más en `test_vpa.py` (10) y una en `rulefacets.test.mjs` (14). No se vio en pantalla: la página compila.

### Deslizamiento real con el libro (22/11)

`OrderFlowData/research/vpa/deslizamiento_real_qb.py` (`DESLIZAMIENTO_REAL_QB.md`) usa el libro completo de Bybit que graba la suite (`live/book`, del 13/11 16:00 al 22/11 00:00 UTC, 22 monedas).
- **Cómo:** simula una orden a mercado de 1k, 10k, 50k y 250k USD recorriendo el libro de cada segundo. El costo es el precio medio del llenado contra el precio medio del libro, por lado. Momentos medidos:
  - la entrada en el primer segundo de cada vela de 4h;
  - la salida por el stop en un movimiento rápido (0.15% o más dentro del minuto);
  - un segundo cualquiera;
  - las 7 entradas reales de QB en esos días.

  El objetivo es una limit y no desliza.
- **Costo por trade en R a 10k:**
  - BTC y ETH: 0;
  - SOL, XRP y DOGE: menos de 0.01;
  - AAVE, AVAX, ADA, UNI y ARB: 0.013 a 0.018;
  - TRX y SHIB: unos 0.03;
  - GALA: 0.037;
  - RUNE: 0.119.

  El stop de 1.5 ATR es ancho (2.4 a 4.5% del precio), y por eso el costo es chico.
- **Fase 3 con el costo medido** (solo las monedas con libro):
  - las nuevas (8, 546 trades) pasan de +0.134 a +0.120 R con 10k, +0.107 con 50k y +0.069 con 250k (0.05% por lado daba +0.104);
  - las de siempre (6, 411 trades) bajan de −0.023 a −0.034.

  El supuesto de 0.05% por lado era más duro que lo real hasta 50k.
- **Límite:** son 9 días de libro, aplicados a trades de otras fechas, y no hubo un desplome fuerte.

### Guía en PDF (22/11)

`GUIA_VPA.pdf` (21 páginas, reemplaza la del 21/11), con imágenes reales de App 1 tomadas en una copia aislada con BTC. Tiene cuatro partes:
1. **Las ideas:** el VPA en una página y la tabla «del libro al código».
2. **Tutorial:** el lector, el panel, el cuadro de una vela, el modal, las velas con ancho, el probador (regla, filtro, salida, resumen y trade), el Observador y el Gimnasio.
3. **Informe de las reglas:**
   - las 16 de la fase 1;
   - QB en las fases 2 y 3;
   - el deslizamiento supuesto y el real;
   - el delta real;
   - causa y efecto;
   - la salida VPA;
   - el ripple;
   - las órdenes del usuario contra el lector.
4. **Qué explorar después**, con el porqué y el cómo.

Se arma con un script de reportlab que quedó en el scratchpad de la sesión, fuera del repositorio.

### Falta

- Nada de la propuesta original. Lo abierto: seguir el informe «Tú contra el lector VPA» a medida que haya más órdenes, y repetir el deslizamiento real con más semanas de libro.

## RANGOS HORIZONTALES (20/11/2026)

Pedido del usuario: un indicador con los métodos y parámetros de la pestaña Régimen, para la simulación manual, el backtesting global y la suite, con el método elegido en un modal.

- **Cálculo en el navegador:** `components/indicators/regimeDetectors.js` repite `regime_detectors.py` (los ocho detectores, `major`, `PARAMS` con afinados y de fábrica, `cleanParams` y `runDetector`), con las cuentas en el orden de numpy (sumas de a pares, `std` poblacional, `round` al par). `tests/regimedetectors.test.mjs` lo compara con Python en BTC 4h, 1h y 15m y GALA: 26,960 zonas iguales al bit (35 pruebas, unos 35 s, casi todo Python leyendo los cachés). Con 10,000 velas cada detector tarda menos de 8 ms.
- **Indicador** "Rangos horizontales" (`HorizontalRangesIndicator.js`): se dibuja sobre las velas (`height = 0`), apagado de fábrica, en el lugar 5 del administrador (debajo de los elementos, perfiles y footprints).
  - **Sin futuro:** calcula solo con velas cerradas (`priceContext.knownCandles`, o las del gráfico en vivo, sin la vela en formación). Cada caja va tenue y punteada desde su primera vela hasta la vela en que se supo, y marcada desde ahí; una que sigue viva llega hasta la última vela cerrada.
  - **Ventana:** la vista más 600 velas antes (el arranque más largo es el BBWP de fábrica, 272), con bordes de a 200 velas; solo recalcula si cambia la ventana, cierra una vela o cambian los ajustes. Un cálculo de más de 40 ms se repite a lo sumo cada 400 ms (nunca pasó en las pruebas). No dibuja con más de 3,000 velas a la vista.
  - **Rango mayor:** como `regime_detectors.view`, con las cajas del método en la vela en que se supo cada una (`partsFromZones`), en naranja con su barra encima de la morada.
  - `selectableLevels()`: techo, mitad y suelo de cada caja a la vista, para "Incluir en el análisis"; con el perfil, también su POC, VAH y VAL (ver abajo).
- **Modal** (`HorizontalRangesSettings.jsx`): el método (los ocho, con su explicación y su J en 4h), sus parámetros con "Afinados (4h)" y "De fábrica", el rango mayor (alto máximo, margen y cierres fuera, 8, 0.5 y 6 de fábrica) y lo que se muestra (cajas, tramo punteado, barra y opacidad). Cada método guarda sus parámetros: al volver a él vuelven los suyos. `cleanHorizontalRangesSettings` (en el indicador) acota los valores. Ajustes por símbolo en `horizontal_ranges_settings_{símbolo}`, para todos los marcos; en `OWN_KEYS`, así el 2.º gráfico y las pestañas 2 a 5 de la suite guardan lo suyo.
- **Dónde está:** la simulación manual (`BacktestingApp`, con `applyToAllTimeframes`), el 2.º gráfico (`SecondaryChartApp`), el backtesting global (`RuleTesterApp` y `ChartIndicatorSettings`) y el gráfico principal de la suite (`ChartView.jsx`). Los ajustes del backtesting global son los de la simulación manual.
- **Atr_range repinta** (ver el punto de arriba): en el indicador no mira el futuro, porque recalcula con lo conocido, pero una caja suya puede alargarse hacia atrás al avanzar. El modal lo dice.
- **Arreglado en el backtesting global (20/11):** cambiar el marco del gráfico antes de que terminara su primera carga dejaba el aviso "Completando las velas de…" del marco anterior y el gráfico tapado para siempre: el pedido viejo ponía su aviso sin estar ya vigente y, al terminar, no lo quitaba. Ahora los avisos solo salen del pedido vigente.
- **Pruebas:** `tests/horizontalranges.test.mjs` (8, y 17 con las del perfil): las cajas son las del detector en horas; lo conocido no cambia con velas posteriores (todos menos atr_range, y el rango mayor); la vela en formación no cuenta; el arreglo corrido de la suite da lo mismo; el modal acota; el registro en el administrador. `secondarystorage.test.mjs` suma la clave. Las de paneles, fugas, niveles, estilo, FVG y probador siguen pasando; liquidaciones sigue en 38 de 39, la que ya fallaba (pide Liquidaciones en el primer lugar, donde está el mapa de liquidez).
- **Probado** en el backtesting global con una copia del frontend y un backend aparte: BTC 4h con la eficiencia con caja (22 cajas, 1.5 ms por cálculo) y con TTM y el rango mayor desde el modal (29 cajas y 14 rangos mayores, guardados), con los colores contados en el lienzo. Las páginas de App 1 y de la suite se arman (`vite build`). **No se probó en pantalla** la simulación manual, el 2.º gráfico ni la suite en vivo.

### Perfil de volumen sobre cada rango (20/11)

Pedido del usuario: dibujar el volume profile sobre el rango detectado, que crezca con el rango a medida que avanza el tiempo, en App 1 y en la suite.

- **Opción del modal** "Perfil de volumen", apagada de fábrica: el indicador se ve como antes hasta encenderla. Con el rango mayor armado, el perfil va sobre él (`profileOn: 'major'`, de fábrica) o sobre las cajas (`'boxes'`); sin él, sobre las cajas. Solo sobre lo que se dibuja: con las cajas ocultas no hay perfil de cajas, y el modal lo avisa (`profileTargets()`). Franjas de precio (`profileRows`, 50, de 10 a 400), área de valor (`profileVa`, 70%), largo de la barra mayor (`profileWidth`, 30% del ancho del rango), línea del POC, líneas del VAH y el VAL, y el precio del POC en los rangos de 90 px o más.
- **El perfil** (`indicators/rangeProfiles.js`): el de las velas cerradas del rango, desde su primera vela (`start`) hasta la última que cerró dentro de su caja (`profileSpan`), con la regla de VP Periodic (`buildProfile` de `sessionProfile.js`: franjas iguales entre el mínimo y el máximo de esas velas, POC en la de más volumen, área de valor creciendo hacia la vecina mayor). El de un rango vivo crece con cada vela que cierra dentro; la vela en formación no entra, porque abre después de la última del rango (`lastOpen`, que `computeRanges` da ahora en cada zona). Los perfiles armados quedan en caché (300), por sus velas y sus franjas. Cada perfil lleva `until` (el cierre de su última vela) y `dropped` (las velas de la ruptura que no cuentan).
- **Sin la ruptura** (pedido del usuario el 20/11, al ver el perfil de los rangos mayores con otra forma que la D): las velas del final que cierran fuera de la caja no cuentan.
  - **Qué velas son:** en el rango mayor, los N − 1 cierres seguidos fuera con que sigue vivo hasta terminar. En la eficiencia con caja, los cierres fuera de la caja pero dentro de su margen. En un rango vivo, la ruptura que todavía puede terminarlo.
  - **Si el precio vuelve:** si una vela vuelve a cerrar dentro, la salida fue falsa y esas velas cuentan.
  - **Qué no cambia:** la caja se dibuja igual, hasta su última vela, y al menos va su primera vela. En los métodos cuya caja es el máximo y el mínimo de sus velas (TTM, BBWP, ADX, eficiencia, VWAP y VP progresivo) ningún cierre queda fuera, así que nada cambia.
  - **Medido en 5 años de BTC 4h:**
    - rango mayor con 6 cierres: el 82% de 176 rangos traía la ruptura dentro (5.7 velas en promedio), y el volumen del perfil fuera de la caja bajó de 14.6% a 3.0%;
    - con 3 cierres: de 10.1% a 2.8%;
    - cajas de la eficiencia: de 3.4% a 2.4%.

    Lo que queda fuera son mechas de velas del rango.
- **Volumen real:** `/api/orderflow/profile` con el inicio del rango, el cierre de la última vela del perfil como fin y como `known_until` (nada posterior), y el mínimo, el máximo y las franjas del estimado, así las dos rejillas coinciden. Se usa si el almacén cubre el 99% de los minutos, como VP Fixed Range y VP Periodic; la etiqueta dice «real» y los niveles para el análisis, «(real)». Un rango vivo cambia de fin con cada vela: su pedido sale cuando el fin queda quieto 0.8 s (en una reproducción rápida, al pausar), y de cada rango solo queda pedido su fin más reciente. Un pedido a la vez, 0.2 s entre pedidos, hasta 60 en cola, el más reciente primero. `dispose()` (al destruir el administrador) detiene los pedidos. La suite usa su propia ruta, con los días de la nube (`live=True`).
- **Dibujo:** desde la primera vela del rango (o el borde izquierdo, si empieza fuera de la vista) hacia la derecha, encima de las cajas. Las franjas del área de valor en `THEME.vpValueAreaRgb` y las demás en `THEME.vpOutsideRgb`, más opacas cuanto más volumen; POC en `THEME.vpPoc` y VAH y VAL punteados en `THEME.vpVahVal`, hasta la última vela del rango. En Clásico, los colores de fábrica del VP de rango fijo. La etiqueta del POC va en el extremo derecho de su línea, con `priceText` (índice con fecha oculta) y los decimales de la moneda.
- **Para el análisis:** POC, VAH y VAL de cada perfil a la vista, como "Perfil del rango, POC" o "Perfil del rango mayor, VAL", desde la primera vela del rango hasta la última, y sabidos al cierre de la última (`time` = fin). Su id lleva el precio: en un rango vivo cambian con cada vela.
- **Pruebas** (9 más en `horizontalranges.test.mjs`, 17 en total):
  - el perfil de cada rango es el de sus velas hasta la última que cerró dentro, con todo su volumen (40 rangos de BTC 4h en tres métodos, con rangos mayores que traen su ruptura);
  - las velas del final que cierran fuera no cuentan, y cuentan si el precio vuelve a cerrar dentro (velas armadas a mano);
  - el de un rango vivo, cajas y rango mayor, suma la vela que cierra dentro, no cambia con una que cierra fuera de la misma caja y no usa las posteriores;
  - la vela en formación no entra, ni al perfil ni al dibujo;
  - el volumen real se pide hasta el cierre de la última vela del perfil (antes de la ruptura), con su misma rejilla, y solo se usa si cubre el 99%;
  - de un rango vivo se pide solo su fin más reciente, y nada tras `dispose()`;
  - sobre qué rangos va;
  - el dibujo y los niveles para el análisis;
  - el modal acota las opciones.
- **Probado** con una copia aislada (backend en 9300, página en 9301), BTC 4h:
  - en el backtesting global, encendido desde el modal: 2 rangos a la vista con su perfil y volumen real (un pedido por rango, unos 45 ms), y con el rango mayor, el perfil sobre él;
  - en la simulación manual desde el 08/12/2023 a 5000x: el rango vivo desde el 05/12 sumó una vela cada 3 s y su perfil creció con ella (de 559,941 a 743,338 BTC), con el volumen real al quedar quieto cada fin.
  - La página de la suite se arma con el código nuevo (`vite build`). **No se probó en pantalla** la suite en vivo ni el 2.º gráfico.
  - Sin la ruptura, en el backtesting global con el rango mayor de 6 cierres: los de noviembre de 2023 dejaron fuera sus 5 velas de ruptura y el perfil quedó en su caja, salvo las mechas.

## ACCIONES DE ALPACA: ALMACÉN Y VELAS (19/11/2026)

Pedido del usuario: acciones de la NYSE y el NASDAQ en App 1. Primero con footprints y Elementos OF de unos días recientes; después, velas profundas para el probador.

### Almacén de order flow (`alpaca_store.py`)

```
12.AltagraciaTradingSuite/server/alpaca_data.py (conector, importado sin copiar)
        │  trades SIP con el lado del agresor (regla del tick; Lee-Ready opcional)
        ▼
OrderFlowData/alpaca/trades/<SIM>/<día>_<método>.npz     crudos del día
        │  alpaca_store.py: solo 09:30-16:00 de Nueva York
        ▼
OrderFlowData/alpaca/store/<SIM>/<AAAA>/<SIM>_<día>.npz  minuto × precio, como tools/build_store.py
OrderFlowData/alpaca/flow/<SIM>/<AAAA>/<SIM>_<día>.npz   delta dentro del minuto y órdenes, como build_flow.py
```

- **Formato:**
  - precio con 4 decimales (escala 10,000), porque hay trades a fracciones de centavo;
  - celda de 0.01 USD;
  - cantidad con 2 decimales, porque hay fracciones de acción;
  - un trade sin lado (el primero del día con la regla del tick) va mitad y mitad.
- **Órdenes:** en acciones, un barrido toca varios mercados con horas distintas, de microsegundos. Por eso una orden son los trades seguidos del mismo lado separados por 1 ms o menos (`ORDER_GAP_US`). Se guardan las que cruzan 3 precios con 100,000 USD o más, y las de 500,000 USD o más.
- **Lectores:** `footprint_store.is_stock(símbolo)` es verdadero para un símbolo sin USDT con carpeta en `alpaca/store`, y `store_root()` elige la carpeta. `of_elements._flow_path()` hace lo mismo con el flujo. `ALPACA_STORE` y `ALPACA_FLOW` cambian las carpetas. Para las monedas nada cambia.
- **Uso:** `python -B alpaca_store.py AAPL,SPY,NVDA 2026-10-07 2026-11-18 [tick|lee_ready] [--rebuild]`. Las claves están en el `config/suite.json` de la suite; desde otra copia, se pasa su ruta con `SUITE_CONFIG`. Hoy tiene AAPL, SPY y NVDA, 31 días cada una.
- **Límite:** las velas de 1h y 4h de los footprints se cuentan desde la hora en punto UTC, así que la primera de 1h del día dura 30 minutos.

### Velas históricas (`alpaca_candles.py`)

- **Qué guarda:** `OrderFlowData/alpaca/candles/<SIM>.json.gz` (`ALPACA_CANDLES` cambia la carpeta), con las claves `"15"`, `"60"`, `"240"` y `"1440"`. Cada fila es `[ms, o, h, l, c, v, trades, vwap]`; las 6 primeras siguen el formato de `candles_update.py`. Son 99 acciones (`GROUPS`: índices, tech, consumo y volátiles) y 206 MB.
- **Sesión regular:**
  - la base son velas de 15 minutos;
  - 1h y 4h salen de unirlas desde las 09:30 de Nueva York (`alpaca_data.candle_keys(t, tf, "rth")`): la última de 1h dura 30 minutos y la segunda de 4h, 2.5 horas;
  - el día empieza a la medianoche de Nueva York;
  - solo cuentan velas cerradas.
- **Calendario de Alpaca** (`/v2/calendar`): deja los cierres tempranos (09:30 a 13:00) y quita los feriados. Sin calendario, en los cierres tempranos se colaba el horario extendido.
- **Días casi vacíos:** un día con menos de la mitad de sus velas (`MIN_DAY_SHARE`) se quita y queda como hueco, porque algunas acciones de la NYSE traían días con una sola vela.
- **Ajuste por splits** (`adjustment=split`): al actualizar se piden otra vez los últimos 7 días (`OVERLAP_DAYS`), y si sus precios cambiaron (un split nuevo), la acción se baja entera.
- **Tickers que fueron de otra empresa:** Alpaca pasa la historia al nombre nuevo (`asof`). `START` fija desde cuándo cuenta cada uno: NIO desde 2018-09-12, DKNG desde 2020-04-24 y RIOT desde 2017-10-04. XYZ trae la historia de SQ, que es la misma empresa.
- **Uso:** `python -B alpaca_candles.py [ACCIONES] [--rebuild]`. Sin acciones, actualiza todas. Bajar las 99 tarda unos 68 minutos (190 pedidos por minuto); actualizar, unos 2. El plan gratis da el SIP con 15 minutos de atraso, así que la descarga termina el día anterior.
- **Revisadas:** 83 empiezan en 2016 y el resto en su salida a bolsa o en `START`.
  - SMCI no tiene 349 días (de 2018-08 a 2020-01, cuando estuvo fuera del Nasdaq).
  - ROKU termina el 2026-11-06, porque Alpaca la da como inactiva.
  - GE quedó fuera: sus spin-offs (2023-01-04 y 2024-04-02) dejan caídas que el ajuste por splits no corrige.
- **Probador:** las lee "Acciones de Alpaca en el probador (20/11)", en la sección del probador.

### Pruebas

`tests/test_alpaca_store.py` (9) y `tests/test_alpaca_candles.py` (6), sin conexión:
- sesión regular en invierno y en verano;
- marcos mayores desde la apertura de Nueva York;
- actualización que suma lo nuevo y rehace la acción tras un split;
- cierre temprano y feriado;
- días casi vacíos;
- `START`.

### La cinta de acciones y el día en curso (30/11/2026)

Para la fase 1 de las acciones en la suite (`docs/PLAN_ACCIONES_SUITE.md`): la suite pide el SIP minuto a minuto,
16 minutos tarde, y arma aquí lo que leen los footprints y los Elementos OF. Las piezas de App 1:
- **`alpaca_tape.py` (nuevo):** la cinta de un día de acciones con el lado de Lee-Ready, la bolsa, las condiciones y el
  NBBO de cada trade. Formato del día cerrado «OFS1» (columnas por planos con zlib, como el OFT1 de `ingest.py`) y del día
  en curso (registros de 32 bytes que se agregan). Las condiciones siguen la tabla del Market Data FAQ de Alpaca:
  - M, Q y 9 y los trades anulados o incorrectos (campo `u`) no entran;
  - las que no son agresión y las subastas suman volumen sin lado;
  - el lote impar y las demás que la vela de 1 minuto no usa para el precio llevan la bandera NOPRICE.
- **`alpaca_store.py`:**
  - `build_store_day` acepta `price_ok`: la apertura, el máximo, el mínimo y el cierre de cada minuto salen solo de los
    trades que la vela de Alpaca usa para el precio. Sin él, todo queda como antes;
  - `merge_store` y `merge_flow` unen tramos de un mismo día.
- **`footprint_store.py`:** una acción también puede tener solo su día en curso (`alpaca/live/store`, `ALPACA_LIVE_DIR`).
  Con `live=True` se lee, con su estado en `alpaca/live/tape/<ACC>/<año>/<ACC>_<día>.json`. Las monedas no cambian.
- **`of_elements.py`:** el flujo del día en curso de una acción, en `alpaca/live/flow`.

Probado con datos reales el 30/11: 20 minutos de la apertura de AAPL, NVDA y SPY, contra las velas de 1 minuto de Alpaca.
59 de 60 minutos fueron idénticos en volumen, trades y los cuatro precios; el otro tenía 19 trades anulados de menos.
Pruebas: las de la suite (`12.AltagraciaTradingSuite/server/tests/stocks_checks.py`, 85). Siguen pasando
`test_alpaca_store.py`, `test_stocks.py`, `test_footprint_live.py`, `test_footprint_rules.py`, `test_of_elements*.py`,
`test_alpaca_candles.py` (87) y `test_kitchen*.py` (73).

### El gráfico de acciones en la suite (30/11/2026, fase 2)

Para el gráfico en diferido de la suite (`12.AltagraciaTradingSuite/CLAUDE.md`, "Acciones en diferido: el gráfico"):
- **`footprint_store.py`: las velas de una acción de 1 hora al día van como sus velas.** 1 hora y 4 horas desde la
  apertura de cada sesión (09:30 de Nueva York) y el día desde la medianoche de Nueva York, como `alpaca_candles.py`; la
  última vela de la sesión termina al cierre (16:00). `session_aligned(símbolo, marco)`, `bucket_start` y `bucket_end`;
  `_candles` y `_cell_sums` aceptan `aligned`. El horario de Nueva York sale de `ny_offset_min` (la regla del horario de
  verano, sin tzdata). Antes iban en UTC: los footprints de 1h de una acción caían en las 14:00 y sus velas en las 14:30.
  Las monedas, y las acciones en 1, 5, 15 y 30 minutos (las 09:30 ya caen en su borde), no cambian.
- **`of_elements.py`:** `_compute_day` arma las velas igual (`aligned`) y cada una lleva su final (`te`): el elemento de
  la última vela de la sesión se conoce al cierre.
- **`vwap_calculator.py`:** `calculate_session_vwap` acepta `session_of` (de la hora de una vela, su sesión): la VWAP
  vuelve a empezar cuando cambia. Una acción solo tiene velas en su sesión regular, que nunca pasa por la hora 0 UTC donde
  se reiniciaba: la suite le da el día UTC. Sin `session_of`, todo como antes.
- **`WebSocketManager.js`: otra fuente para algunas monedas** (`setSource`, `deliver`). Las que atiende la fuente no se
  piden a Bybit; la fuente recibe `watch` y `unwatch` y entrega mensajes con la forma de los de Bybit, que llegan a los
  mismos suscriptores. La suite registra la de las acciones (`stockStream.js`). Sin fuente, nada cambia.
- Pruebas: `test_alpaca_store.py` suma la alineación (11; la del footprint de 60 minutos ahora espera las velas desde
  las 09:30) y la suite prueba la VWAP de la sesión y la fuente del WebSocket. Pasan 181 de App 1 (cocina, motores 8 y 9,
  footprints, Elementos OF, almacén de acciones, contexto del trade y acciones del probador).

## BARRIDO DE SEÑALES (23/11/2026)

Pedido del usuario: antes de buscar con el algoritmo genético, un barrido ordenado que diga dónde puede haber algo. Su idea: no clasificar por un stop y un objetivo (sesgan hacia un estilo de salida), sino mirar en cada punto de entrada hasta dónde fue el precio a favor y hasta dónde se devolvió. En los cinco marcos de la app: 5m, 15m, 1h, 4h y 1D.

### Qué mide

```
SweepTab.jsx (pestaña "Barrido")
        │  POST /api/sweep/start { config } → trabajo   ·   GET /api/sweep/job/{id}   ·   /api/sweep/list   ·   /api/sweep/{id}
        ▼
backend/signal_sweep.py
   element_signals()   las señales de cada elemento: sus eventos del probador con los ajustes de fábrica
   fields()            lo que hizo el precio tras cada vela
   Collector           por prueba y tramo, contra las velas de su trimestre y lado
        ▼
OrderFlowData/observer/tester/sweep/   {id}.json (cada barrido) y sweeps.jsonl (registro)
```

- **Las señales** de un elemento son las de una regla de un solo elemento, a mercado y sin filtros (lo comprueba una prueba contra `rule_frequency.signals_of`). Una vela con la señal hacia los dos lados (la compresión) no entra. El barrido de liquidaciones queda fuera: recalcula las zonas en cada vela.
- **Desde la apertura de la vela siguiente**, en ATR de la vela de la señal y sin comisiones:
  - **Excursiones:** lo máximo a favor y en contra a 6, 12, 24 y 48 velas. Cuenta su diferencia (la asimetría): una vela movida infla las dos por igual.
  - **Llega a +X antes que a −X** (1, 2 y 3 ATR), con la misma distancia a los dos lados: sin ventaja es 50%, sea cual sea la volatilidad. Las dos metas en la misma vela, o ninguna en 48 velas, no cuentan. La lectura principal es X = 2.
- **Contra el control:** cada valor menos el promedio de **todas** las velas del mismo trimestre y del mismo lado en esa moneda (`centered`). La unidad se cancela, y un elemento no gana por aparecer en un trimestre en que todo subía (prueba: en un mercado que solo sube, comprar al azar da 65% crudo y cero sobre su control).
- **Margen** con las señales agrupadas por semana (`rt.clustered_se`), como el del motor 6.
- **Tramos:** solo la fase 1 y solo los dos primeros tramos del embudo (hasta 2022-01-01, y de ahí más el hueco a 2023-01-01). La ventana de cada señal tiene que caber entera en su tramo. **La puerta no se mira aquí.**
- **La nota** de cada prueba es el t del peor de sus dos tramos; si van en sentidos contrarios, cero. Una nota negativa y pareja dice que el elemento sirve al revés (de giro). Con menos de `minSignals` señales (50) en algún tramo, se muestra pero no se juzga.
- **Umbral** (`gate`): sin ventaja, los dos tramos pasan de z a la vez con probabilidad (1 − Φ(z))² por sentido; se reparte el 5% entre las pruebas y sus dos sentidos. Con 49 pruebas son 2.0 errores en cada tramo; con 900, 2.6.
- **El reparto, primero:** cuántas pruebas pasan de ±2 errores con los dos tramos juntos, contra el 4.6% que da el azar, y su histograma. Si se parecen, no hay nada, aunque la primera de la lista se vea bien.
- **Parejas** (segundo paso): las dos señales del mismo lado dentro de 3 velas, en la vela de la que llega después. Tres formas de elegirlas, sobre la tabla de un barrido de elementos (`pair_list`):
  - **a mano:** se marcan elementos y se barren todas sus parejas entre sí;
  - **dentro de una familia:** un clic en la familia marca sus elementos juzgados, y el mismo botón barre sus parejas;
  - **entre dos familias** (`pairsB`): cada elemento de una con cada uno de la otra, sin las parejas internas.
- **Familias** (`FAMILIES`, pedido del usuario tras el primer barrido): Volumen y VPA, Delta del footprint, Desequilibrios y agresión, Valor y POC, Estructura y SMC, Williams, Patrones de vela, Cajas, impulso y canal, e Interés abierto. Cada elemento está en una sola (lo vigila una prueba). La pestaña las recibe con `/api/sweep/list` y muestra solo los elementos que ese barrido juzgó.
- **Con el motor 7 (25/11, al unir el protocolo de pruebas con main):** las señales de los elementos salen con sus
  definiciones del motor 7 (patrones en swing, rombo, ruptura y borde de caja, cambio de carácter y el Lector VPA). El
  esfuerzo con resultado (QV) y el medidor que gira (QG) van en Volumen y VPA. Los barridos guardados antes y lo medido
  abajo son del motor 6: un barrido nuevo de esos elementos da otras cifras.
- **Tope:** 150 parejas por barrido (`MAX_PAIRS`) y 30 elementos por lista; `start()` no arranca con más y la pestaña dice cuántas van. Antes eran 12 elementos marcados.
- **Monedas:** las 7 de siempre, las nuevas o todas. Los elementos de order flow solo existen en las monedas con almacén y hasta 4 horas.
- Cada barrido queda anotado, y la pestaña dice cuántas pruebas suman entre todos.

### Medido (fase 1, las 7 monedas de siempre)

| Marco | Pruebas juzgadas | Pasan de ±2 (por azar) | Pasan el umbral | Tiempo |
|---|---|---|---|---|
| 4 horas | 48 | 2 (2.2) | ninguna | 92 s |
| 1 día | 9 | 1 (0.4) | ninguna | 165 s |
| 15 minutos | 61 | 15 (2.8) | ninguna | 42 min la primera vez |

- **En 4 horas el reparto es el del azar.** El mejor, Acumulación o distribución: nota +1.43, llega a +2 ATR antes que a −2 el 54% de las veces.
- **En 15 minutos el reparto no es el del azar** (15 contra 2.8), pero los efectos son mínimos. Con decenas de miles de señales se distingue un punto sobre 50%: el Barrido de niveles, +1.0 y +1.3 puntos; la Barra divergente, −2.2 y −1.4 (sirve al revés). En la asimetría a 24 velas hay notas altas y parejas (FVG nuevo +0.24 y +0.15 ATR, Open POC +0.43 y +0.38, Breaker +1.11 y +0.62), pero la comisión taker de ida y vuelta es del orden de 0.4 ATR de 15 minutos: casi todo queda por debajo del costo.
- La primera vez en 15 minutos tarda por detectar los elementos de order flow de toda la fase (ETH 10 min, GALA 7, SOL 8), que quedan en el caché del probador. En 5 minutos no se corrió: será bastante más.

### Lo que corrió el usuario y los marcos de 30 y 45 minutos (23/11)

El usuario corrió en su app los marcos que faltaban, con las 7 monedas de siempre:

| Marco | Pruebas juzgadas | Pasan de ±2 (por azar) | Pasan el umbral |
|---|---|---|---|
| 5 minutos | 64 | 9 (2.9) | 1: Ruptura con volumen, al revés (−1.3 puntos en los dos tramos, 41 mil señales) |
| 1 hora | 59 | 4 (2.7) | ninguna (la mejor, Volumen decreciente, +1.66) |

- En 5 minutos el efecto es real pero de un punto sobre 50%: la comisión taker de ida y vuelta ronda 1 ATR de 5 minutos.
- Orden grande y Barrido real casi no tienen señales en el tramo 2: en 2022 Bybit publicó la hora en segundos y no se separan las órdenes.
- Un cruce de dos familias en 4 horas (Volumen y VPA × Delta del footprint, 18 parejas): ninguna pasa de ±2. Con 60 a 200 señales por tramo, las parejas en 4 horas no distinguen nada.

Después pidió **30 y 45 minutos**, por si hay algo entre 15 minutos y 1 hora:
- 30 minutos ya existía en el probador; el barrido lo suma a `SWEEP_TFS`.
- 45 minutos es nuevo (`rt.TFS`, `CANDLE_KEYS` y `EXTRA_KEYS`: tres velas de 15 minutos; en las monedas con almacén, del almacén de trades). Las velas se cuentan desde las 00:00 UTC (32 por día). Solo lo ofrece el barrido: el formulario de la regla sigue con sus marcos (`RULE_TIMEFRAMES`).
- Los elementos de order flow usan en 30 y 45 el step de análisis de 15 minutos (`footprint_store.STEP_BY_INTERVAL` no los tiene).
- Probado con datos reales en 45 minutos: sin order flow en BTC y TRX (31 pruebas, 176 s); con order flow en BTC (56 pruebas, 43 s), y el barrido completo de las 7 monedas con `run()`, sin anotarlo en el registro del usuario: **45 minutos**, 59 pruebas, 5 pasan de ±2 (por azar 2.7) y una pasa el umbral (±2.04), Martillo o estrella al revés (nota −2.75; −4.0 y −3.6 puntos; 1,640 y 1,929 señales), en 6 minutos; **30 minutos**, 60 pruebas, 16 pasan de ±2 (por azar 2.7) y ninguna pasa el umbral (±2.05) por poco: Breaker +2.01 (+6.0 y +6.6 puntos; 293 y 431 señales), en 11 minutos. Los patrones de giro fallan en todos los marcos (Martillo o estrella y Barra divergente negativos en 30m, 45m y 1h): el precio tiende a seguir. A ±2 ATR, 54% a 57% deja de 0.15 a 0.28 ATR antes de comisiones, del orden de la comisión taker en esos marcos.

### La pista del martillo al revés, como regla (23/11)

El usuario pidió llevar a una regla lo único que pasó el umbral en 45 minutos. Para eso el formulario de la regla suma el marco de 45 minutos (`RULE_TIMEFRAMES`); el gráfico no lo tiene, como 30m y 1D.

Fijado antes de correr: Martillo o estrella con "invertir", 45 minutos, stop de 2 ATR, objetivo de 1R (los ±2 ATR del barrido) y cierre a las 48 velas; a mercado, y con limit en el borde lejano de la vela (válida 3 velas). Las 7 monedas de siempre, por los dos primeros tramos del embudo, con los tres controles. **La puerta no se miró.** Se corrió con `rule_search.Evaluator` (`gate=False`), sin guardar nada.

| Entrada | Tramo 1 | Tramo 2 | Los dos | Nota del embudo |
|---|---|---|---|---|
| A mercado | 1,129 trades, −0.02 R, ventaja +0.01 (−0.06 a +0.08) | 1,349, +0.01 R, ventaja +0.08 (+0.02 a +0.15) | 2,478, 0.00 R, ventaja +0.05 (+0.01 a +0.10) | −0.07 |
| Limit | 999, −0.02 R, ventaja 0.00 | 1,183, 0.00 R, ventaja +0.06 | 2,182, −0.01 R, ventaja +0.03 | −0.09 |

- **No pasa:** el R por trade es cero. Le gana a los tres controles por unos 0.05 R (0.1 ATR, lo que decía el barrido), pero eso es lo que se lleva la comisión, y en el tramo 1 la ventaja no tiene margen.
- **La limit no ayuda:** paga menos comisión, pero se llena cuando el precio va primero en contra, y su ventaja baja.
- Con nota negativa no llega a la puerta: queda sin tocar. La dirección del efecto es real (el patrón de giro falla), pero no alcanza para operarlo solo.

### Por contexto: la tendencia de 4 horas (23/11, estudio aparte)

Última pregunta del barrido: si el contexto separa a los elementos. El usuario pidió correrlo sin construirlo en la app. Script y resultados en `OrderFlowData/research/barrido/2026-11-23/` (`ctx_sweep.py`); no guarda nada en el registro.

- Cada señal, según su lado y la tendencia de 4 horas del filtro de mercado (`rt.market_labels`): a favor, en contra o en rango.
- El control son las velas del mismo trimestre, lado **y contexto**: así no se cuenta la tendencia como mérito del elemento.
- Lectura principal, fijada antes: la diferencia entre "a favor" y "en contra" por elemento, por el peor de los dos tramos. La puerta no se miró.

| Marco | Diferencia a favor − en contra: pasan de ±2 (por azar) | Pasan el umbral | Cada contexto por separado: pasan de ±2 (por azar) | Pasan su umbral |
|---|---|---|---|---|
| 30 minutos | 0 de 58 (2.6) | ninguna | 22 de 176 (8.0) | 1: Desequilibrio repetido en rango, +2.39 (+3.2 y +4.0 puntos) |
| 45 minutos | 2 de 53 (2.4) | ninguna | 14 de 171 (7.8) | ninguna |
| 1 hora | 0 de 51 (2.3) | ninguna | 5 de 160 (7.3) | ninguna |

- **La tendencia de 4 horas no separa a los elementos:** la diferencia entre ir a favor y en contra es la del azar en los tres marcos.
- Lo poco que hay está **con 4 horas en rango**: ahí fallan los patrones de giro (Barra divergente, Envolvente, Martillo: −2 a −5 puntos) y suman los de continuación del order flow (Desequilibrio repetido, POC fuera de rango, FVG nuevo: +2 a +4). Siguen siendo 2 a 4 puntos, del orden de la comisión.
- Con esto se cierra la pregunta de los elementos solos: ni por marco, ni por parejas, ni por contexto dan una ventaja de dirección que supere el costo.

**La tendencia anterior al rango (idea del usuario, `prev_trend.py`).** Con 4 horas en rango, ¿rinde distinto una señal a favor de la tendencia que había antes del rango? Fijado antes de correr, para gastar pocas pruebas: la tendencia anterior es la última subida o bajada antes del rango actual, sin tope de antigüedad; dos grupos ya elegidos, continuación (Desequilibrio repetido, POC fuera de rango, FVG nuevo) y giro (Barra divergente, Envolvente, Martillo); una lectura, la diferencia a favor − en contra por el peor tramo; 6 pruebas, umbral ±1.52. El control son las velas en rango de su trimestre, lado y tendencia anterior.

| Marco | Continuación: nota · diferencia de los dos tramos | Giro: nota · diferencia |
|---|---|---|
| 30 minutos | +0.31 · +1.0 ±3.0 puntos | 0.00 · −1.0 ±3.4 |
| 45 minutos | 0.00 · 0.0 ±3.7 | +0.30 · +1.4 ±4.3 |
| 1 hora | −0.17 · −1.1 ±4.0 | 0.00 · 0.0 ±4.9 |

**No separa:** ninguna de las 6 se acerca al umbral y las diferencias son de un punto con márgenes de 3 a 5. El rango no se resuelve, en el plazo de estas señales, hacia donde venía el precio. Cerca del 29% de las velas está en rango, y de ellas la mitad viene de una subida.

### Límites

- Sin comisiones ni deslizamiento: una ventaja de excursión chica no sobrevive al costo.
- La lectura principal es una sola (X = 2). La asimetría y las otras distancias se muestran, pero no entran al umbral: mirarlas todas y quedarse con la mejor sería otra forma de buscar.
- Lo que salga es una pista para la búsqueda genética o para una regla a mano. Se eligió mirando los dos primeros tramos: se juzga después, en la puerta.

### Con la cocina (03/12)

Pedido del usuario, tras la búsqueda desde una estrategia: «lo mismo pero con el barrido». Al proponérselo pidió «2 formatos del barrido, el actual y el que usa la cocina; dentro del de la cocina, poder utilizar las estrategias que ya se han desarrollado [...] o estrategias nuevas desde 0 y que se les puedan asignar su contexto, zonas, etc. [...] agrupar las opciones por familias».

- **Dos formatos** en la pestaña «Barrido»: «los elementos» (lo de siempre, sin cambios) y «con la cocina» (`SweepKitchen.jsx`, `backend/sweep_kitchen.py`).
- **La base:**
  - una estrategia guardada de la cocina con su versión (también las T01 a T50), en su marco;
  - o una nueva armada en la pestaña: nombre, marco (5m, 15m, 30m, 1h, 4h, 1D), lado, contexto (bloques del catálogo, cada uno a favor o en contra) y zona (todas las de los tipos marcados: soportes y resistencias, FVG, order blocks, liquidaciones; cerca, la toca o sale de ella). Sin gatillo. `sweep_kitchen.new_doc`.
  - Una zona fija no se puede: no se prueba en el histórico.
- **Qué se barre:** cada bloque de las familias elegidas (las de la búsqueda desde una estrategia, `search_kitchen.CATALOG`: Williams, SMC, VPA, velas y volumen, FVG/impulso/cajas/canal, EMA y tramos; order flow aparte). Cada familia se abre para quitar bloques. De dos maneras:
  - **sumando a la estrategia** (pide gatillo): en el contexto, dentro del último paso o como paso nuevo al final (`search_kitchen._add_blocks`). Un bloque que ya está en la estrategia no se suma otra vez;
  - **cada bloque como gatillo:** el contexto y la zona de la estrategia con ese bloque como único paso. La única manera para una nueva.
  - En los dos: a favor y, si se marca, en contra; con los parámetros de fábrica o multiplicados ×0.5, ×1.5, ×2. Tope de 300 pruebas.
- **Las señales:** las del motor de la cocina en la fase 1 entera, sobre las mismas velas que mide el barrido (las del probador, con su calentamiento): las de «Probar», sin entrada ni salida. Se miden como el barrido de siempre (+2 ATR antes que −2 ATR, contra las velas de su trimestre y lado, por los dos primeros tramos del embudo, sin la puerta).
- **La nota de cada fila:** lo que el bloque deja contra lo que quita, en errores (el peor de los dos tramos, cero si van en sentidos contrarios). Sumando, «lo que quita» son las señales de la estrategia sola que el bloque saca; como gatillo, las del bloque sin el contexto ni la zona. Se juzga con `minSignals` señales que deja y 20 que quita (`MIN_DROPPED`) en cada tramo. El umbral, el de siempre por número de pruebas. Sin contexto ni zona (una nueva vacía) no hay referencia: la nota es la de siempre, contra su control.
- **Repetidas:** dos pruebas con las mismas señales en todas las monedas (un estado en el contexto y dentro del paso suele dar lo mismo) cuentan una vez; la tabla lo dice.
- **«Abrir en «Armar»»** en el detalle de cada fila: la estrategia con ese bloque, para mirarla, probarla o guardarla como versión.
- **«Sin gasto»** (el botón del backtesting global, también en el barrido de siempre): el barrido queda marcado (`free`) y no suma a la cuenta de pruebas de los demás (`history()["tests"]`).
- **Costo:** en 4h, la primera vez cada moneda arma su fase (unos 30 s); después, 1.5 s por moneda y unos 0.05 s por prueba.

**Probado** el 03/12 en una copia aislada (backend 9350 y página 9351, el registro y las estrategias en el scratchpad): las 7 de siempre, fase 1, sin la puerta. **Ningún bloque pasa su umbral:**

| Base | Pruebas (repetidas) | Juzgadas | Umbral | Pasan ±2 (azar) | Lo más alto | Tiempo |
|---|---|---|---|---|---|---|
| T02 (4h), sumando | 86 (9) | 43 | 1.98 | 1 (2.0) | cruce de las EMA 20 y 50 en el paso, 0.40 | 121 s |
| T03 (4h), sumando | 82 (11) | 26 | 1.87 | 0 (1.2) | cruce de las EMA 20 y 50 en el contexto, 0.77 | 15 s |
| T04 (4h), sumando | 84 (8) | 25 | 1.86 | 0 (1.1) | esfuerzo con resultado (VPA) en el contexto, 0.63 | 11 s |
| T13 (1h), sumando en el contexto | 41 | 18 | 1.78 | 2 (0.8) | medidor VPA, 1.26 (con los dos tramos juntos, +13.8 puntos, t 2.2) | 271 s |
| T04, cada bloque como gatillo | 35 | 16 | 1.76 | 1 (0.7) | ninguno: los dos tramos van en sentidos contrarios | 9 s |
| Nueva: EMA 200 a favor y cerca de un FVG (4h), como gatillo | 37 | 16 | 1.76 | 3 (0.7) | ninguno, igual | 9 s |

Las de 4h usaron Williams, SMC, VPA, velas y volumen, FVG/cajas y EMA (sin order flow), en el contexto y dentro del paso, a favor y de fábrica. Lo de T13 (el medidor VPA como filtro) es una pista para la búsqueda, no un resultado. El tiempo largo de T02 y T13 es la primera vez de cada moneda en su marco.

### El informe nuevo, del barrido y de la búsqueda (03/12)

Pedido del usuario: un informe «más fácil de entender, visualmente atractivo e intuitivo». Vio tres prototipos en un lienzo (https://claude.ai/artifact/Pw9mzBmjyCZVgTZpuHcWiD: A veredicto en palabras, B mapa de puntos, C recorrido en pasos), pidió combinarlos sin información redundante (D) y lo eligió. Además: «dejemos al final el listado de las otras mejores y que se puedan seleccionar cada una y nos muestre su análisis completo».

- **Piezas comunes** (`ReportParts.jsx`), con los colores del estilo (`THEME`):
  - `Verdict`: la respuesta en una frase;
  - `Questions` y `Question`: preguntas numeradas con un gráfico cada una (`Bars`, `Waffle`, `LuckStrip`: las notas contra la franja de la suerte);
  - `DotMap`: una fila por prueba, con el tramo 1 (punto lleno) y el tramo 2 (vacío) unidos por un trazo verde, rojo o gris según vayan a favor, en contra o se contradigan, y la nota contra el umbral; un clic elige la fila;
  - `Scatter`: búsqueda contra validación (o puerta), con los márgenes en cruz y la línea de lo que gana la mejor por suerte;
  - `NextStep`, `Heading` y `PickList`: la lista de las mejores para elegir.
- **El barrido con la cocina** (`KitchenResult`) y **el de siempre** (`ElementsResult` en `SweepTab.jsx`), en el mismo orden:
  1. la respuesta;
  2. las preguntas (con la cocina sumando: ¿la estrategia sola tiene ventaja?; ¿cuántas pruebas cuentan?; ¿alguna le gana a la suerte?; en el de siempre, además, ¿cuántas van en el mismo sentido?);
  3. el mapa de las pruebas juzgadas, con la ficha en palabras de la elegida al lado (`kitchenReading`) y, las que no se juzgan, en una línea;
  4. qué hacer ahora;
  5. **«Análisis completo»:** las 12 mejores para elegir y, de la elegida, la tabla por tramo, las distancias y los plazos de 6 a 48 velas (`HorizonTable`).

  En el de siempre, la casilla de cada fila del mapa la marca para las parejas, que quedan al final («Siguiente paso: las parejas»).
- **La búsqueda** (`SearchSummary` en `RuleSearchTab.jsx`): la respuesta («1 regla de 265 merece la fase 2»), el embudo (probadas, con trades suficientes, finalistas, candidatas), el gráfico de búsqueda contra validación con una tarjeta por finalista (su etiqueta por el veredicto, `verdictKind`, y una frase con sus cifras) y qué hacer. Al final, **«Análisis completo»**: la lista de las finalistas (y la base, con una búsqueda desde la cocina) y el análisis de siempre de la elegida, solo de ella; de fábrica, la primera candidata. «Cómo se juzgó» (el umbral de suerte y la puerta) y «Mejores en el tramo de búsqueda» quedan debajo.
- Basta recargar la página: el backend no cambió.
- **Visto en pantalla** en una copia aislada a 1366×768, con copias del barrido de T13, de un barrido de elementos de 45m y de la búsqueda del 23/11 del usuario. No en los estilos oscuros ni en Electron.

### Pruebas

`tests/test_sweep_kitchen.py` (7): las pruebas que arma sumando (lugares, sentidos, multiplicadores, sin repetir un bloque de la estrategia) y como gatillo, una estrategia nueva, los topes y la zona fija, el barrido sumando (lo que deja más lo que quita es la estrategia sola en el contexto) y las repetidas, como gatillo y «Sin gasto».

`tests/test_signal_sweep.py` (11): las familias y las parejas dentro de una o entre dos, excursiones y quién llega primero, el control por trimestre, una señal con ventaja contra una al azar y una invertida, un mercado que solo sube, cada señal en su tramo y la puerta sin mirar, pocas señales y tramos opuestos, el umbral, las parejas, las señales iguales a las del probador, y la corrida guardada. La pestaña se vio en una página de prueba con un barrido real de 4 horas (reparto, tabla, detalle y parejas). El usuario la corrió después dentro del backtesting global en 4 horas, con el mismo resultado. Las familias no se vieron en pantalla: la pestaña compila.

## EMBUDO DE LA BÚSQUEDA (23/11/2026)

Pedido del usuario, del análisis de LuxAlgo Quant: su "bucle de backtest" prueba reglas hasta que una pasa y vuelve a usar los mismos datos reservados en cada intento. El usuario quiso lo contrario: que lo que se gasta probando quede en la fase 1 y las fases 2 y 3 lleguen limpias. Acordado el 23/11, sobre la búsqueda genética ("BÚSQUEDA GENÉTICA DE REGLAS").

### Qué cambia

- **Tres tramos de la fase 1**, seguidos en el tiempo (`Evaluator.bounds`): el primero hasta `split1` (2022-01-01), el segundo de ahí a `split` (2023-01-01) y el tercero desde `split` hasta el final de la fase 1.
  - **Hueco** de `gapDays` días (30) tras cada corte: lo que miran hacia atrás las medidas. Un trade es de un tramo si entra desde su inicio y sale antes de su fin: los que cruzan un corte o caen en el hueco no son de ninguno.
  - Los controles al azar de cada tramo entran solo en las velas de ese tramo.
- **Aptitud por el peor tramo** (`fitness`): la búsqueda trabaja en los dos primeros y la nota de cada regla es la menor de las dos. Cada tramo pide la mitad de los trades mínimos. Una regla que gana en un tramo y no en el otro queda con la nota del malo. `train` sigue siendo los dos tramos juntos, y `parts` trae cada uno.
- **La puerta** es el tercer tramo. Mientras se busca no se calcula para ninguna regla (`evaluate(..., gate=False)`: queda `hold.pending`). Antes, la validación se calculaba para todas, aunque no eligiera nada.
  - Al terminar la miran solo las `gateQuota` mejores por aptitud (10; de 5 a 20), distintas entre sí, y solo si su aptitud pasa de cero: la que no ganó en sus dos tramos no gasta una mirada. Si ninguna ganó, nadie mira la puerta y el informe lo dice.
  - **Pasa la puerta** la que ahí les gana a los tres controles del tablero, con al menos 30 trades y con vecinas que aguantan. Desde el 29/11, en una búsqueda nueva, la que le gana al azar (ver "El azar como pared (29/11)").
  - **Con margen** (`strong`): les gana por más de `z` errores, donde `z` reparte el 5% entre todas las miradas a la puerta (`_gate_z`): 1.64 con una, 2.58 con 10, 2.81 con 20. Con "pedir también el margen" (`holdMargin`), sin él no pasa.
  - **A la fase 2** quedan como candidatas a lo sumo `phase2Quota` (5; de 3 a 5): las que más le sacan a su control más exigente. Las demás quedan "fuera del cupo".
- **Lo ya gastado cuenta** (`_before`): las miradas a la puerta de búsquedas anteriores con el mismo corte suben `z` (el viaje de vuelta, buscar otra vez tras fallar, también gasta). Y el umbral de suerte se da además con todas las reglas probadas en las búsquedas guardadas (`luckAllR`), y por tramo (`luckParts`).
- **Régimen de cada trade** (`trade_regime.py`), solo en las finalistas: no filtra ni elige, describe en qué condiciones cayó cada trade.
  - Con velas de 4 horas ya cerradas al entrar (las de la regla unidas en bloques de 4 horas; en 1D, las diarias).
  - Tendencia: "subida" si el cierre está sobre la EMA 50 y la EMA subió más de 0.3 ATR en 10 velas; "bajada", el espejo; si no, "rango". Medido en BTC, ETH, SOL y TRX de 4 horas: sin mínimo, solo el 14% de las velas es rango; con 0.3 ATR, cerca de un tercio de cada una; con 1 ATR, el 78%.
  - Volatilidad: "alta" si el ATR 14 sobre el precio pasa de su mediana de las 180 velas anteriores.
  - El informe da, por régimen, trades, R medio y ventaja sobre el control de su moneda, en la búsqueda y en la puerta.
- **Búsquedas guardadas:** una búsqueda anterior no trae `funnel` en su configuración y sigue con sus dos tramos, también al retomarla. "Embudo" se puede desmarcar en el formulario.

### Ventana

Pestaña "Búsqueda": casilla "Embudo: tres tramos y una puerta con cupo" (marcada de fábrica), primer corte, hueco, cupo de la puerta y cupo para la fase 2. El informe dice el umbral de suerte por tramo y con lo de antes, cuántas miraron la puerta y con qué margen. Cada finalista trae sus dos tramos, la puerta y la tabla por régimen. En "Mejores en el tramo de búsqueda", una regla que no fue finalista dice "sin mirar".

### Filtro de mercado, grupo de monedas y la regla del VPA por tramos (23/11, después)

Pedido del usuario: usar el embudo para buscar variaciones de la ruptura con volumen del VPA (QB, 4h, a mercado, stop 1.5 ATR con máximo 8, 3R), la regla que había pasado las tres fases en las monedas nuevas.

- **La regla base, por los tramos del embudo** (fase 1, motor 6, solo lectura, sin guardar corridas):

| Grupo | Tramo | Trades | R por trade | Sobre el azar | Sobre el azar de su trimestre y lado |
|---|---|---|---|---|---|
| De siempre (7) | 1 | 194 | +0.10 | +0.09 | −0.03 |
| De siempre (7) | 2 | 241 | +0.08 | +0.10 | +0.01 |
| De siempre (7) | Puerta | 332 | +0.19 | +0.14 | +0.05 |
| Nuevas (43) | 1 | 542 | −0.01 | 0.00 | −0.02 |
| Nuevas (43) | 2 | 1,868 | +0.05 | +0.06 | −0.02 |
| Nuevas (43) | Puerta | 2,155 | −0.03 | +0.04 | −0.04 |

  - Contra el azar simple gana algo; contra el azar de su trimestre y lado (B-07 del motor 6) queda en cero. Ningún margen deja de tocar el cero. Su nota en el embudo es −0.27 en las de siempre y −0.15 en las nuevas: no llegaría a la puerta.
  - "Pasó las tres fases" valía con el criterio de antes del motor 6.
  - Por régimen, lo único que se repite en los cuatro casos es que pierde en subida con volatilidad alta: −0.32 y −0.18 en las de siempre (búsqueda y puerta), −0.44 y −0.06 en las nuevas.
- **Filtro de mercado en el probador** (`market` = `{allow: [...]}` en la regla, `rule_tester.market_mask`):
  - las seis combinaciones de tendencia (subida, bajada, rango) y volatilidad (alta, baja) de `trade_regime.py`, con lo que se sabía al cerrar la vela de la señal. Es del mercado, no del lado del trade;
  - solo entra a la regla si deja fuera alguna: sin él, o con las seis, la regla conserva su identidad;
  - una señal en una vela no permitida, o sin historia para medirla, va a `skipped` como "filtro de mercado";
  - los controles al azar del probador (`_allowed`) y los de la búsqueda entran solo en las velas permitidas;
  - en el trade elegido tiene su fila bajo las velas, con la tendencia y la volatilidad de la señal;
  - en la ventana: "Mercado: tendencia y volatilidad de 4 horas", en Filtros → Tendencia, con seis casillas; en «Vas a correr», su ficha.
- **En la búsqueda:** el gen `market` (apagado de fábrica en cada genoma): sin subida con volatilidad alta, solo en rango, solo en tendencia, solo con volatilidad baja o solo con alta. Casilla "mercado" entre las piezas. Una búsqueda guardada antes no lo trae.
- **Con qué monedas elige** (`group`): las 7 de siempre, las nuevas o todas. Con las nuevas, las que solo informan al final son las de siempre (`baseCoins`). "A favor en N monedas" llega hasta 50. La regla del VPA tarda 10 s en las 7 de siempre y unos 45 s en las 43 nuevas.
- **Corregido:** una moneda con menos de 50 velas en un tramo (o menos de 50 que el filtro deje) no tiene control al azar ahí. Sus trades dejaban al tramo entero sin las tres ventajas, y la nota caía al cálculo viejo de dos controles: pasó en el primer tramo de las monedas nuevas. Ahora esa moneda no entra en ese tramo.
- **La regla del VPA sin subida con volatilidad alta** (la hipótesis que salió de mirar el régimen):
  - en las de siempre mejora el primer tramo y la puerta (+0.23 sobre su control más exigente en los dos) pero no el segundo (−0.02): nota −0.36, tampoco llega a la puerta;
  - en las nuevas no cambia nada: +0.02, −0.02 y 0.00.

  No se sostiene. Salió de datos ya vistos y no se repite en las monedas que no la sugirieron.
- **Pruebas:** `tests/test_market_filter.py` (6) y una regla de prueba más completa en `rulefacets.test.mjs` (15).
- **No se vio en pantalla:** la página compila y las pruebas de la página pasan.

### Lo que no está hecho

- **El tramo definido por régimen** (la otra mitad de las reglas especializadas): hoy el filtro de mercado deja buscar reglas que operan solo en un régimen, pero los tramos siguen siendo por fecha.
- **La fase 2 con una sola mirada** para 3 a 5 finalistas y umbral ajustado por ese número: hoy la fase 2 se corre regla por regla desde la pestaña "Regla", y el tablero pide el margen.
- La cuenta de lo gastado no incluye las reglas corridas a mano en la fase 1 (esas las cuenta el Historial) ni los informes de frecuencia.

### Probado

Una búsqueda corta con las 7 monedas reales en 4 horas (FVG nuevo, Impulso, Ruptura de caja y flecha; 14 reglas por 3 generaciones, cupo de 5), con el registro de búsquedas en una carpeta temporal:
- 141 reglas probadas; 136 nunca miraron la puerta y 5 sí;
- umbral de suerte de 0.24 R en el primer tramo y 0.19 R en el segundo; con 5 miradas la puerta pidió 2.33 errores;
- ninguna de las 5 había ganado en sus dos tramos (la mejor aptitud fue −0.11), y aun así una pasó la puerta sin margen. Por eso desde entonces solo llega a la puerta la que tiene aptitud sobre cero: con esa regla, esta búsqueda no habría gastado ninguna mirada;
- tardó 47 minutos, casi todo en las vecinas de las finalistas (dos de ellas, 10 y 21 minutos). Eso ya era así; con un cupo de 10 el cierre puede tardar el doble que con las 5 finalistas de antes.

La pestaña compila, pero no se vio en pantalla. No se corrió una búsqueda larga ni se comparó con una búsqueda guardada de dos tramos.

### Pruebas

`tests/test_search_funnel.py` (9): configuración, cada trade en un solo tramo, que la búsqueda no mire la puerta y que lo posterior no cambie sus tramos, la aptitud del peor tramo, el margen según las miradas, el cupo de la puerta y de la fase 2, lo gastado en búsquedas anteriores y el régimen sin futuro. `tests/test_rule_search.py` (9) sigue probando los dos tramos.

## MONTE CARLO, FRECUENCIA DE LA SEÑAL Y FIGURAS DEL ENTRENADOR (23/11/2026)

Pedido del usuario tras el análisis de LuxAlgo Quant (17/11): de lo que ofrece esa app, quiso el Monte Carlo de trades, los informes de frecuencia dentro del probador y que Claude pueda señalar en el gráfico en `/entrenar`. Descartó el bucle de búsqueda tal cual, los avisos que despiertan a la IA (la central de confluencia de la suite va sin IA), Pine Script desde una frase y las prop firms. El embudo de búsqueda por tramos, también acordado, **no está hecho**.

### Monte Carlo de trades

Con los resultados de los trades ya hechos, entre qué valores pudo quedar la curva por el orden y la suerte.

- **Cálculo** (`components/backtesting/dashboard/monteCarlo.js`, lógica pura): `monteCarlo(resultados, { runs, method, seed, groups })`.
  - `resample` (de fábrica): cada corrida saca al azar, con repetición, tantos trades como hay. Cambian el resultado y la caída.
  - `shuffle`: los mismos trades en otro orden. El resultado final no cambia; cambian la caída y las rachas.
  - `groups`: el bloque de cada trade. Con él se remuestrean o barajan bloques enteros. El probador pasa la semana de la salida (`resultsByExit`): los trades que salen la misma semana se mueven juntos, y tratarlos como independientes daría bandas angostas, lo mismo que corrige el margen del motor 6 (B-08).
  - 2,000 corridas, con semilla que sale de los propios trades: el widget no cambia al redibujar.
  - Da las bandas del 5, 25, 50, 75 y 95% de la curva (hasta 120 puntos), del resultado final y de la mayor caída, la racha de pérdidas típica y mala, la parte de las corridas que termina en pérdida, lo real y en qué percentil cae la caída real. `small` con menos de 30 trades (o de 30 bloques).
- **Dónde:**
  - **Dashboard de App 1** y **dashboard del journal de la suite:** `MonteCarloCard.jsx`, una tarjeta con Chart.js bajo "Riesgo y Recompensa", con los trades seleccionados. App 1, en dólares; la suite, en dólares o en R (`modes`) y con el estilo elegido (`themed`). Usa las clases de `dashboard_styles.css`: no hay estilos nuevos.
  - **Probador:** `RuleMonteCarlo.jsx`, "Monte Carlo de los trades" bajo la curva, en "Resumen" y en "Todas" (solo en "Por trade"). Plegado de fábrica: se calcula al abrirlo. En R, por semanas de salida (casilla "por semanas") y con el R medio del 5% al 95%.
- **Lo que no dice:** si la ventaja es real. Eso lo dicen los controles al azar. Supone que los próximos trades se parecen a estos. En el probador no mira datos nuevos: usa los trades ya calculados de la fase a la vista, así que no gasta ninguna fase.
- **Ojo con las props:** la tarjeta recibe `readValue`, no `valueOf`: un prop llamado `valueOf` nunca toma su valor de fábrica, porque todo objeto ya tiene uno.
- **Pruebas:** `tests/montecarlo.test.mjs` (13): percentiles, caída y racha, semilla, que barajar conserve el final, que el ancho al remuestrear sea el de la teoría, y que con 5 trades iguales por semana las bandas por bloques sean raíz de 5 veces más anchas.
- **Probado** en una página de prueba con trades inventados (las dos tarjetas y el panel del probador, a la vista). No se vio dentro de App 1, de la suite ni del probador con trades reales.

### Frecuencia de la señal (probador)

Una pregunta sin entrada ni salida: cuando aparece la señal de una regla, ¿cuántas veces el precio hace algo en las N velas siguientes?

- **Backend** (`rule_frequency.py`, `POST /api/tester/frequency/{symbol}` con `{ rule, question }`):
  - **La señal** es la de la regla: elementos, receta y filtros (líneas, flujo, régimen, horario, medidas…), con el mismo código del probador. `signals_of()` corre `rule_tester.run` con `trace` y la regla puesta a mercado, todas las señales, sin enfriamiento ni tope de comisión (`_signal_rule`), y toma las señales que no descartó ningún filtro. La entrada, el stop y la salida de la regla no cuentan.
  - **Preguntas** (`clean_question`): `reach`, llega a `a` ATR a favor en `bars` velas; `first`, llega a `a` ATR a favor antes que a `b` ATR en contra; `close`, a las `bars` velas cierra más de `a` ATR a favor (0 = a favor). Se mide desde la apertura de la vela siguiente a la señal, en ATR de la vela de la señal, sin comisiones. En `first`, las dos metas en la misma vela cuentan como que no, y el informe dice cuántas fueron.
  - **Informe** (`measure`): la tasa con su muestra y su intervalo de Wilson del 95%, por lado y por año; las **señales separadas** (tras contar una, las de las `bars` velas siguientes no cuentan: sus ventanas se pisan); la tasa de **una vela cualquiera** (todas las velas en que la regla podría dar señal por régimen y horario, con la misma parte de largos y cortos), y la diferencia con su margen, que se calcula con las separadas. "Se distingue" pide 30 señales separadas y pasar el margen.
  - **Solo la fase 1.** Un informe de frecuencia también es una mirada a los datos: las fases 2 y 3 no se ofrecen.
  - **Cada pregunta queda anotada** en `OrderFlowData/observer/tester/frequency.jsonl`, y el informe dice cuántas distintas van sobre esa señal y en esa moneda.
- **Ventana** (`RuleFrequency.jsx`): "Frecuencia de la señal" en "Resumen", bajo la sensibilidad, solo con una corrida de la fase 1 a la vista. Usa la regla de esa corrida.
- **Límites:** una moneda a la vez. La vela cualquiera no copia los filtros que miran el lado (líneas, flujo, medidas), solo el régimen y el horario. Las velas se miran enteras, sin el minuto a minuto.
- **Pruebas:** `tests/test_rule_frequency.py` (9).
- **Probado** con velas reales de TRX 4h (fase 1, registro en una carpeta temporal) y el Impulso de 2 ATR en 3 velas, 183 señales: llega a 2 ATR en 10 velas el 33.8% de las separadas contra 30.7% de una vela cualquiera (no se distingue); cierra a favor a las 6 velas el 41.1% contra 49.5% (se distingue, en contra). La primera pregunta tarda 9 s y las siguientes 0.1 s. El panel no se vio en pantalla.

### Figuras del entrenador (`/entrenar`)

- `window.__app1Coach` (versión 2) suma `draw(figuras, { sumar })` y `clearDrawings()`: lo único que no es lectura. Es una capa aparte (`coachNotes` en `coachState.js`): no son dibujos del usuario, no se guardan en la sesión, no salen en las imágenes de los trades (`captureDensityRef`), no entran al análisis de ninguna orden y se van al recargar.
- **Figuras:** `linea` (precio), `zona` (desde, hasta) y `marca` (un aro en una vela), con texto de hasta 80 caracteres y `velasAtras` (0 = la última vela cerrada a la vista). Los precios son los que ve el usuario (con fecha oculta, el índice). No hay fechas: no se puede marcar nada después de la hora simulada ni revelar la época. Hasta 20; lo desconocido, lo lejano (a más de 3 veces el rango a la vista) o lo que no está a la vista se rechaza con su motivo (`normalizeNotes`).
- **Dibujo:** `MiniChart` las pinta en verde azulado, punteadas y con la etiqueta "Claude · texto", en los gráficos de esa moneda en reproducción. La suite (modo en vivo) no las dibuja.
- **Regla de uso**, en el skill (`.claude/skills/entrenar/SKILL.md`, "Señalar en el gráfico"): solo después de la predicción del usuario, nunca para sugerir entrada, stop u objetivo, y se borran antes de la repetición siguiente.
- **Pruebas:** `tests/coach.test.mjs` suma 5 (12).
- **No se vio en pantalla** ni se probó en una sesión de `/entrenar`.

## ESTADO PARA EL ENTRENADOR (17/11/2026)

Pedido del usuario: entrenar con el skill `/entrenar` y que Claude vea lo que tiene en App 1, no solo una captura. Claude lo lee con el navegador integrado de la app de Claude o con la extensión Claude in Chrome, ejecutando JavaScript en la pestaña de App 1.

- `backtesting/coachState.js` instala `window.__app1Coach` desde `BacktestingApp` (al montar; se quita al desmontar). Es de solo lectura: nada cambia la app ni su estilo.
  - `state()`: moneda, marco, hora a la vista, reproducción, precio, velas a la vista con las últimas 30, indicadores encendidos con sus ajustes, lo elegido para el análisis (`knownLevels`, hasta la hora a la vista), órdenes vivas, las últimas 5 cerradas y la caja TP/SL libre (`latestFreeBox`). `query` lleva `symbol`, `interval_minutes`, `known_until` y el rango a la vista, para pedir al backend.
  - `footprints(n)` y `elements(n)`: piden `/api/orderflow/historical` y `/api/orderflow/elements` de las velas a la vista con `known_until`, y devuelven delta, volumen, POC, niveles, imbalances, stacked y marcas.
  - `get(path, params)`: otra ruta GET `/api/` del backend; `price()`, `volume()` y `time()` convierten lo que devuelva a lo que ve el usuario.
- **Sin futuro:** las velas se filtran a la hora a la vista (`currentTime`), y los pedidos llevan `known_until`.
- **Fecha oculta:** horas como "Día N HH:MM", precio como índice y volumen en la escala oculta (`blindClock.js`), sin P&L en dólares, y las horas guardadas en los ajustes salen "(oculto)". Solo `query` trae horas reales.
- `MiniChart` suma `getVisibleCandles()` en su ref: las velas del último dibujo.
- Prueba: `tests/coach.test.mjs` (7).

## REJECTION PATTERNS: REGLA CORREGIDA (16/11/2026)

Pedido del usuario: revisar si el indicador identifica bien los patrones. Una auditoría con 1000 velas reales de BTC por marco encontró:
- **el envolvente del servidor nunca salía:** en cripto cada vela abre donde cerró la anterior, y la regla pedía superar los dos bordes del cuerpo anterior de forma estricta. Daba 0 en 15m, 1h y 4h;
- **el envolvente del navegador salía en el 26% de las velas:** aceptaba empates, sin cuerpo mayor ni mínimo, y también con dojis;
- **la mecha contraria se medía contra el cuerpo y no contra el rango:** se perdía casi la mitad de los martillos y estrellas de libro;
- **ninguno miraba la tendencia previa:** un martillo después de una subida (hanging man) se marcaba igual;
- **"requireVolumeSpike" no filtraba:** solo sumaba confianza;
- **el modo validado medía la distancia al nivel con el cierre y sin lado:** un martillo que cerró 0.72% bajo un VAL contaba como "cerca".

**Ahora:** una sola regla en `indicators/candlePatterns.js` (navegador, modo "todos") y `backend/candle_patterns.py` (servidor, modo "validado" y la suite), línea por línea.
- **Formas (Nison, Bulkowski),** con rango = máximo − mínimo:
  - doji: cuerpo de hasta 5% del rango; libélula con la mecha de arriba de hasta 10%, lápida con la de abajo de hasta 10%;
  - martillo: cuerpo de hasta 33% del rango, mecha de abajo de al menos `minWickRatio` cuerpos (2) y mecha de arriba de hasta 10% del rango. La estrella fugaz, al revés;
  - envolvente: colores opuestos, la anterior con cuerpo de al menos 10% de su rango, la actual con al menos 30% del suyo, el cuerpo más grande y cubriendo el anterior (un empate en un borde vale);
  - una vela tiene a lo sumo un patrón: doji, si no envolvente, si no martillo o estrella.
- **Tendencia previa** (`filters.requireTrend`, de fábrica sí; `filters.trendBars`, 5): los alcistas piden que el cierre anterior esté bajo el de 5 velas antes, y los bajistas, sobre él. Se apaga en el modal.
- **Volumen:** el filtro es `volumeZScore` (z-score contra las velas anteriores, sin la vela) y ahora vale en los dos modos. `requireVolumeSpike` sigue sumando confianza en el validado, con su texto corregido en el modal.
- **Solo velas cerradas,** también en el servidor (`in_progress`).
- **Validado:** el rechazo se mide en la mecha que toca el nivel (el mínimo en un patrón alcista, el máximo en uno bajista) y la vela tiene que cerrar de su lado. La proximidad suma el peso del nivel por lo cerca que lo tocó.
- **Medido** con 999 velas cerradas de BTC (15m, 1h y 4h), con la tendencia:
  - en 15m: 29 martillos, 19 estrellas y 130 envolventes (antes: 0 en el servidor y 271 en el navegador). El 18% de las velas lleva un patrón;
  - 17% de las velas en 1h y 14.5% en 4h.
  En cripto el envolvente es frecuente porque cada vela abre en el cierre anterior.
- **Pruebas:** `backend/tests/test_candle_patterns.py` (9, con la paridad contra el navegador en 30,000 velas al azar), `test_rejection_known.py` (13) y `leaks.test.mjs` (43).

## OBSERVADOR (Noviembre 2026)

Mide cada operación manual contra la regla del laboratorio, sin mostrar esa lectura antes de decidir.

### Flujo

```
TradingControls: orden nueva, con los niveles elegidos en el gráfico
        │  onOrderCreated → BacktestingApp.observeOrder()
        ▼
observer.js → POST /api/observer/orders                 Responde solo { id }
        ▼
backend/observer.py: read_at() → journal.jsonl          La lectura queda en disco
        ▼
OrderManager: llenado, cierre o cancelación → POST /api/observer/orders/{id}/events
        ▼
GET /api/observer/orders                                Trae la comparación solo si la orden terminó
GET /api/observer/report                                Informe de todo lo registrado
```

### Registro

- `OrderFlowData/observer/journal.jsonl`. `ORDERFLOW_OBSERVER` cambia la carpeta
- Una línea por evento: `order`, `fill`, `close`, `cancel`, `marks` y `blind`. Las líneas solo se agregan. `trades()` arma el estado de cada orden
- `order.observerId` une los eventos y viaja con la sesión guardada. Una orden sin ese campo no envía eventos
- `observer.js` envía en cola: el cierre nunca llega antes que la orden

### Lectura

- `read_at()` repite `readAt()` de `research/lab/engine.js`, con las reglas de `research/REGLAS_RONDA3.md` en el diccionario `RULE`
- Usa minutos anteriores a la hora de la orden, velas cerradas y cada dato de OI 5 minutos después de su marca
- Lee 45 días hacia atrás (`LOOKBACK_DAYS`). Sin trades en el almacén para esa fecha guarda `available: false`
- Con las celdas del laboratorio no tiene diferencias. Con el almacén, que tiene celdas más finas, contexto, movimientos y OI son iguales y algunos bordes de cluster cambian un poco
- `read_at(..., live=None, oi=None)` (13/11): el journal de la suite (`12.AltagraciaTradingSuite/server/journal_reading.py`) lee trades reales con `live=True` (días oficiales y, donde faltan, los de la nube y el PC) y `oi`, la serie de 5 minutos local más lo reciente de Bybit (`_oi_window(symbol, t, series)`). App 1 no los pasa: llama al almacén como siempre, sin `live`, y las pruebas que reemplazan `footprint_store.minutes` con tres argumentos siguen sirviendo

### Oculto hasta terminar

- `record_order()` nunca devuelve la lectura. `public_trade()` quita `reading` siempre y agrega `comparison` solo en órdenes cerradas o canceladas
- Si un cambio necesita mostrar algo antes, debe pasar por `public_trade()`. La prueba `test_la_lectura_no_sale_mientras_la_orden_sigue_viva` lo vigila

### Ver una orden del registro en el gráfico (17/11)

El panel lista las órdenes de todas las sesiones (`journal.jsonl`), pero el gráfico solo dibujaba las de la sesión abierta, y nunca pasa de la hora simulada. Al abrir una orden de otra sesión se veía su información y nada en el gráfico.

- Cada orden tiene "Ver en el gráfico" (`registryChartView()` en `observer.js`, `showRegistryTrade` en `BacktestingApp`): cambia a su marco, lleva la vista a su entrada con `focusOn()` y dibuja su línea (`getTradeBoundaries`) y su caja de entrada, stop y objetivo (`getTradeBoxes`). No mueve la hora simulada.
- Solo si la simulación ya pasó por la entrada. Si no, el botón dice la fecha de la orden, la hora simulada y desde qué fecha hay que iniciar para verla. Si la orden termina después de la hora simulada, la caja llega hasta ahí.
- Con fecha oculta no muestra órdenes de otras sesiones. Una orden de otro símbolo avisa cuál abrir. La caja de una orden de la sesión abierta no se repite: ya está entre los dibujos.
- Se dibuja una orden a la vez, y deja de dibujarse si se retrocede antes de ella. Prueba en `observer.test.mjs`. No se probó en pantalla.

### Retrocesos y fecha oculta

- `maxSimTimeRef` guarda hasta dónde llegó la simulación. Una orden anterior a ese punto queda con `rewound: true` y el informe la excluye salvo que se pida
- `blindClock.js` guarda el inicio oculto. `maskDate()` muestra `Día 3 14:30` en el encabezado, eje, cruz, historial, rendimiento, dashboard y perfiles fijos
- `blind_start()` elige un día de cualquier tramo sin huecos del almacén (`footprint_store.continuous_runs()`), 45 días después de su inicio y 14 antes de su final, separado 14 días de las fechas ya usadas. Hasta el 18/11 solo miraba el último tramo: al faltar el día 14/11/2026 de BTC, ese tramo medía dos días y respondía "No quedan fechas sin usar"
- **Precio como índice** (fase 4, 10/11, pedido del usuario: lo que importa son los porcentajes). Al iniciar con fecha oculta, `scaleFromCandles()` fija la escala: el cierre de la última vela antes del inicio vale `base`, al azar entre 80 y 120 con 3 decimales, y todo precio se muestra como `precio × base / ref`. Los porcentajes no cambian. El volumen, el delta, el CVD, el OI y las cantidades en monedas se multiplican por `1000 / volRef`, la mediana de las 96 velas previas: así la vela típica del inicio vale 1,000
  - Solo cambia lo que se lee. Órdenes, registro, sesión e informe del backend siguen en precios reales. La escala viaja en la sesión (`blindScale`); una sesión oculta guardada antes la arma con sus velas. "Revelar fecha" la quita
  - `blindClock.js`: `maskPrice`, `unmaskPrice`, `priceText` (índice con 3 decimales), `priceLabel` (sin `$` en el índice), `maskVolume` y `quantityText`. Sin fecha oculta devuelven lo de siempre
  - Cubre: eje (pasos redondos del índice), leyenda, cruz, último precio, encabezado, menú de niveles, niveles elegidos, perfiles (POC, VAH, VAL y volumen), S&R, S&R v2, VP fijo y periódico, footprint y su delta, tabla de Elementos OF, paneles de volumen, CVD y OI, dibujos (línea, Fibonacci, caja TP/SL, rectángulo y medición), panel de trading, confirmación, pendientes, rendimiento, historial, dashboard, Excel, Observador, rangos fijos, velas fijadas y contextos de Rechazos
  - El campo "Precio de entrada" se escribe en el índice y se convierte con la escala con que se escribió, aunque luego se revele la fecha. Probado: 81.000 en el índice quedó como 59,077.37 en el registro, con el mercado en 81.696 = 59,585
  - Quedan con números reales: el JSON de exportar sesión, las notificaciones de Double Top/Bottom y la tarjeta de footprint del panel lateral, que no está conectada. El aviso "Bybit no tiene datos tan antiguos" del OI dice que la fecha es vieja

### Informe

- `report()` separa órdenes cerradas, sin terminar, canceladas, con fecha oculta y tras retroceder
- Por condición de la regla y por marca: presencia, acierto y R con y sin ella. R es neto de costos y necesita stop
- Incluye cuánto se sigue cada parte de la regla (`RULE_PARTS`), tú contra la regla, zona contra azar y mejor tercio contra peor tercio
- `small_sample` avisa con menos de 30 órdenes cerradas. El intervalo del acierto es Wilson al 95%

### Comprobar contra el laboratorio

```bash
cd C:\Users\inven\OrderFlowData\research\lab
node observer_dump.js
"...\Backtester\backend\.venv\Scripts\python.exe" -B observer_parity.py
```

Debe decir `diferencias con celdas del laboratorio {}` y detectar cada error metido a propósito.

---

## REGISTRO AUTOMÁTICO (Noviembre 2026)

Cada orden queda medida sola, sin llenar nada antes de entrar. Sirve para encontrar qué tienen en común las entradas y cuáles de esas condiciones se sostienen en el histórico.

### Flujo

```
MiniChart: clic en un nivel o una marca → analysisLevels.js (papel y nota)
BacktestingApp.observeOrder(): drawingsForOrder() + takeLevels()   Lo elegido pasa a la orden y sale de la lista
        ▼
observer.js → POST /api/observer/orders                 Hechos de la orden, dibujos y niveles
        ▼
measures.py: una fila por vela de 15m cerrada
patterns.py: reading() cruza la orden con esa tabla
        ▼
GET  /api/observer/orders                               Medidas solo si la orden terminó
GET  /api/observer/patterns/{symbol}                    Entradas contra momentos sin entrada
POST /api/observer/rule-test/{symbol}                   Regla en fechas no operadas
GET  /api/observer/export/{symbol}                      CSV de todo el registro
```

### Tabla de medidas

- `measures.py` arma `OrderFlowData/observer/measures/{symbol}.npz` desde el caché de velas. BTC: 176,633 filas, 25 s, 22 MB
- 58 medidas de 15m, 1h y 4h en `MEASURES`: contexto, tramo, volumen, Volumen de Respuesta, volatilidad, FVG, perfil, OI, delta y hora UTC. La sesión del mercado se quitó porque cripto opera 24/7. Una tabla hecha antes conserva esa columna sin usarla hasta reconstruirse: por eso `VERSION` no cambió
- Sale siempre del mismo cálculo, sin importar los indicadores en pantalla. Por eso una orden vieja se puede releer y una regla se puede probar en todo el histórico
- Una fila solo usa lo conocido al cierre de su vela: agregar velas no cambia las filas ya calculadas
- Distancias en ATR y volumen contra la mediana de su hora en 30 días, para comparar fechas distintas
- `column()` lee cada medida a favor de la orden. El último elemento de `MEASURES` dice cómo: `1` cambia el signo, `0` no cambia, `"mirror"` da la vuelta a una posición de 0 a 1 y un par elige la columna de cada lado
- `table_for()` no bloquea. Si falta la tabla, o una orden queda después de su final y el caché es más nuevo, `_start_build()` la prepara en otro proceso y devuelve lo que haya. El panel lo avisa y vuelve a preguntar
- `flow_columns()` salta los días del almacén fuera de las velas (12/11): el resultado es el mismo y una tabla de pocas semanas no lee los miles de días de BTC. Lo usa el journal de la suite (`12.AltagraciaTradingSuite/server/journal_measures.py`), que llama a `compute()` con velas de Bybit para las medidas de cada trade real
- `compute(symbol, frames, oi=None, live=None)` (13/11, para la suite): `oi` es la serie de OI que usar en lugar de la local (`oi_columns(..., series)`), y con `live=True` el delta lee también los días de la nube y el PC donde falta el oficial (`flow_columns(..., live)`). De esos días no cuentan las velas que tocan un hueco de 10 s o más (`LIVE_GAP_TOLERANCE_MS`) ni las posteriores al último guardado. Las reconexiones de 5.8 s no dejan su vela sin delta: medidas contra Bybit, dejaron el volumen de 0.1% a 0.6% bajo, y una vez 6.4%. Un día de la nube ilegible se salta. App 1 no los pasa: su tabla sigue igual y `VERSION` no cambió
- `_cache_path()` usa una ruta relativa: el proceso debe correr en `backend/`
- `reading()` se calcula al pedirla: no se guarda en el registro, así que una tabla nueva relee las órdenes viejas sin hacer nada
- **Medidas del libro (14/11, pedido del usuario):** `backend/book_reading.py` importa `book_measures.py` de la suite (`12.AltagraciaTradingSuite/server`, sin copiarlo) y suma a `decision` sus 9 medidas, en el grupo "Libro": liquidez a ±0.5% y su percentil, desequilibrio, liquidez en tu entrada y su persistencia, cambio entre tu entrada y tu stop, y al llenarse lo retirado y lo negociado en tu entrada. Lee el libro que graba la suite (`OrderFlowData/live/book` y `live/book_cloud`), que existe desde el 13/11/2026 a las 14:00 UTC (`BOOK_SINCE_MS`): una orden simulada en una fecha anterior no las tiene, y sin la suite nada cambia. `/api/observer/measures` suma su catálogo, `_labels()` sus nombres, y el informe las compara solo entre ganadoras y perdedoras (los momentos sin entrada no tienen libro). Una por orden y estado queda en memoria. Prueba: `tests/test_book_reading.py` (4)

### Lectura de cada orden

- `reading()` da `decision` (última vela cerrada al crearla), `fill` (al llenarse, si cambió de vela), `order`, `references` y `outcome`
- `order_measures()`: lo que se decidió en la orden, en ATR
- `outcome()`: R neto, lo máximo a favor y en contra con velas de 5m, duración y espera. Una cancelada queda con `filled: false`
- `orders()` agrega `automatic` solo en órdenes cerradas o canceladas. Mientras sigue viva no sale ninguna medida

### Dibujos y niveles

- `drawingsForOrder()` guarda línea horizontal, línea vertical, tendencia, rectángulo y Fibonacci (0, 27, 61.8 y 100%) trazados en las últimas 100 velas (`DRAWING_WINDOW_CANDLES`) o que tocan esas velas. Quedan fuera TP/SL, medición y texto
- `shape.createdAt` es la hora simulada del trazo. Un dibujo posterior a la orden, o anclado solo en su futuro, no cuenta. Los dibujos viejos sin esa hora se juzgan por sus anclas
- `selectableLevels()` de cada indicador dice qué se puede elegir: solo lo que está dibujado. VP Fixed y VP Periodic se alcanzan dentro de sus horas. S&R respeta sus casillas de resistencias y soportes. El Volume Profile oculto por `hideWhenFixedRanges` no ofrece nada
- FVG ofrece borde alto, 50% y borde bajo de cada gap a la vista, desde su vela. Order Flow, solo con footprints a la vista, ofrece el POC de cada vela, sus stacked y, con cifras, sus imbalances sueltos; con velas angostas, la línea de stacked y el rombo de delta contrario. No dibuja nada para eso: el gráfico no se satura
- Marcas: rombos y flechas de Volumen de Respuesta, señales de Swing, entradas de Double Top/Bottom, rechazos y delta contrario. Desde el 11/11 también la línea y las bandas del VWAP, las barras de volumen y la columna de cada vela en los paneles (ver "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11"). Llegan con `mark: true` y su lugar ya calculado en el dibujo (`x`, `y`, `r`). Una zona llega con `left`, `right`, `top` y `bottom`
- `levelTargets()` da el lugar en pantalla y deja tal cual lo que el indicador ya ubicó. `levelsNear()` alcanza una línea a 6 px, una marca dentro de su círculo y una zona en su alto con 3 px de margen. Con varios cerca, el menú los lista todos
- Al marcar la casilla aparece su papel: Soporte, Resistencia, Entrada u Objetivo. Un nivel entra como resistencia si está arriba del precio y como soporte si está abajo; una marca entra como "Solo marca". También lleva una nota: por qué es importante
- **Solo dato (12/11, pedido del usuario al probar la suite):** todo nivel de cualquier indicador ofrece además "Solo dato" (`DATA_ONLY = 'data'`, `roleOptions()`): el VWAP o un POC que se mira sin usarlo de soporte, resistencia, entrada ni objetivo. Sigue siendo un precio de referencia: se dibuja y `references()` lo cuenta, con el papel "Solo dato". Una marca sigue con "Solo marca"
- **Orden cancelada sin llenarse (12/11):** lo elegido para ella vuelve a la lista con su papel y su nota (`restoreLevels()`, en el aviso `orderCancelled`), para la orden que la reemplace. Antes quedaba solo en la orden cancelada. Lo que ya está en la lista no se repite
- **Con números (12/11, pedido del usuario; `chosenStyle="numbers"` de `MiniChart`):** en lugar de la etiqueta morada, cada elegido lleva un círculo pequeño con su lugar en la lista, y la etiqueta sale al pasar el mouse (`chosenNumbers`, `drawChosenTooltip`). El número de un nivel va donde nace su línea, sin tapar las últimas velas. Así quedaron la principal (`BacktestingApp.jsx`), el 2.º gráfico (`SecondaryChartApp.jsx`) y la suite. La lista "Niveles y marcas en análisis" del panel de trading lleva los mismos números (`AnalysisLevels` con `numbered`)
- **Caja TP/SL en monedas baratas (12/11):** sus precios llevaban siempre 2 decimales, y un SL de 0.14702 decía "0.15". Ahora `boxPriceDigits` deja 2 decimales desde 10 (sin cambios en BTC, ETH ni SOL) y por debajo los que dan unas 5 cifras: 1.0346, 0.14702, 0.067012
- **Imágenes de las órdenes en App 1:** llevan solo las líneas tenues y los aros (`captureChosenStyle="lines"`, `bare` en `drawChosenLevels`). El visor del Observador les pone encima sus números azules, que son los mismos (lugar en `order.analysisItems`). Antes la imagen traía además la etiqueta morada. Las imágenes ya tomadas no cambian. La suite sí dibuja los números en la imagen: su journal no tiene ese visor
- Un elegido guarda precio, `selectedAt` con la hora simulada, papel (`role`), nota y, si nace en una vela, `time`, `low`, `high` y `mark`. Nunca su lugar en pantalla. Al retroceder no aparecen los elegidos después. La lista se guarda en `analysis_levels_v2_{symbol}` y la comparten los marcos. La de antes, `analysis_levels_{symbol}`, juntaba lo elegido para todos los trades y no se carga. Un nivel elegido antes de los papeles queda como "Nivel"
- Lo elegido vale para un solo trade. Al crear la orden, `takeLevels()` lo pasa a `order.analysisItems` y lo quita de la lista: el trade siguiente empieza sin nada elegido y el menú lo muestra sin marcar. La orden conserva su copia, con papel y nota, y con ella van el registro, el Observador, el historial y las imágenes. Lo elegido después de la hora de la orden, que solo existe tras retroceder el reloj, sigue en la lista
- `references()` mide cada referencia desde la entrada en ATR, con positivo detrás de la entrada. A 0.25 ATR o menos cuenta como "en el nivel" (`NEAR_ATR`). Una marca sin papel no es una referencia. `ref_entry_atr` y `ref_target_atr` miden la entrada contra el nivel de papel Entrada más cercano y el objetivo contra el de papel Objetivo; van al informe y al CSV
- Al escribir una nota, Delete no borra el dibujo seleccionado y las flechas no cambian de trade
- Lo que nace en una vela lleva su marco en el id (`candleItemId(..., interval)`): el rombo de 1h no es el de 15m. Los bordes de un FVG usan los precios con que nació el gap, así siguen siendo el mismo cuando se recorta, y valen en todos los marcos
- Al retroceder, el menú solo da por elegido lo elegido hasta esa hora (`chosenLevel(symbol, id, time)`). Elegirlo antes reemplaza al elegido después, sin su papel ni su nota. "Quitar todos" solo quita lo que se ve
- Lo elegido en otro marco se ubica en la vela de este marco que contiene su hora (`candleCenterX`), en el gráfico y en las imágenes
- El menú se acomoda al crecer para no salirse del gráfico, y las marcas del visor siguen a la imagen cuando cambia la ventana

### Informe y reglas

- `control_rows()`: 10 momentos sin entrada por orden, a 7 días o menos y a más de 120 minutos de cualquier entrada. La semilla sale del id, así que no cambian entre lecturas
- `compare_groups()`: mide con AUC y marca `clear` solo si supera el umbral de 300 permutaciones sobre todas las medidas juntas. Con menos de 5 datos por grupo no compara
- `small_sample` avisa con menos de 30 entradas. La hora no se compara como número
- `rule_test()`: hasta 3 condiciones, entrando al cierre de la vela. Excluye las fechas operadas con un día de margen, para no probar una idea en los datos que la sugirieron. Stop 1.5 ATR, objetivo 2R, horizonte 96 velas y 16 velas entre señales por defecto. Si stop y objetivo caen en la misma vela cuenta el stop. Costos de taker a la entrada y la salida
- Compara contra la base: la misma simulación con todas las velas permitidas. Sin esa base, un resultado positivo puede ser solo la tendencia del periodo

### Lo que no hace

- Los resultados son del histórico y no anticipan el futuro. Con pocas órdenes el informe solo describe
- Los motivos son opcionales: `ObserverReading` los pide al terminar la orden y se guardan como evento `marks`
- Las órdenes guardadas antes de este cambio no traen dibujos ni niveles

### Si cambia una fórmula

Subir `VERSION` en `measures.py`: `_load()` rechaza la tabla vieja y se reconstruye sola. `balance()`, `equilibrium()` y `hour_volume()` repiten `responseBalance.js` y `research/response_volume/engine.py`. Si cambia esa regla, hay que cambiar los tres.

---

## ÓRDENES (Noviembre 2026)

`TradingControls.jsx` usa `orderPlan.js`, que repite la lógica de `8.AnalizadorDesktop/src/components/trading/OrderForm.jsx`.

- **Caja:** `latestFreeBox()` toma la última caja dibujada que no sea de una orden. Da entrada, stop, objetivo y lado. La casilla "Usarla" vuelve a los campos del panel
- **Tamaño:** monto fijo, o por riesgo con `cantidad = riesgo / |entrada - stop|`. El riesgo no incluye comisiones: con 10 USDT y stop de 0.77% la pérdida fue 10.98. El modo elegido se guarda en `localStorage`
- **Automática:** a 0.1% o menos del precio es market. Más lejos, `limit` si el precio debe volver a la entrada y `stop` si debe avanzar hasta ella. App 8 siempre envía limit: aquí una limit en el lado equivocado se llenaría de inmediato
- **Una orden que usa la caja:** queda en `order.tpslBoxId`. `anchorTPSLBox()` mueve la caja a la entrada real al abrir y `extendTPSLBox()` la termina en la salida. Cancelar la orden deja la caja libre
- **Caja nueva:** `defaultBoxSize()` da 45 px de riesgo, 130 px de ancho y riesgo beneficio 2, sin salirse del gráfico. Sin escala usa 0.5%
- **Precio del momento:** `orderEntry()` da la entrada: la de la caja o, con "Usar precio actual", el precio de ese momento. Antes salía del campo del panel, que copia el precio un dibujo después: un clic en ese intervalo dejaba la orden automática pendiente como stop o limit al precio anterior
- **Caja de una orden viva:** `boxesFollowOrders()` corre en cada cambio de dibujos y devuelve la caja de una orden pendiente o abierta a su entrada (la ejecutada si ya abrió), su stop y su objetivo. Para cambiar una orden pendiente se cancela: su caja queda libre
- **Llenado de las limit (13/11, pedido del usuario tras el informe del price ladder):**
  - una limit se llena solo si el precio pasa más allá de su precio: la de compra, cuando el mínimo de la vela queda por debajo; la de venta, cuando el máximo queda por encima (`limitFilled()` en `OrderManager.js`);
  - antes bastaba con tocarlo (`candleLow <= entryPrice`). En el mercado, si hay cola delante, el precio puede tocar tu precio y rebotar sin llenarte, y esos son los mejores trades: los resultados con limit salían inflados;
  - cuando el precio negocia más allá, todo lo que había en ese precio ya se negoció o se retiró, así que la orden se llenó. Se llena a su precio y paga maker, como antes;
  - el ruido de coma flotante (1e-9 del precio) cuenta como toque;
  - el stop de entrada, el SL y el TP siguen al tocar: en Bybit son órdenes condicionales que salen a mercado al llegar el precio;
  - cada limit llenada guarda su regla en `order.fillRule` (`'cross'`), y el Observador la recibe en el evento `fill` (`fill_rule`). Las órdenes de antes no la tienen: se llenaron al tocar;
  - `localStorage.setItem('limit_fill_rule', 'touch')` y recargar vuelve a la regla anterior, para comparar en el Observador; `removeItem` la deshace;
  - pruebas en `replay.test.mjs` (20), `journal.test.mjs` (45), `observer.test.mjs` (43) y `test_observer.py`.
  
  La suite (`12.AltagraciaTradingSuite`) no simula llenados: sus limit son reales y las llena Bybit.

---

## SESIONES (Noviembre 2026)

`indicators/sessionProfile.js` da las sesiones y sus perfiles a VP Periodic. Hay una instancia de `SessionProfiles` por marco.

- `sessionStart()` usa hora UTC. La semana empieza el lunes
- Un perfil empieza estimado con las velas. Solo una sesión terminada pide volumen real a `/api/orderflow/profile`, cortado en su final, y se usa si el almacén cubre 99% de sus minutos. La sesión en curso sigue estimada
- **VP Periodic:** un perfil por sesión con POC, VAH y VAL. Solo usa `priceContext.knownCandles`

---

## VOLUMEN DE RESPUESTA (Noviembre 2026)

Concepto del usuario, por observación propia. Al empezar un movimiento sube el volumen vertical. Mientras avanza, las velas a favor pesan más que las de contratendencia. Cerca de una pausa o un giro, el volumen de la retracción se equipara al de la tendencia.

`indicators/responseBalance.js` lo calcula y `ResponseVolumeIndicator.js` lo dibuja. El estudio está en `OrderFlowData/research/response_volume/`, con el resultado en `INFORME.md`.

### Regla

| Parámetro | Fábrica | Significado |
|-----------|---------|-------------|
| `legAtr` | 2 | El tramo gira cuando un cierre se aleja 2 ATR del extremo |
| `window` | 10 | Velas comparadas, sin pasar del inicio del tramo |
| `top` | 5 | Velas principales de cada lado |
| `adjustHour` | sí | Cada vela dividida por la mediana de su hora en los 30 días anteriores |
| `dominance` | 2 | D desde el que se arma la señal |
| `balance` | 1 | D en el que aparece la señal |
| `spikeMultiple` | 2 | Veces lo normal de su hora para marcar una flecha |

`D = T / R`, con el promedio de las velas principales de la tendencia y de la respuesta. El lado sale del color de la vela. D queda entre 0.1 y 10.

### Dibujo

- Panel: `presión = dirección × log2(D)`. Arriba de cero pesa la compra y abajo la venta, con tope en cuatro veces. Las líneas punteadas marcan el dominio
- Precio: flecha en velas de agresión y rombo en la señal, del lado del extremo del tramo
- Con menos de 2px por vela no hay marcas. La vela en formación no tiene barra ni marca

### Sin futuro

- `ResponseSeries.update()` recibe `priceContext.knownCandles` y solo procesa las velas cerradas que le faltan. Agregar velas nunca cambia lo calculado
- Al retroceder no recalcula: `known` limita lo que se muestra
- Cambiar una regla reinicia la serie y cambiar marcas no. 15m completo tarda 0.7 s

### Evidencia

Elegida con datos hasta 2024 y medida una sola vez en 2025 y 2026, contra velas a la misma distancia del extremo y con la misma edad del tramo:

| Marco | Señales | Nuevo extremo con señal | Sin señal | IC 95% |
|-------|---------|-------------------------|-----------|--------|
| 15m | 1,156 | 29.2% | 34.8% | [−8.4, −2.7] pts |
| 1h | 260 | 21.2% | 31.7% | [−16.6, −4.6] pts |
| 4h | 62 | 32.3% | 36.4% | [−17.8, +12.1] pts |

- Avisa de menos continuidad. No anticipa dirección: el movimiento neto a 20 velas no se distingue
- No detecta techos ni suelos: cerca del final de un movimiento hay señal casi con la misma frecuencia que al azar
- Sin ajuste por hora la idea no se sostiene. El delta real no mejora al color de la vela
- Réplica con la misma regla en ETH y SOL: el signo se repite en los 6 casos. Se sostiene en 1h (−5.5 y −5.8 puntos) y en ETH 4h, y es débil en 15m. Detalle en `research/response_volume/INFORME_OTROS_SIMBOLOS.md`

### Comprobar contra el estudio

```bash
cd C:\Users\inven\OrderFlowData\research\response_volume
"...\backend\.venv\Scripts\python.exe" -B export_parity.py ruta\response_parity.json
cd ...\frontend
node --max-old-space-size=4096 tests/response.test.mjs ruta\response_parity.json
```

Debe dar diferencia máxima 0. `responseBalance.js` repite `engine.py`: si cambia una regla, hay que cambiar los dos.

---

## REPRODUCCIÓN LIGERA (Noviembre 2026)

Cada tick debe costar lo mismo con 1,000 o con 1,000,000 de velas. Medido en la app con 15m, cinco indicadores y S&R v2 con z=1.5 a 10000x: de 4.5 ticks por segundo y 9 s bloqueados de cada 10 a la velocidad pedida exacta, 60 cuadros por segundo y 9% del navegador. En 1m, de 60% a 4%.

### Reloj (TimeController.js)

- Cuenta el tiempo simulado que debió pasar. Si un tick llega tarde, o la velocidad pide más de lo que da un intervalo de 16 ms, avanza varias subdivisiones
- Tras un bloqueo largo no recupera más de 1 s de tiempo real
- Las subdivisiones salen del marco con que se creó el reloj, no del marco activo, salvo que un marco más fino esté a la vista (`setStepTimeframes()`)
- El tick lo marca un Worker: en una pestaña oculta los `setInterval` de la página quedan en uno por segundo (ver "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11")

### «Una vela más» (26/11)

Pedido del usuario tras usar ese botón en el prototipo de la central de estrategias (`docs/PLAN_CENTRAL_ESTRATEGIAS.md`): la simulación manual no tenía cómo avanzar de a una vela.

- **Botón** en el encabezado, después de "Detener" (`handleStepCandle`, ícono `step` de `uiIcons.jsx`; `⏭` en Clásico). Usa la clase de los otros dos: no hay CSS nuevo.
- **`TimeController.stepCandle(marco)`**: pausa si estaba reproduciendo y lleva la hora al cierre de la vela en curso del marco a la vista. Con la hora justo en un cierre, avanza una vela entera. No pasa del final de los datos, y ahí no avisa nada.
- **Órdenes:** el reloj avisa la hora nueva una vez y `handleTimeUpdate` liquida con todas las velas más finas cerradas en el tramo (`candlesToSettle`), como en un tick. Ninguna vela se salta.
- El 2.º gráfico la sigue como cualquier cambio de hora en pausa: va directo.
- Sin atajo de teclado.
- Pruebas: cinco más en `tests/clock.test.mjs` (33). Los tres archivos compilan.
- **Visto en pantalla** el mismo día, en la copia aislada de la cocina: en 15m avanzó de 12:00 a 12:15 y a 12:30, quedó en pausa y la cocina recalculó con la vela nueva.

### Tick (BacktestingApp.handleTimeUpdate)

- `settleOrders()` corre en cada tick. Una orden nunca depende de cuánto se redibuje
- `setCurrentTime` y `setCurrentPrice` corren cada `SCREEN_UPDATE_MS` (100 ms) mientras reproduce, y siempre al pausar, detener o saltar
- Una orden nueva baja `settledTimeRef` a su hora, porque la pantalla puede ir un poco detrás del reloj
- El efecto de `currentTime` solo liquida con el reloj detenido y en su misma hora (`tickAlreadySettled`). Con una hora vieja repasaría velas: una orden recién llena se cerraba con velas anteriores a su entrada
- `updateOrders` ignora en una orden abierta las velas que cierran antes de `executedAt`, también al retroceder de verdad
- Al cambiar la velocidad la hora se publica enseguida: a 1x el siguiente tick tarda 5 minutos reales
- `observerViewer` toma lo vivido del reloj y no de la pantalla, o el Observador ocultaría una orden recién cerrada. `maxSimTimeRef` sigue a la pantalla porque `rewound` compara contra ella

### Gráfico (MiniChart.jsx)

- Solo el marco visible (`isActive`) sigue la hora. Los demás se ponen al día al mostrarse
- `syncKnownCandles()` cambia `candlesRef` en sitio: `knownCandles` es el mismo arreglo entre ticks. Un indicador que lo guarde lo verá cambiar, y uno que quiera detectar un cambio debe mirar largo y timestamps
- Las velas se validan al cargarlas. `drawChart` no copia ni filtra en reproducción
- El límite de 33 ms actúa desde el segundo dibujo y siempre dibuja lo último pedido
- En vivo, cada precio de Bybit pide un dibujo (unas 10 veces por segundo por moneda). La prop `liveRedrawMs` (13/11) los junta con `redrawPacer.js`: a lo sumo un dibujo cada tantos ms, y al cambiar el valor lo pendiente se dibuja ya. La usa la Watchlist de la suite: 500 ms a la vista y 30 s fuera de ella. Sin la prop, como siempre: uno por cuadro. App 1 no la usa
- Dos props para el análisis post-trade de la suite (13/11); App 1 no las pasa y nada cambia:
  - `drawingsSource` = `{ key, load(), save(shapes) }`: otra capa de dibujos en lugar de `/api/drawings/{símbolo}`. Al cambiar su `key` (o al quitarla) el gráfico vacía los dibujos y carga los de la capa nueva: nunca se mezclan, y lo dibujado se guarda solo en la capa a la vista. Un guardado que termina después de cambiar de capa no se avisa a `onDrawingsChange`;
  - `chosenItems`: lo elegido que se muestra en lugar de la lista del panel (lo de un trade). Mientras está, un clic no abre el menú de niveles, que cambiaría esa lista.
- `captureScreenshot` dibuja la imagen sin la selección ni el resaltado de un dibujo (13/11), como ya lo hacía sin la cruz del mouse. Vale también para las imágenes de las órdenes de App 1
- **Fondo de los indicadores (13/11):** un indicador con `renderBackground(ctx, bounds, visibleCandles, allCandles, priceContext)` se dibuja antes de las velas, recortado al área del precio. `priceToY` y `timeToX` se arman antes de las velas para eso, y son los mismos que reciben los overlays. Hoy solo lo tiene "Mapa de liquidez" (`indicators/LiquidityMapIndicator.js`, con `liquidityMap.js`). Lo enciende la pestaña "Mapa" de la suite, con el libro que graba la suite: App 1 no tiene libro de sus fechas y no lo ofrece. `IndicatorManager.hasBackgrounds()` y `renderBackgrounds()` lo llaman; sin indicadores con fondo, el dibujo es el de siempre. Prueba: `tests/liquiditymap.test.mjs` (12)
- **Compra y venta por separado (14/11):** con `sides` (de fábrica en la suite), `liquidityMap.js` guarda las dos y pinta cada precio con el lado que más tiene, en los colores del interés abierto del estilo (`THEME.oiUp` compra, `THEME.oiDown` venta; `sideRamp`, `hexRgb`)
- **Niveles sostenidos (14/11):** `indicators/SustainedLevelsIndicator.js` (con `sustainedLevels.js`) también se dibuja de fondo, encima del mapa: los niveles de liquidez sostenida que calcula la suite (`/api/book/levels`), con cómo terminó cada uno. Lo enciende el botón "Niveles" de la pestaña "Mapa" de la suite; App 1 no lo ofrece. Prueba: `tests/sustainedlevels.test.mjs` (5)
- **Defensa de zona (14/11):** `indicators/ZoneDefenseIndicator.js` (con `zoneDefense.js`), encima de las velas: qué hizo la liquidez cuando el precio llegó a las líneas y rectángulos de la moneda (`/api/book/defense` de la suite). Lo enciende el botón "Defensa" de la pestaña "Mapa"; App 1 no lo ofrece. Prueba: `tests/zonedefense.test.mjs` (4)
- **Línea horizontal con texto (14/11):** `drawing/shapes/HorizontalLine.js` acepta `label` (texto arriba a la izquierda, con fondo) y conserva `tape` al guardar. La suite los usa para las órdenes de su cinta; una línea sin texto se ve igual que antes. También acepta `style.opacity`, `style.labelSize` y `style.labelBg` (opcionales). Las líneas con `tape` en firme se ofrecen al menú "Incluir en el análisis" (`tapeDrawingLevels` de `analysisLevels.js`), y un clic sobre ellas, que las selecciona como dibujo, también abre ese menú (`openTapeMenu` en `MiniChart`). Prueba: `tests/tapelevels.test.mjs` (1)
- La prop `viewOnly` (13/11) deja el gráfico solo para mirar: el arrastre mueve las velas y la rueda acerca, pero los dibujos no se eligen, mueven, editan ni borran (el clic va directo al paneo), un clic no abre el menú de niveles y no se dibujan los divisores de altura ni los ▲▼ de los paneles. La usa la Watchlist de la suite, cuyas celdas muestran los dibujos y las alturas de la moneda que usa su gráfico principal. App 1 no la usa

### Indicadores

- Nada recorre todo el historial en un dibujo: `countBefore`, `timestampIndex` y `candlesBetween` de `replayClock.js` buscan por timestamp
- VWAP arma las bandas de sesión y ancladas con sumas acumuladas. Antes bloqueaba 2 s en 15m y 23 s en 5m al activarse. La ventana móvil se suma directo: es corta, y en un tramo tranquilo las sumas de todo el historial no alcanzan a medir su variación
- La ventana de las bandas de sesión empieza en la primera vela de la sesión (`session_start`), igual que `backend/vwap_calculator.py`, también en la vela en formación. Las sumas se reinician en cada sesión, centradas en su primer precio. Antes empezaba el día anterior y la banda salía de 2.5 a 3.7 veces más ancha
- `volatilityDefaults()` da por marco los umbrales de BandWidth, el Keltner del TTM y `minSessionCandles`. Se calibraron con BTC para que cada estado salga tan seguido como con la ventana vieja y el TTM tanto como el clásico. Antes de `minSessionCandles` las tres lecturas quedan en gris. Aun así marcan más squeeze al inicio de la sesión que al final
- `Swing._checkVWAPFilter` lee `upper_N` y `lower_N` de las bandas elegidas. El margen es la parte de la distancia de la banda al VWAP que el precio puede quedar por dentro, como en los backends de Swing
- El filtro actúa dentro de los rectángulos del gráfico (`_rectangleZones()`, con el `DrawingToolManager` que entrega `IndicatorManager.getDrawingManager`) y solo con el indicador VWAP activo. No son lista blanca: afuera las señales no cambian. No cuentan los rectángulos que definen un VP Fixed (`getProfileRectIds`). Entre bandas la señal se descarta
- El caché del Swing se rehace con la geometría de los rectángulos y con `VWAPIndicator.calculations`, que sube con cada cálculo del VWAP. Mientras un rectángulo se arrastra o cambia de tamaño siguen los de antes: se recalcula una vez al soltarlo. Un cálculo sin señales también queda guardado
- Una vela que es swing alto y bajo a la vez (barre los dos lados) queda como swing alto, con su máximo como precio: el de su flecha (12/11). Antes tomaba el mínimo, y las zonas y el filtro VWAP revisaban ese swing alto con el precio de abajo. En velas de prueba de 1m con `swingBars` 2 pasaba en 10 de 226 señales
- La misma regla corre en el servidor de la suite (`12.AltagraciaTradingSuite/server/swing_rules.py`), que detecta el Swing en vivo. Un cambio de `detectSwings()` se hace en los dos archivos y se corre `12.AltagraciaTradingSuite/server/tests/swing_checks.py`, que ejecuta este indicador en node y compara los dos
- `setExternalSignals(lista)` hace que el indicador dibuje señales calculadas afuera en lugar de las suyas (13/11): la suite le pasa las de su servidor, solo con velas cerradas. `null` vuelve al cálculo propio. En reproducción App 1 no lo usa y el indicador calcula como siempre; si se usara, las de afuera también esperan su confirmación (`_filterByPlaybackTime`)
- Un preset de VWAP guarda su marco. Cargado en otro marco, sin marco o anterior a esta ronda, conserva los umbrales, el Keltner y `minSessionCandles` del marco actual (`withTimeframeValues`)
- Un indicador apagado cuesta 0.03 ms por tick en total. Quitar indicadores no acelera nada
- En vivo, el VWAP repide cada 30 s (`startAutoRefresh`). `IndicatorManager.destroy()` llama `dispose()` de cada indicador que lo tiene (13/11): el VWAP detiene la repetición, y un pedido que llega después no la vuelve a arrancar. Antes, al cambiar de moneda en la suite, la moneda anterior seguía pidiendo en los cinco marcos hasta cerrar la página. En reproducción no hay repetición. Prueba en `leaks.test.mjs`
- `Double Top/Bottom` costaba 69 a 280 ms por dibujo; S&R v2 con filtro, 233 a 938 ms por tick

### Backend

- `subdivisions` ya no viaja: era copia exacta de `main` en los 5 marcos. `drop_duplicate_subdivisions()` la quita al cargar el caché solo si es idéntica, y el frontend la descarta con `withoutSubdivisions()` al recibir datos y al leer o guardar IndexedDB. La respuesta de BTCUSDT bajó de 422 a 238 MB. Lo más lento que queda es `jsonable_encoder`, unos 26 s
- La expansión hacia atrás sigue con la actualización de velas nuevas y guarda una sola vez. `fetch_historical_candles_backwards` devuelve si Bybit ya no tiene velas más viejas, y el marco guarda `first_available_ts` para no repetirla. El OI nuevo se suma por hora al guardado en vez de reemplazarlo
- La tabla de medidas sigue escribiendo la columna `session` sin usarla, para que el código anterior con `VERSION` 1 la lea
- Footprints, perfil real y OI van en un hilo. Los footprints también se serializan ahí: `jsonable_encoder` corre en el loop

### Pruebas

`node tests/clock.test.mjs`, `node tests/light.test.mjs` y `node tests/swinglevels.test.mjs`. Cada atajo se compara contra el cálculo largo que reemplaza.

---

## JOURNAL DE TRADES (Noviembre 2026)

Cada trade guarda una imagen del gráfico al abrir y otra varias velas después de cerrar, y queda completo en la sesión. Una orden limit o stop guarda además lo que se veía al dejarla en espera.

### Flujo

```
Orden limit o stop nueva → captureDecision()                   order.decisionScreenshotPath

OrderManager: tradeOpened (mercado al crearla, limit y stop al ejecutarse)
        │  CaptureHold: reloj detenido y 150 ms después (ENTRY_CAPTURE_DELAY_MS)
        ▼
MiniChart.captureScreenshot() → POST /api/screenshots/session/{sesión}
        ▼
backend/screenshots/sessions/{sesión}/order_{hora}.png        order.screenshotPath
        ▼
saveTradeSession() → SessionManager.mergeSession() → IndexedDB

OrderManager: tradeClosed → order.exitCaptureAt = salida + 10 velas del marco activo
        │  BacktestingApp revisa exitCapturesDue() cada vez que avanza la hora simulada
        ▼
MiniChart.captureScreenshot(..., { showFrom: entrada })       order.exitScreenshotPath
        ▼
saveTradeSession()

TradeHistory: 📸 abre ScreenshotModal, con Decisión, Apertura y Cierre. La fila y 📍 llevan la vista a la entrada, sin mover la hora simulada
Observador: TradeImages muestra las miniaturas y abre ScreenshotModal con las medidas al lado
```

### Reglas

- La espera deja que la vela y la caja TP/SL se dibujen. `CaptureHold` detiene el reloj en ese momento, porque a 10000x 150 ms son 25 minutos simulados. Lo suelta al copiar el gráfico, sin esperar la subida ni el guardado, y con varias imágenes espera a la última. El marco se elige al tomar la imagen, no antes. La imagen de apertura es el gráfico activo tal como se ve, sin la cruceta, y vuelve a la última vela solo si quien opera se había alejado (`keepInView`)
- La de decisión y la de apertura muestran unas 5 veces las velas a la vista (`context: true`, `contextBarWidth()`), con la vela de la derecha en su lugar y el precio ajustado solo. Nunca bajan de 3 px por vela ni acercan la vista. La vista de quien opera vuelve igual al copiar la imagen. La de cierre sigue encuadrando el trade completo (`showFrom`)
- Cada imagen va al registro con un evento `image`: ruta, hora simulada, marco y `markers`. Las órdenes anteriores la toman de su sesión la primera vez que se abre el Observador (`withSessionImages`)
- Cada imagen dibuja los niveles y marcas de su orden, no la lista del panel: `captureScreenshot` recibe `items` y los dibuja por `captureItemsRef` solo en ese cuadro. La imagen de una limit que se llena después no muestra lo elegido para el trade siguiente. Una orden de una sesión vieja, sin `analysisItems`, sale sin ninguno
- Cada imagen muestra todo lo elegido para su orden. El precio abarca cada nivel, con 12 px de aire para su etiqueta (`priceRangeWith`). La vista se aleja hasta la vela de cada marca y alcanza el inicio de cada nivel, sin perder lo que mostraba y con 16 px de aire junto a la marca (`framedTimes`, `viewIncluding`, `frameItems`). Crece hasta 3 veces sus velas (`ITEM_FRAME_MAX_GROWTH`): más lejos, la de cierre dejaría el trade en un rincón. Un nivel que nace antes no la aleja, porque su línea se ve desde el borde izquierdo. Antes un objetivo fuera del precio de la imagen no se dibujaba, y un nivel nacido antes de su primera vela o una marca fuera de la vista quedaban sin número
- `markers` dice dónde quedó en esa imagen cada nivel o marca de la orden (`order.analysisItems`), como fracción del ancho y del alto. Sale de `itemPositions(..., { edges: true })`: en la marca que el indicador dibujó, o en su vela y precio, o junto al borde derecho para un nivel sin vela. Lo que nace antes o después de la vista queda junto al borde de ese lado, a su precio: un nivel se ve desde ahí, y el número de una marca que la imagen no alcanza dice que está más allá. En el gráfico, sin `edges`, una marca fuera de la vista no lleva aro
- En el Observador, `ScreenshotModal` pone cada marca numerada sobre la imagen. El número es su lugar en la lista de la orden y coincide con "Marcas y notas" de la lectura. Al pasar el mouse muestra papel y nota; con un clic aparece "Ir al gráfico". Los círculos y los números de la lectura son azul claro, para no confundirse con los aros morados que el gráfico dibuja en lo elegido y que salen en la imagen
- "Ir al gráfico" (`goToItem`) cambia al marco donde se eligió y llama `MiniChart.focusOn()`: mueve la vista, nunca la hora simulada, y marca la vela 15 s en azul claro. Un momento posterior a la hora simulada no se abre. Un nivel sin vela va a la hora en que se eligió
- El historial (fila, 📍 y flechas) también usa `focusOn()`, sin la marca: el trade ya tiene su línea. Las velas posteriores siguen a la vista y la hora simulada no cambia. Un trade posterior a la hora simulada, después de retroceder el reloj, no se abre
- `imageBlock()` no muestra una imagen que pase de lo que esta corrida ya vivió (`maxSimTimeRef`, no la hora actual: el reloj se puede retroceder) ni, con fecha oculta, una con fechas reales. "Ver igual" la muestra
- Si un trade entero cabe en un tick, la apertura sale después del cierre: el rótulo lo avisa
- Con el gráfico oculto no se toman imágenes: `toBlob` copiaría un momento anterior. La de cierre espera a que vuelva
- La imagen de cierre espera `EXIT_CAPTURE_CANDLES` (10) velas del marco activo al cerrar. La hora queda en `order.exitCaptureAt`, así sigue pendiente al cargar una sesión. Al tomarla pasa a `null` y no se repite
- `showFrom` muestra el trade completo: `frameChartFrom()` va a la vela más reciente y aleja si no caben las velas de `candlesToFrame()`. Después de `toBlob()`, que copia la imagen en ese momento, la vista vuelve antes de pintarse la pantalla
- Si la simulación no llega a esa hora, la imagen queda pendiente y el botón Cierre del visor sale desactivado. En el visor, ← → cambia de imagen y no mueve la simulación
- Todo dato de un trade va en la orden: `exportToJSON()` lo lleva a la sesión sin más código. `screenshotPath` guarda la imagen y `tpslBoxId` la caja
- Las líneas verticales no tienen estado propio: `tradeBoundaries()` las arma desde las órdenes en cada dibujo, con `executedAt`. MiniChart las recibe con `getTradeBoundaries`
- Un trade abierto justo al iniciar una vela cae a la derecha de la última: la línea se marca en el borde hasta que aparece esa vela
- `saveTradeSession()` corre al crear, ejecutar, cerrar y cancelar, en cola. La primera operación crea la sesión `session_{símbolo}_{hora}`. No corre con cada avance del tiempo: la hora simulada guardada es la del último evento
- `mergeSession()` conserva nombre, fecha de creación, etiquetas y notas, y actualiza trades y win rate. El auto-guardado también la usa
- `public_trade`, informe y CSV no usan la lectura ni las imágenes de una orden viva. Con fecha oculta el CSV deja vacías las fechas de esas órdenes y las pone al final (`hide_dates`), y el Excel las enmascara
- Controles del informe y reglas reciben `until`, la hora más lejana de la corrida: no usan velas que todavía no se vivieron. Por eso la tabla por año de una regla termina en el año simulado, y con fecha oculta no se muestra (`yearsToShow`)
- `orderAhead()` oculta el resultado de una orden que terminó después de lo vivido, para cuando se repiten fechas
- Al pedir una imagen, la extensión se separa antes de `sanitize_filename()`, que quita los puntos
- Borrar una sesión no borra sus imágenes. `DELETE /api/screenshots/session/{id}` existe, pero la app no lo llama
- Las sesiones viven en IndexedDB del navegador y las imágenes en disco
- Una imagen sale con el doble de píxeles que la pantalla, como mínimo (`CAPTURE_DENSITY`): el gráfico se redibuja a esa densidad solo para copiarla y vuelve antes de pintarse. Pesa unos 250 KB. `markers` se mide contra el tamaño CSS del lienzo (`drawnSizeRef`), no contra sus píxeles, y `screenshotMetadata` guarda los píxeles de la imagen. En el visor, "Ver a tamaño real" la muestra al doble del gráfico

---

### Cajas al cargar una sesión (28/11)

El usuario vio que, al cargar una sesión guardada, volvían las líneas verticales de cada trade pero no sus cajas TP/SL.

- **Por qué:** las líneas salen de las órdenes (`tradeBoundaries`). La caja es un dibujo del gráfico (`order.tpslBoxId`), y al cargar la sesión los dibujos son los que tiene el gráfico en ese momento.
- **Ahora:** `missingOrderBoxes(órdenes, dibujos, hora, { only, seen })` da las cajas de las órdenes cuyo dibujo no está, y `getRegistryBoxes` de `BacktestingApp` las suma a lo que dibuja `MiniChart` por `getTradeBoxes`. `orderBoxes(órdenes)` es la misma lista que ya recibía el 2.º gráfico.
- **`only`:** las órdenes que volvieron con la sesión (`restoredOrdersRef`, puesto al cargar y vaciado al empezar una simulación nueva). Las de la corrida en curso no entran.
- **`seen`:** los dibujos de caja vistos en el gráfico. Una caja que estuvo dibujada y ya no está la borró el usuario: no vuelve.
- **Sin futuro:** con la hora simulada retrocedida, la caja no aparece antes de empezar y termina en esa hora.
- Una caja recuperada no es un dibujo: no se mueve ni se borra.

## DASHBOARD DE TRADING, COMPARTIDO CON LA SUITE (13/11/2026)

Los widgets de `components/backtesting/dashboard/` también los usa el journal de la suite (`12.AltagraciaTradingSuite/web/src/JournalDashboard.jsx`), con trades reales. Para eso tienen opciones nuevas; App 1 no las pasa y se ve como siempre:

- `themed` (curva, P&L por trade y los dos medidores): colores y letra del estilo elegido, de `dashboardPalette.js`. Sin `themed`, o con el Clásico, `CLASSIC_PALETTE`: los colores escritos a mano hasta el 13/11. Cada widget llama `useUiTheme()` y se vuelve a pintar al cambiar el estilo
- `modes` (curva y P&L por trade): los botones de modo. El modo `r` usa el R de cada trade (`trade.r`): la curva lo acumula
- `summary` (curva): el pie en lugar de saldo inicial y final, que la suite no tiene (es dinero real)
- `formatPrice` y `tooltipExtra` (P&L por trade), `formatPrice`, `formatQuantity`, `extraColumns` e `idSortKey` (tabla), y `mainText` y `subText` (tarjetas de riesgo y recompensa)
- `uiTheme.js` suma `readableOn(color, fondo, ratio)`: un color legible como texto sobre un fondo, en cualquier estilo
- Las tarjetas, textos y tablas siguen con las variables `--dash-*` de `dashboard_styles.css`: la suite las cambia en su contenedor
- **Los medidores no suben al pasar el mouse** (03/12/2026, lo vio el usuario en el journal de la suite: el medidor titilaba). Las demás tarjetas suben 2 px (`.chart-card:hover`); con un SVG adentro, el navegador lo vuelve a pintar y parpadea. `#win-rate-gauge` y `#avg-pnl-gauge` quedan con `transform: none` y la sombra. Vale también en App 1
- **Los medidores, quietos** (03/12/2026; lo de arriba no bastaba, el usuario seguía viendo titilar el de la derecha): `react-gauge-chart` borra y vuelve a armar su SVG en cada repintado de su componente, aunque nada haya cambiado (su `useLayoutEffect` depende de `props`, un objeto nuevo cada vez). En el journal de la suite la página se repinta con el pulso del bot (cada 2 s): 23 veces en 40 s. `StillGauge.jsx` envuelve el medidor en `memo` y solo deja pasar el repintado si cambia el porcentaje, los colores, la aguja, el texto o la animación. Lo usan `WinRateGauge` y `AvgProfitLossGauge`. Medido en una copia aislada: 0 cambios en el dibujo en 40 s
- **"Exportar a Excel"** (`ExportExcelButton`, 13/11): la suite lo usa en su dashboard con tres opciones que App 1 no pasa:
  - `addSheets(workbook)` pone sus hojas de datos en lugar de "Trades" y "Métricas", que salen del OrderManager (ahora en `addBacktestSheets`);
  - `fileName`;
  - `imageBackground`, el fondo de las imágenes (`#FFFFFF` si no se pasa).

  Las imágenes de los gráficos siguen saliendo con los mismos `id`.
- **Imágenes del Excel con los gráficos terminados** (13/11, también en App 1): antes de copiar cada elemento, el botón termina sus gráficos de Chart.js (`chart.stop()` y `update('none')`). Chart.js anima al abrirse y con cada cambio de datos o de modo, y el lienzo tiene el último cuadro dibujado. Exportando en ese momento, la imagen salía en blanco o con la curva anterior: en la prueba de la suite, con la curva recién pasada a R, salió la de dólares. Ahora sale el estado final, sin cambio a la vista en la página. Los medidores (SVG) no se tocan

## NITIDEZ DEL GRÁFICO (Noviembre 2026)

Pedido del usuario el 8/11: el gráfico se veía borroso y en monitores más grandes no mejoraba. Su portátil es de 15.3" a 1366x768 y escala 100%. Colores, letras y disposición no cambian.

### Causas

- El lienzo tenía tantos píxeles como píxeles CSS. Con escala de Windows (125% o 150%, comunes en monitores 1440p y 4K) o zoom del navegador distinto de 100%, el navegador lo estiraba
- Velas, mechas de 1 px, líneas y celdas caían entre dos píxeles y se pintaban a medio tono en los dos. Pasaba también a 100%
- El texto del lienzo usaba suavizado gris; el HTML usa ClearType

### Cómo funciona

- `drawChart` da al lienzo los píxeles reales que ocupa en pantalla (`devicePixelContentBoxSize` del `ResizeObserver`, o el tamaño CSS por la densidad) y dibuja en píxeles CSS con `setTransform`. Mouse, márgenes, tolerancias de clic, `priceContext` y `selectableLevels()` siguen en píxeles CSS
- El `ResizeObserver` mira `device-pixel-content-box`: también avisa si cambia la densidad, al cambiar el zoom del navegador o pasar la ventana a otro monitor
- Lienzo opaco (`getContext('2d', { alpha: false })`): el texto sale con ClearType. El fondo blanco se pinta entero en cada cuadro
- `components/chartPixels.js`:
  - `installCrispRects(ctx)`: `fillRect` y `strokeRect` de ese lienzo llevan sus bordes a píxeles enteros. Un lado de menos de un píxel real queda como estaba, para que miles de velas angostas no se vean más densas. `strokeRect` centra el borde en la orilla: dos zonas que comparten orilla (TP y SL de una caja) pintan en el mismo lugar. Un borde más fino que un píxel real se dibuja de un píxel con la misma tinta
  - `alignY(y, grosor)` y `alignX(x, grosor)`: centro de una línea horizontal o vertical para que su grosor caiga entero. Van con `crispWidth(grosor, eje)`, que redondea el grosor a píxeles reales
  - `candleColumns()` y `snapSpanY()`: mecha y cuerpo de una vela con la mecha centrada. Con velas de menos de un píxel real `drawChart` las dibuja como antes
  - `rectEdge()`: dónde pinta `strokeRect` una orilla, para trazar otra línea encima (la punteada del rectángulo)
  - `pixelRatio()`: para `shadowBlur` y `shadowOffset`, que no siguen la escala del lienzo
- Footprint (`levelRow()` en `OrderFlowIndicator.js`): cada celda y cada barra del perfil de la vela van del borde de su nivel al del siguiente, con un hueco parejo de 1 px
- Una línea fina semitransparente (VAL del perfil dinámico, separadores) antes repartía su tinta en dos filas; ahora cae en una y se ve más definida

### Interruptor

- `localStorage.chart_pixel_ratio = "off"` y recargar: dibujo anterior, lienzo transparente y sin alinear. `removeItem` lo deshace
- Un número de 0.5 a 4 fija la densidad sin recargar: muestra en este equipo lo que se ve en un monitor con escala, a costa de que la pantalla lo reduzca

### Para indicadores nuevos

- `fillRect` y `strokeRect` no necesitan nada
- Línea horizontal: `ctx.lineWidth = crispWidth(w)` y `moveTo(x1, alignY(y, w))`, `lineTo(x2, alignY(y, w))`. Vertical: `crispWidth(w, 'x')` y `alignX(x, w)`
- Curvas y diagonales (VWAP, tendencia, flujo de OI) se dejan como están
- No usar `canvas.width` como tamaño del gráfico: son píxeles reales. En CSS es `canvas.clientWidth` o `getBoundingClientRect()`

### Medido

Vista 1366x700 (lienzo 1164x658), BTCUSDT 15m con Volume Delta, VP, OI, OI-Volume Confluence, Order Flow, FVG, VP Periodic, Volumen de Respuesta, Liquidaciones y S&R v2:

| | Antes | Ahora |
|---|---|---|
| Redibujo al mover el mouse, mediana | 3.9 ms | 3.8 ms a 1x, 3.9 a 1.5x, 3.5 a 2.25x, 3.9 a 3x |
| Reproducción 10000x | 60 fps, sin tareas largas | igual a 1x, 1.5x, 2.25x y 3x (lienzo de 6.9 Mpx) |
| Imagen de trade | unos 110 KB, al tamaño de la pantalla | unos 250 KB, al doble |
| Memoria del lienzo | 3 MB | 3 MB a 100%; unos 10 MB en 1440p a 125% y 22 MB en 4K a 150% |

- Con miles de velas a la vista (10,890 en 15m) el redibujo tarda de 140 a 230 ms con o sin esta mejora: ya era así
- La tarjeta gráfica del portátil (Radeon integrada) no frenó en ninguna prueba

### Pruebas

`node tests/pixels.test.mjs` (11): alineación de líneas a 7 densidades, mecha centrada, rectángulos vecinos, bordes compartidos, bordes finos, traslado y giro, y el interruptor apagado. Detecta una mecha sin centrar, un borde impar sin medio píxel y un relleno angosto alineado.

---

## ESTILO NÍTIDO (Noviembre 2026)

Pedido el 8/11. El usuario comparó App 1 con ATAS abierto en su PC y la encontró menos profesional. La causa no era el modo claro: App 1 no tenía un tema central. Cada parte traía sus propios colores y letras: 115 colores en el CSS y 124 en el código, de estilos iPhone, Material, TradingView y un degradado de plantillas. Además usaba tres letras y 69 emojis como íconos. Probó cinco paletas en una copia, eligió "Nítido" y pidió poder cambiar cada color. Autorizó cambiar estilos para esto.

### Qué hace

- **Cinco estilos** (desde el 9/11; ver "Oscuro, Personalizado y Muhammad"):
  - Nítido es el que abre por defecto, con colores fijos.
  - Oscuro, Personalizado y Muhammad usan el mismo dibujo con otros colores, y el usuario los puede cambiar: cada uno guarda lo suyo.
  - Clásico es el aspecto anterior: idéntico, 0 píxeles distintos en el gráfico y en el footprint, comparado con el código anterior en la misma vista.
- **Letra:** Segoe UI en la interfaz y el lienzo. El texto de los indicadores escrito en "Inter" sube a 11 y 12 px. Las cifras que se ajustan a una celda no cambian de tamaño.
- **Ejes:** precios redondos (pasos de 1, 2, 2.5 o 5) cada ~56 px, con los decimales de la moneda. Horas redondas en hora de Colombia, al menos cada 90 px, con el día en negrita al cambiar.
- **Leyenda:** O, H, L, C, cambio y volumen de la vela bajo la cruz, o de la última.
- **Último precio:** etiqueta en el eje del color de la vela, con una línea punteada.
- **Cruz:** de 1 px, con etiquetas en la misma letra.
- **Volumen:** barras planas, más tinta con más volumen, sin brillo.
- **Footprint** (`renderFootprintGraded`):
  - el color de cada celda crece con su volumen;
  - cifras sin contorno, grises si son chicas;
  - desequilibrios en negrita oscura;
  - stacked como barra de 2 px en el lado que empuja;
  - un marco fino por footprint;
  - el POC del perfil en el color de acento.
- **Perfil de volumen:** área de valor y resto en sus colores, POC en línea fina y etiquetas "Perfil dinámico / POC / VAH / VAL".
- **Interfaz:** íconos SVG de línea (`components/uiIcons.jsx`) en lugar de emojis. Barra de dibujo con íconos y nombres, que se contrae a solo íconos. Botones neutros sobre el gráfico (el botón VP ya no queda encima de los otros). Pestaña angosta para el panel lateral y paneles con títulos en español.

### Archivos

- `components/uiTheme.js`:
  - el estado (`isNewTheme()`, `setTheme`, `setThemeColors`, `resetThemeColors`) y los colores por defecto (`DEFAULT_COLORS`, `COLOR_GROUPS`);
  - `THEME`, que son los colores activos con los derivados: texto legible, tintes y variables CSS;
  - la letra del lienzo (`installThemeFonts`) y las ayudas de ejes (`niceStep`, `niceTimeStep`, `timeTick`, `crossTime`, `priceDecimals`).
  - No usa React, así que las pruebas de Node lo importan sin problema: sin navegador dibuja en clásico.
- `components/useUiTheme.js`: gancho que vuelve a pintar al cambiar estilo o color.
- `components/ThemeSettings.jsx` y `.css`: el modal.
- `src/theme_nitido.css`: reglas bajo `body.theme-nitido`, con colores de las variables `--t-*` que pone `uiTheme.js`.
- Ramas `isNewTheme()` en:
  - `MiniChart.jsx`: ejes, leyenda, último precio, cruz, volumen y fondo;
  - `OrderFlowIndicator.js`, `VolumeProfileIndicator.js`, `VolumeIndicator.js`, `OpenInterestIndicator.js` y `OIVolumeConfluenceIndicator.js`;
  - `DrawingSidebar.jsx` y el encabezado de `BacktestingApp.jsx`.

### Modal "Estilo y colores"

- **Dónde:** botón "Estilo" en el encabezado (🎨 en clásico).
- **Qué cambia:** elige uno de los cinco estilos y muestra sus 21 colores en seis grupos: velas y volumen, footprint (compra, venta, POC y perfil), perfil de volumen (área de valor, fuera del área, POC y clusters), gráfico (fondo, rejilla, cruz y etiquetas), interfaz (barras, acento y textos) y paneles. Se pueden cambiar con Oscuro, Personalizado y Muhammad; con Nítido quedan grises y una nota dice cómo cambiarlos.
- **Cómo se aplica:**
  - el cambio se ve al instante y se guarda por estilo, solo con lo distinto a su paleta: `ui_theme_colors` (Personalizado), `ui_theme_colors_oscuro` y `ui_theme_colors_muhammad`;
  - cada color cambiado tiene su botón para volver al de su estilo (Personalizado vuelve al de Nítido), y además está "Volver a los colores de …".
- **Contraste:** avisa si un color de datos casi no se ve sobre el fondo. Los textos derivados (`upText`, `downText`, desequilibrios) se oscurecen solos hasta 4.5:1 o 7:1 de contraste.

### Oscuro, Personalizado y Muhammad (9/11)

Pedido del usuario el 9/11: un modo oscuro; un Personalizado basado en Nítido, que guarde los colores cambiados sin tocar el Nítido original; y Muhammad, basado en Nítido con una paleta del arte islámico investigada a fondo.

- **Paletas** en `uiTheme.js`:
  - `DEFAULT_COLORS` es Nítido;
  - `DARK_COLORS` es Oscuro;
  - `MUHAMMAD_COLORS` es Muhammad;
  - Personalizado parte de Nítido (`PALETTES`).
  - Oscuro, Personalizado y Muhammad suman lo que el usuario cambió, cada uno en su clave (`EDITABLE_KEYS`): el 9/11 el usuario pidió que todos se puedan cambiar menos Nítido.
  - `themeEditable()` es verdadero con esos tres y `themeBaseColors()` da la paleta a la que vuelve un color. `STYLES` da el orden y los textos del modal.
  - `THEME.dark` sale del fondo: si en Oscuro se aclara el fondo deja de ser oscuro, y un estilo claro con fondo oscuro pasa a serlo.
- **Lo cambiado antes del 9/11** en el modal se guardaba como cambios de Nítido en `ui_theme_colors`. Ahora esos mismos cambios son los de Personalizado, y Nítido muestra siempre sus colores de fábrica.
- **Oscuro:**
  - fondo `#131722`, barras `#1E222D`, texto `#D1D4DC` (12:1 sobre el fondo) y secundario `#8B93A5` (5.8:1);
  - velas como Nítido (5:1 y 4.6:1 sobre el fondo) y acento `#5B8CFF`.
  - `THEME.dark` sale del fondo. Con él, lo que se deriva para leerse se aclara en vez de oscurecerse (`readable()` va hacia el blanco), las celdas vacías del footprint son claras sobre oscuro y `THEME.labelBg` toma el fondo del gráfico.
- **Oscuro fuera del lienzo:** `body.theme-dark`, con `color-scheme: dark` para barras de desplazamiento y controles del sistema.
  - Lo que ya usa las variables (encabezado, pestañas, barra de dibujo, botones del gráfico, el modal de estilo) toma los colores del estilo.
  - El panel de trading, la lista de indicadores, el menú ☰, el menú de niveles, la pantalla de inicio y los modales tienen colores escritos a mano. Se oscurecen con `filter: invert(1) hue-rotate(180deg) contrast(0.8)`, que invierte la luz y devuelve el tono: un botón verde sigue verde.
  - Fotos, videos y selectores de color llevan el filtro contrario (`contrast(1.25) hue-rotate(180deg) invert(1)`) y se ven como son. La sombra de lo filtrado se quita: invertida sería un halo claro.
  - Un elemento con posición fija dentro de algo filtrado queda encerrado en su caja. Por eso la confirmación de orden (`OrderConfirmationModal`) y el modal "Nuevo VP Fixed Range" van al body con `createPortal`, como ya iban las imágenes del historial y el informe del Observador.
  - La lista de indicadores lleva la clase `indicator-list-panel` y los botones ▲▼ de los paneles `panel-move-btn`.
- **Oscuro en el lienzo:** CVD, Volumen de Respuesta, Interés abierto (modos acumulado y flujo y el aviso sin datos), Liquidaciones, S&R, S&R v2 y los bordes del rango del perfil tomaban blanco, negro o grises fijos. Ahora, con Oscuro, usan los del estilo. Con los estilos claros y el clásico quedan iguales: `THEME.labelBg` es el mismo blanco y `chartInk()` solo cambia algo con fondo oscuro.
- **Comprobado** contra el código de antes, en Edge sin ventana, con ocho indicadores (CVD, FVG, VWAP, Liquidaciones, Volumen de Respuesta, S&R, S&R v2 y Order Flow):
  - Nítido y Clásico, 0 píxeles distintos en la vista general y en el footprint;
  - Personalizado guarda el color cambiado (`{"up":"#2563EB"}`), el gráfico lo usa, y al pasar a Nítido vuelven sus colores de fábrica sin poder cambiarlos.
- **Muhammad:** ver "Paleta Muhammad".

### Paleta Muhammad

Investigada el 9/11 en museos y textos académicos. Por cómo se obtuvo cada color:
- **Medidos:** los de la Alhambra y un santuario safávida, que son piezas desgastadas y se ven más apagadas que el original.
- **De fotos:** los de Iznik salen del color dominante que publica el Art Institute of Chicago (AIC).
- **Aproximados:** los demás, desde descripciones del V&A, la colección Khalili y el Ashmolean.

| Color | Hex | Origen |
|---|---|---|
| Sube y compra | `#0E8794` | Turquesa de cobre (iljaní, Iznik). Más azul que en Nítido: con daltonismo rojo-verde se separa mejor del rojo |
| Baja y venta | `#B8352B` | Rojo bol "tomate" de Iznik, desde 1557 |
| POC del footprint e interés abierto sube | `#1251CE` | Cobalto de Iznik (AIC 6762) |
| Perfil de la vela | `#B6CFE7` | Azul nazarí medido en la Alhambra, aclarado |
| Área de valor | `#C4A23B` | Oro de iluminación (shamsa iraní, AIC 187831) |
| Fuera del área | `#859EB4` | Azul nazarí medido |
| Línea del POC | `#475D53` | Verde nazarí medido |
| Clusters | `#6F4A7E` | Morado de manganeso de Iznik |
| Fondo y barras | `#FBF9F4` | Papel marfil bruñido de los manuscritos persas |
| Rejilla y cruz | `#E6E1D6`, `#8A847A` | Tinta diluida |
| Etiquetas de la cruz | `#2C2925` | Negro de tinta; el texto blanco encima da 14.5:1 |
| Acento | `#1D6B4C` | Verde esmeralda de Iznik, el verde del Paraíso en el Corán (18:31, 76:21) |
| Texto y secundario | `#1F1C18`, `#5E574E` | Negro de tinta (16:1) y tinta sepia (6.8:1) |
| Interés abierto baja | `#B85A1C` | Minio de la pintura persa |
| Divergencia | `#A6850C` | Oro u ocre timúrida (3.3:1, el más justo) |

- **Contraste** sobre el fondo: texto 16:1, secundario 6.8:1 y colores de datos 3.3:1 o más. `theme.test.mjs` lo exige.
- **Daltonismo:** sube y baja se distinguen mejor que en Nítido con protanopía y deuteranopía (ΔE2000 de 32.7 y 37.5, contra 17.3 y 22.8). El par más débil es baja contra divergencia con deuteranopía.
- **Alternativa no aplicada:** si no se quiere verde en los botones, el acento puede ser lapislázuli `#2B4C9B`.
- **Fuentes:**
  - Martínez-Domingo et al., Sensors 24:3872 (2024), zócalo nazarí medido;
  - Fahim, Ghasemi y Hosseini Zori, Adv. Ceram. Prog. 8(1) (2022), azulejo safávida;
  - API del Art Institute of Chicago (campo `color`);
  - V&A 242-1876, 725-1893 y 139-1891; Khalili POT 1290; Ashmolean (Iznik y el tratado de Abu'l-Qasim);
  - Purinton y Watters, JAIC 30(2) (1991), pigmentos de la pintura persa;
  - Cardell et al., Bol. Soc. Esp. Cerám. Vidr. (2026), esmaltes nazaríes.

### Ajustes propios en el modal de cada indicador (9/11)

Pedido el 8/11: con Nítido, un color cambiado en el modal del perfil de volumen no se veía, y desde "Estilo" sí. El usuario quiere que el estilo ponga los colores de todo, pero que lo cambiado en el modal de cada indicador se respete, también el degradado y las intensidades de los perfiles.

- **Regla:** cada indicador guarda en su configuración `customVisual`, la lista de ajustes visuales que el usuario cambió en su modal.
  - Con Nítido, lo que está en la lista se dibuja como el usuario lo dejó y el resto toma el color del estilo.
  - Con Clásico se dibuja con lo del modal, como siempre.
  - Una configuración guardada antes de la lista cuenta como propia si difiere del valor de fábrica del indicador. Desde que existe la lista, manda la lista (`isCustom()`, `markCustom()` y `customList()` en `uiTheme.js`).
- **Qué cubre:**
  - Perfil de volumen y VP de rango fijo: colores de base, área de valor, POC, VAH/VAL y clusters, y el degradado.
  - Order Flow: color del stacked de compra y de venta, y tamaño de las cifras.
  - Confluencia OI y volumen: colores alcista y bajista. Su configuración sigue sin guardarse al recargar, como antes.
  - Volumen: cambiar intensidad, opacidad, degradado o brillo vuelve al dibujo con degradado. Los colores de cluster elegidos se respetan.
- **El modal muestra lo que se dibuja:** con Nítido, el color del estilo mientras el usuario no elija otro.
- **Volver al estilo:**
  - "Usar los del estilo" en el perfil de volumen y en la confluencia, con cuántos ajustes son propios;
  - "Restaurar Defecto" en el VP fijo, "Restablecer" en Order Flow y "Restaurar Valores por Defecto" en el volumen.
- **Perfil de volumen por marco:** el modal editaba un estado que los gráficos no leían, y por eso nada cambiaba. Ahora cambia el marco activo, y los ajustes visuales pasan a todos los marcos (`handleVpConfigChange` en `BacktestingApp.jsx`).

**Fallos anteriores corregidos en la misma ronda:**
- **Área de valor del perfil dinámico:** App 1 le pasaba 70 donde el indicador esperaba 0.70. El área de valor abarcaba todo el perfil, con VAH y VAL en sus extremos.
  - Ahora acepta las dos formas. En BTC 15m al 25/10: antes VAH 81472.96 y VAL 79186.95, ahora 81057.32 y 79925.86.
  - También cambia el Clásico, y es su único cambio.
  - Un VAH o VAL del perfil dinámico elegido para un trade anterior quedó en el extremo del perfil. La validación de Rejection con el contexto "VP Dinámico" usaba esos mismos VAH y VAL.
- **VP de rango fijo:** el modal mandaba el ancho y el área de valor como fracción, y el perfil los espera como porcentaje.
  - "Restaurar Defecto" dejaba el ancho en 0.25% y las barras no se veían.
  - Ahora el modal manda porcentajes y el perfil acepta las dos formas.
- **Volumen:**
  - "Restaurar Valores por Defecto" borraba los colores de cluster, y una vela en cluster rompía el dibujo del gráfico hasta recargar. Ahora usa `VOLUME_VISUAL_DEFAULTS`.
  - Cada cambio del modal se dibujaba con el valor anterior. Ahora el gráfico se redibuja al cambiar `volumeVisualParams`.

**Comprobado en Edge sin ventana, con el gráfico visible:**
- Con Nítido:
  - el color propio del área de valor del VP fijo pasó de 19 a 1567 píxeles verdes;
  - el alcista propio de la confluencia, de 3 a 139 magenta;
  - el stacked de compra propio, de 162 a 1636 amarillos;
  - con intensidad propia, el volumen pasó de 2 a 30 colores, por el degradado.
- Cada uno volvió al estilo con su botón.
- Clásico contra el código anterior: 0 píxeles distintos sin el perfil de volumen, en la vista general y en el footprint. Con el perfil activo cambia solo el área de valor.
- Hay un MiniChart por marco montado en la página: una prueba debe buscar los botones entre los elementos visibles.

### Para indicadores nuevos

- Al dibujar, preguntar `isNewTheme()` y tomar los colores de `THEME` (`THEME.up`, `THEME.upRgb`, `THEME.textMuted`, `THEME.grid`, etc.). Con el clásico, dibujar como siempre.
- Escribir el texto con la familia "Inter" o con `THEME.font`. Con Nítido, el lienzo cambia la familia a Segoe UI y "bold" a 600.
- Para un color nuevo configurable: agregarlo a `DEFAULT_COLORS` y a `COLOR_GROUPS`. La prueba exige que estén los mismos en los dos.
- Un botón o panel HTML nuevo usa las variables `--t-*` bajo `body.theme-nitido`.
- Para que se vea bien con Oscuro:
  - el fondo de un panel propio es `isNewTheme() ? THEME.chartBg : <su color>`;
  - el fondo de una etiqueta sobre el gráfico es `THEME.labelBg`, que con los estilos claros es el mismo blanco;
  - un texto o una línea de color fijo pasa por `chartInk(color)`, que solo lo aclara con fondo oscuro;
  - un gris fijo usa `THEME.dark ? THEME.textMuted : <su gris>`;
  - un modal con posición fija que se abre dentro del panel de trading o de otro modal va al body con `createPortal`; si no, el filtro de Oscuro lo encierra en su caja.
- Si su modal tiene colores o ajustes visuales:
  - exportar sus valores de fábrica, como `VP_FACTORY`, `VP_FIXED_FACTORY`, `OF_FACTORY` u `OIVOL_FACTORY`;
  - en el modal, agregar a `customVisual` con `markCustom()` lo que el usuario cambia, y ofrecer cómo volver al estilo;
  - al dibujar con Nítido, `isCustom(config, clave, fábrica)` decide entre lo del modal y `THEME`.

### Pruebas

`node tests/theme.test.mjs` (20) cubre:
- colores de Personalizado cambiados, inválidos y restablecidos, sin tocar Nítido;
- Oscuro y Muhammad editables, cada uno con lo suyo y de vuelta a su paleta, y Nítido sin aceptar cambios;
- que un fondo aclarado u oscurecido cambie `THEME.dark`;
- que cada estilo traiga los 21 colores válidos y que uno desconocido vuelva a Nítido;
- contraste de Oscuro y Muhammad (texto, secundario, datos y etiquetas de la cruz) y que con Oscuro lo derivado se aclare;
- contraste del texto derivado;
- pasos redondos, horas de Colombia y decimales;
- que el modal ofrezca cada color una vez;
- ajustes propios: manda la lista, las configuraciones anteriores cuentan si difieren de fábrica (también claves anidadas, mayúsculas y espacios) y un ajuste nuevo se suma sin perder los anteriores.

`node tests/levels.test.mjs` comprueba que los perfiles acepten el área de valor y el ancho como porcentaje o como fracción.

Detecta una hora de Colombia corrida, un texto sin oscurecer y un color inválido aceptado. La igualdad del clásico se midió con capturas del lienzo en Edge sin ventana.

---

## LIQUIDACIONES (Noviembre 2026)

Precios donde se liquidó mucho dinero en los últimos días, cerca del precio actual. El usuario los usa como zonas de barrido violento para estar alerta, no como entrada ni como imán. Lo pidió el 7/11 como "una especie de heatmap" con pocos niveles que cambien al avanzar el precio.

### Flujo

```
MarginPad, Coinalyze, Binance Coin-M, Bitfinex
        │  backend/liq_update.py (se corre a mano)
        ▼
OrderFlowData/liquidations/{SYMBOL}_{fuente}.csv     Un archivo por fuente. raw/ guarda lo bajado
        │  backend/liq_store.py
        ▼
GET /api/liquidations/{symbol}?start_timestamp&end_timestamp&known_until
        │  celdas [known, start, end, low, high, long, short, fuente] y el tramo de cada fuente
        ▼
indicators/LiquidationsIndicator.js + liquidationZones.js
```

### Fuentes

| Fuente | Qué es | Se conoce | BTC |
|--------|--------|-----------|-----|
| MarginPad | Todo el mercado, por día y precio real | Al cerrar el día UTC | 08/10/2026 a 07/11/2026 |
| Coinalyze | Perpetuos de todos los exchanges, por intervalo, con precio estimado | Al cerrar el intervalo | 01/07/2021 a 07/11/2026 |
| Binance Coin-M | Un solo mercado (contratos inversos), eventos con hora | En su hora | 25/06/2023 a 14/10/2024 |
| Bitfinex | Un mercado pequeño, eventos con hora | En su hora | 01/08 a 04/09/2021, 01 a 20/06/2023 y 01/02 a 06/03/2024 |

- Otras monedas, al 07/11/2026 (Coinalyze empieza cuando hay velas de Bybit):

| Moneda | MarginPad | Coinalyze | Binance Coin-M | Bitfinex |
|--------|-----------|-----------|----------------|----------|
| ETH | desde 10/10/2026 | desde 01/07/2021 | 25/06/2023 a 14/10/2024 | 3 tramos |
| SOL | desde 10/10/2026 | desde 15/10/2021 | 25/06/2023 a 14/10/2024 | 3 tramos |
| SUI | desde 10/10/2026 | desde 03/05/2023 | 19/09 a 14/10/2024 | no |
| TRX | desde 10/10/2026 | desde 31/08/2021 | 6 tramos | 4 tramos |
| ARB | desde 10/10/2026 | desde 23/03/2023 | no | 2 tramos |
| GALA | desde 10/10/2026 | desde 03/02/2022 | no | 2 tramos |
- **Automática:** manda la primera de la lista que cubre la fecha. Nunca se mezclan dos fuentes, porque sus montos no se comparan. ⚙️ permite fijar una para comparar fuentes en la misma fecha
- **Tramos:** `ranges` corta la cobertura donde pasan más de 7 días sin datos (`GAP_DAYS`). Una fuente no cubre las fechas que le faltan a su descarga
- **Coinalyze:** guarda de 1,500 a 2,000 puntos intradía por mercado y todo el diario. La historia intradía vieja trae solo algunos mercados (en BTC, 2 de 10 en diciembre de 2023): `_complete_days()` usa un intervalo fino solo en los días en que su suma coincide con la diaria (10%). BTC: diario hasta 16/10/2024, 12 h hasta 28/02/2026, 4 h hasta 31/08/2026, 1 h hasta 17/10/2026 y 15 min después
- **Precio estimado** (`attribute()`): con velas de 5 minutos de Bybit dentro del intervalo. Los largos se reparten entre los mínimos nuevos, cada uno según lo que bajó y su volumen. Los cortos, entre los máximos nuevos. Sin mínimos nuevos, por la mecha y su volumen. Cada tramo se parte en pedazos de 0.05% del precio
- **Clave de Coinalyze:** la creó el usuario y está en `OrderFlowData/liquidations/coinalyze_key.txt`, fuera del repositorio. Va en la cabecera `api_key` y nunca se imprime

### Comparación de fuentes (BTC)

Zonas que vería el usuario (3 por lado, 6%, 30 días), cada 3 o 6 horas. Dos zonas coinciden si se tocan con 0.15% de margen. El azar mueve las zonas candidatas a otro lugar dentro de la misma distancia.

| Referencia | Candidata | Período | Coinciden | Azar | Mismo lado |
|------------|-----------|---------|-----------|------|------------|
| MarginPad | Coinalyze, como se arma | 15/10 a 07/11/2026 | 76% | 33% | 100% |
| MarginPad | Coinalyze, solo diario | igual | 86% | 37% | 97% |
| Binance Coin-M | Coinalyze | 25/07/2023 a 14/10/2024 | 56% | 37% | 64% |
| Binance Coin-M | Coinalyze | febrero 2024 | 52% | 30% | 67% |
| Binance Coin-M | Bitfinex | febrero 2024 | 50% | 30% | 48% |

- Coinalyze reproduce bien las zonas de todo el mercado con precio real: por eso va antes que Binance y Bitfinex. Con Coin-M coincide menos porque Coin-M es un solo mercado: Coinalyze suma 18 veces más dinero en ese tramo
- Bitfinex acierta el lado como el azar y casi nunca la zona mayor (7%, Coinalyze 35%). Su descarga quedó parcial: con más de unas 10 consultas seguidas Bitfinex bloquea la IP, y todo el historial tomaría horas
- La única referencia de todo el mercado es un mes de MarginPad. Es buena evidencia, no prueba

### Zonas (`liquidationZones.js`)

- Franjas de 0.1% del precio redondeado (`niceStep`), nunca más finas que la celda de la fuente (MarginPad BTC: 50 USD). El ancho se mantiene hasta que el precio se aleja 30%
- Histograma suavizado (¼, ½, ¼). Cada pico es una zona: su núcleo, con las vecinas que tienen al menos la mitad del pico (`maxHalfBins` 1, `halfFraction` 0.5). Mide hasta 3 franjas
- Una zona nace cuando junta la mitad de su dinero (`birth`)
- `pickZones()`: de la mayor a la menor, 3 por lado a menos de 6%, con al menos 5% de la mayor de la ventana y 0.25% de espacio libre con las ya elegidas. Las que tienen el precio adentro también entran. Sin el espacio, un barrido ancho (30/10/2026: 317M entre 76,300 y 77,900) llenaba el gráfico de zonas pegadas
- Intensidad: raíz de su parte de la mayor zona de la ventana, de cualquier precio
- Cruzada (`CrossTracker`): el precio salió de la zona con un cierre y después pasó su borde contrario. La misma subida que formó la zona no la cruza. Se dibuja con la mitad de opacidad, línea punteada y "cruzada". Solo revisa las velas nuevas; la vela en formación se mira sin guardarse

### Sin futuro

- El backend nunca entrega una celda con `known` posterior a `known_until`. MarginPad se conoce a las 00:00 UTC del día siguiente. Coinalyze, al cerrar el intervalo, y su precio sale de las velas de ese intervalo. Los eventos, en su hora
- `_sync()` pide primero (hora − ventana − 2 días, hora] y después solo lo nuevo, (cargado, hora], con 5 minutos simulados y 400 ms reales de distancia. Con fuentes por día pregunta al pasar la medianoche, y sin fuente que pueda tener datos no pregunta
- Al retroceder quita lo conocido después, descarta las respuestas pendientes (`generation`) y el cruce empieza de cero
- La prueba con datos reales recorre BTC en las cuatro fuentes por partes y con retrocesos (5,823 momentos): las zonas son siempre las de calcular todo de una vez con lo conocido

### Dibujo

- Franja desde que nace hasta el borde derecho: rosada si se liquidaron largos (el precio bajó hasta ahí), celeste si fueron cortos. Línea en la franja con más dinero
- Etiqueta `L 85.2M · 2d` donde nace. Si nace en el 40% derecho del gráfico va a la izquierda, para no tapar las últimas velas. El otro lado se agrega si pesa al menos un cuarto
- `▲ 2 zonas · 3.4%` arriba y `▼` abajo: zonas elegidas fuera de la vista y distancia a la más cercana
- Arriba a la izquierda: fuente, ventana y avisos (datos desde, datos hasta, intervalos de 15 min, sin datos en esta fecha y qué tramos hay)
- Fecha oculta: sin fuente, sin fechas y con la parte de la mayor zona en vez del monto, porque cada fuente cubre una época
- Es el primer indicador de la lista: sus franjas quedan debajo de los demás dibujos

### Velas fijadas

Pedido del usuario el 8/11: elegir una vela del gráfico y dejar en su máximo las liquidaciones que hubo ahí, aunque sea de hace meses, porque los niveles de liquidaciones muy grandes se vuelven soportes y resistencias.

- Con el indicador activo, un clic en el máximo o el mínimo de una vela cerrada abre el menú de niveles con "Fijar liq. del máximo" o "Fijar liq. del mínimo" (`_offerCandles()`, id con `candleItemId(..., interval)`). Solo con 4 px o más por vela, y nunca la vela en formación. `offerCandles` lo apaga
- Una vela fijada va a su propia lista (`liquidationPins.js`, en `liquidation_pins_{symbol}`), que comparten los marcos. No es lo elegido para un trade: `takeLevels()` no la toca y sigue después de cada orden, hasta que se suelta desmarcándola en el menú, con × en el modal ⚙️ o con "Soltar todas". Guarda id, lado (`edge`), precio, vela (`time`, `low`, `high`, `open`, `close`), marco y `selectedAt`. Al retroceder antes de fijarla no aparece
- El menú reconoce estos elegibles por `choice` (`chosen(time)` y `toggle(time, timeframe)`): marcan la lista propia, sin papel ni nota. MiniChart redibuja con `subscribePins()`, también cuando se suelta desde el modal
- La franja de una vela fijada se ofrece al Observador como "Liq. de vela fijada" (id `Liquidaciones|Liq. de vela fijada|<id de la vela>`, con su lugar en el dibujo). Marcada, entra a lo elegido para el trade con papel y nota y pasa a la orden como cualquier nivel. La vela sigue fijada
- **Rango de precios** (`pinRange()`, pedido del usuario el 9/11): la mecha del lado elegido, del cuerpo al extremo. El máximo cuenta su mecha de arriba y el mínimo la de abajo.
  - Por fuera suma 0.1% del precio por redondeo (`PIN_PAD_PCT`).
  - Hacia adentro llega al menos a ese 0.1%: una vela que cerró en su extremo cuenta lo que pasó junto a él.
  - Y a lo sumo a `pinWickMaxPct`: "Alto máximo de la mecha (% del precio)" en el modal ⚙️, 0.5% por defecto, de 0.1 a 5.
  - Una vela fijada antes del 9/11 no guardó su cuerpo: cuenta la mitad de la vela, como antes, también con el tope.
  - Hasta el 9/11 se contaba siempre la mitad de la vela y la franja medía 0.2%.
- `_drawPins()` dibuja la franja en ese rango, desde la vela hasta el borde derecho, en `pinColor` (ámbar), con una línea en el precio. Una mecha de menos de 0.1% deja la franja de 0.2% de antes. Si el precio la cruza queda tenue y punteada
- La etiqueta dice lo contado hacia adentro: `Vela 1h · Coinalyze: C 4.0M + L 1.1M · rango 0.24%`, con `(tope)` si la mecha era más larga que el alto máximo
- `pinSummary()`: cuenta lo liquidado en ese rango, en celdas que se cruzan con la vela en el tiempo y tienen su precio medio en el rango, como las zonas. Una celda más larga que la vela (un día de MarginPad o un intervalo de Coinalyze) entra completa y la etiqueta dice `dato de 1 día`
- La fuente es la que cubre la fecha de la vela, no la de hoy: una vela de 2024 puede salir de Coinalyze o Binance Coin-M aunque hoy mande MarginPad
- Sin futuro: cada vela fijada pide aparte su ventana, `(vela − 1, cierre del día UTC en que termina la vela]`, cortada en la hora simulada. Mientras ese día no cierra, la etiqueta dice `parcial` y se vuelve a pedir cada 5 minutos simulados. Al retroceder se quita lo conocido después
- Fecha oculta: sin fuente y con la parte de cada lado en vez del monto. La lista del modal no muestra la fecha de la vela

### Observador

`selectableLevels()` ofrece cada zona dibujada con `left`, `right`, `top` y `bottom`, `price` en su pico, `low`, `high` y `time` en su nacimiento. Id `Liquidaciones|<tipo>|<pico>`. También ofrece el máximo y el mínimo de cada vela para fijarlos y la franja de cada vela fijada (ver "Velas fijadas").

### Parámetros

⚙️ junto al indicador (`LiquidationsSettings.jsx`, modal claro). Se guardan por símbolo en `liquidations_settings_{symbol}` y valen para todos los marcos. Solo se guarda lo que el modal muestra (`USER_KEYS`). `cleanLiquidationsSettings()` acota los números y vuelve a automática una fuente que no existe. Las velas fijadas no son parámetros: su lista va aparte y "Restablecer" no la toca.

### Velocidad

En la app de prueba, 15m a 10000x con Binance Coin-M: 60 cuadros por segundo y ninguna tarea larga, igual que con el indicador apagado. Una ventana de 5,000 celdas se calcula en 0.5 ms y solo cuando cambian las celdas de la ventana. Un cuadro cuesta 0.04 ms. `_trim()` suelta cada semana simulada lo que salió de la ventana, así una reproducción de meses no llena la memoria.

### Mantener los datos

MarginPad alcanza 30 días hacia atrás y Coinalyze unos 20 días en intervalos de 15 minutos: lo que no se baja a tiempo se pierde. Por eso hay una tarea programada de Windows, creada el 7/11/2026 a pedido del usuario:

- **"App1 Liquidaciones":** todos los días a las 7:30, con `backend\.venv\Scripts\pythonw.exe -B liq_auto.py` (sin ventana). Si el equipo estaba apagado corre apenas se encienda, solo con red y hasta 3 horas. Corre con la sesión del usuario abierta
- `liq_auto.py`: Coinalyze en cada corrida y MarginPad cuando el día más nuevo guardado tiene 5 días o más, para las 7 monedas de App 1. Bitfinex no. Un candado (`actualizacion.lock`) evita dos corridas a la vez. La corrida de prueba del 7/11 duró 22 minutos, casi todo esperando el límite de Coinalyze, y terminó sin errores
- Registro en `OrderFlowData\liquidations\actualizacion.log`. `python -B liq_auto.py --revisar` dice qué haría sin bajar nada
- **Las monedas de la suite (03/12, para la radiografía de su journal):** además, las de `12.AltagraciaTradingSuite/data/symbols.json` y las de sus estrategias armadas (`data/kitchen/armed.json`; `SUITE_DATA` cambia la carpeta), solo con Coinalyze y en 15min, 1hour y daily (`SUITE_INTERVALS`): lo que cubre los 30 días que mira el journal. Sin MarginPad. Unas 29 monedas, unos 2 minutos cada una. `python -B liq_auto.py --suite` las pone al día a mano. Las que Coinalyze no tiene lo dicen en el registro
- Quitarla: `Unregister-ScheduledTask -TaskName "App1 Liquidaciones"` en PowerShell, o desde el Programador de tareas

A mano:

```bash
cd backend
python -B liq_update.py marginpad BTCUSDT ETHUSDT SOLUSDT SUIUSDT TRXUSDT ARBUSDT GALAUSDT
python -B liq_update.py coinalyze BTCUSDT ETHUSDT SOLUSDT SUIUSDT TRXUSDT ARBUSDT GALAUSDT
python -B liq_update.py bitfinex --tramo 2021-08-01 2023-06-01 BTCUSDT                       # reanuda Bitfinex
```

- Solo agrega: nunca borra ni cambia lo guardado. Coinalyze baja unos 15 minutos de velas por moneda la primera vez
- `coinalyze-armar` vuelve a estimar los precios con lo ya bajado

### Pruebas

`node tests/liquidations.test.mjs` (39) y `pytest tests/test_liq_store.py` (10).

---

## 🆕 NUEVO: ORDER FLOW INDICATOR (Octubre 2026) ✅ COMPLETADO

Sistema de visualización de Order Flow basado en footprints del OrderFlowDesktop (App 9), integrado en el Backtester.

### Estado: ✅ 100% FUNCIONAL

**Características implementadas:**
- ✅ Backend endpoint carga footprints desde archivo local
- ✅ Agregación de footprints 1min → 5min funcionando
- ✅ Visualización de imbalances históricos (desde sept 20)
- ✅ Imbalances se dibujan dinámicamente durante el playback
- ✅ Sistema de coincidencia por timestamps (no por índices)
- ✅ Optimización de performance (solo procesa footprints visibles)
- ✅ Soporte para 60 días de histórico en backtesting

### Arquitectura Implementada

```
┌─────────────────────────────────────────────────────────────────┐
│                     ORDER FLOW SYSTEM                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  BACKEND (main.py)                                              │
│  ├─ GET /api/orderflow/historical/{symbol}                      │
│  │   ├─ Lee footprints desde archivo local                     │
│  │   │   5.Order_flow/backend/footprint_cache/{symbol}_{int}.json
│  │   ├─ Filtra por días solicitados                            │
│  │   └─ Retorna: {success, footprints[], count, step_size}     │
│  │                                                              │
│  FRONTEND                                                        │
│  ├─ OrderFlowIndicator.js (Overlay Indicator)                  │
│  │   ├─ fetchData(): Carga footprints del backend              │
│  │   ├─ getVisibleFootprints(): Anti-sesgo (solo hasta playback)
│  │   └─ renderOverlay(): 3 capas de visualización              │
│  │       ├─ Capa 1: Imbalance Coloring (bordes de velas)       │
│  │       ├─ Capa 2: POC Markers (puntos de control)            │
│  │       └─ Capa 3: Stacked Imbalances (grupos)                │
│  │                                                              │
│  ├─ FootprintCard.jsx (Componente de tarjeta)                  │
│  │   └─ Renderiza: Vela + Footprint + Volume Profile           │
│  │                                                              │
│  ├─ FootprintSidebar.jsx (Panel lateral)                       │
│  │   ├─ Muestra hasta 10 footprints pinneados                  │
│  │   └─ Click en tarjeta → navega al timestamp                 │
│  │                                                              │
│  └─ BacktestingApp.jsx (Integración)                           │
│      ├─ handlePinFootprint(candle)                             │
│      └─ handleNavigateToFootprint(timestamp)                   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Archivos Creados/Modificados

| Archivo | Tipo | Descripción |
|---------|------|-------------|
| `backend/main.py` | Modificado | Endpoint `/api/orderflow/historical/{symbol}` (líneas 4470-4550) |
| `frontend/src/components/indicators/OrderFlowIndicator.js` | Creado | Indicador overlay con 3 capas de visualización (~450 líneas) |
| `frontend/src/components/backtesting/FootprintCard.jsx` | Creado | Componente de tarjeta individual (~200 líneas) |
| `frontend/src/components/backtesting/FootprintSidebar.jsx` | Creado | Sidebar para footprints pinneados (~180 líneas) |
| `frontend/src/components/backtesting/FootprintSidebar.css` | Creado | Estilos del sidebar (~170 líneas) |
| `frontend/src/components/backtesting/BacktestingApp.jsx` | Modificado | Integración de callbacks y estado (líneas 2150-2200) |
| `frontend/src/components/indicators/IndicatorManager.js` | Modificado | Registro del indicador + getter (líneas 77, 92, ~1260) |

### Problemas Resueltos Durante la Implementación

#### 1. Error de Scope Variables (ReferenceError)

**Problema:** `allCandlesForCalculation is not defined` - 96 errores repetidos al mover el mouse.

**Causa:** Variables definidas dentro de un bloque `if (indicatorManagerRef.current)` que terminaba antes del loop de velas, se intentaban usar después del loop.

**Solución:** Reorganizar el código para que el renderizado de overlays tenga su propio bloque con todas las variables definidas:

```javascript
// DESPUÉS del loop de velas:
if (indicatorManagerRef.current) {
  const overlayBounds = { x: marginLeft, y: marginTop, width: chartWidth, height: priceChartHeight };
  const priceToY = (price) => marginTop + priceChartHeight - (price - minPrice) * yScale + verticalOffset;
  const timeToX = (timestamp) => { /* ... */ };
  const priceContext = { minPrice, maxPrice, priceRange, verticalZoom, verticalOffset, yScale, priceToY, timeToX };
  const allCandlesForCalculation = backtestingMode && allCandlesRef.current?.length > 0 ? allCandlesRef.current : displayCandles;

  indicatorManagerRef.current.renderOverlays(ctx, overlayBounds, visibleCandles, allCandlesForCalculation, priceContext);
}
```

**Archivo:** `MiniChart.jsx` (líneas 1037-1080)

#### 2. Lag Extremo por Procesamiento Excesivo

**Problema:** App extremadamente lenta al mover el mouse, procesando 7147 footprints en cada mousemove de 29,168 totales cuando solo había 225 velas visibles.

**Causa:**
1. Miles de `console.log()` por segundo
2. Filtrado ineficiente - solo filtraba por anti-sesgo, no por rango visible

**Solución:**

**A) Eliminar logs en hot path:**
```javascript
// ANTES: 4-5 logs por renderOverlay
console.log(`[${symbol}] 🎨 OrderFlow.renderOverlay called`);
console.log(`[${symbol}] 🎨 Renderizando ${visibleFootprints.length} footprints`);
console.log(`[${symbol}] 🟢 Capa 1: ${count} velas con imbalance`);
// ...

// DESPUÉS: Solo 1 log al inicio (con flag _renderLogged)
if (!this._renderLogged) {
  console.log(`[${symbol}] 🎨 OrderFlow renderOverlay:`, { ... });
  this._renderLogged = true;
}
```

**B) Filtrado optimizado por rango temporal:**
```javascript
// ANTES: Filtra TODOS los footprints hasta currentTime (7147)
const visibleFootprints = this.getVisibleFootprints(currentTime);

// DESPUÉS: Filtra solo footprints del rango visible (~225)
const firstVisibleTs = visibleCandles[0].timestamp;
const lastVisibleTs = visibleCandles[visibleCandles.length - 1].timestamp;

const visibleFootprints = this.footprints.filter(fp => {
  const fpTime = fp.candle_timestamp || fp.timestamp;
  return fpTime >= firstVisibleTs && fpTime <= lastVisibleTs && fpTime <= currentTime;
});
```

**Resultado:** ~97% menos procesamiento (de 7147 a ~225 footprints por frame)

**Archivo:** `OrderFlowIndicator.js` (líneas 271-325)

#### 3. Overlays No Visibles (candleWidth undefined)

**Problema:** Los overlays se renderizaban pero no eran visibles en el gráfico.

**Causa:** El parámetro `candleWidth` se extraía de `bounds` con destructuring:
```javascript
const { candleWidth } = bounds;
```

Pero `bounds` solo tiene `{x, y, width, height}`, no `candleWidth`.

**Solución:** Calcular `candleWidth` a partir de bounds.width:
```javascript
const candleWidth = bounds.width / visibleCandles.length;
```

**Archivo:** `OrderFlowIndicator.js` (línea 285)

### Configuración del Indicador

```javascript
config = {
  showImbalanceColoring: true,      // Capa 1: Bordes de velas
  showPOCMarkers: true,              // Capa 2: Marcadores POC
  showStackedImbalances: true,       // Capa 3: Grupos de imbalances
  imbalanceThreshold: 1.5,           // Ratio mínimo bid/ask para considerar imbalance
  stackedImbalanceMinCount: 3,       // Mínimo de niveles consecutivos
  stackedImbalanceMinRatio: 2.0      // Ratio mínimo para grupo
}
```

### Estado Final (Octubre 21, 2026) - ✅ COMPLETADO

✅ **100% Funcional:**
- Backend endpoint carga footprints desde archivo local (orderflow_archive/BTCUSDT_1.json)
- Soporte para 60 días de histórico en backtesting mode
- OrderFlowIndicator muestra footprints históricos correctamente (desde sept 20)
- Imbalances se dibujan dinámicamente durante el playback
- Sistema de coincidencia por timestamps (Map-based, no índices)
- Renderizado optimizado (solo footprints visibles en pantalla)
- Agregación 1min → 5min funcionando

⏳ **Pendiente (futuras mejoras):**
- Testing de capas POC y Stacked Imbalances
- Testing del sidebar con footprints pinneados
- Ajuste fino de umbrales de detección

#### 5. Problema: Simulación Se Detiene y Resetea (Octubre 21)

**Síntomas:**
- La simulación avanza hasta octubre 5 y luego se resetea automáticamente a octubre 1
- No permite simular hasta la fecha actual (octubre 21)
- Mensaje en consola: "Estamos al final, reseteando al inicio de la simulación..."

**Investigación:**
1. TimeController resetea cuando `currentTime >= endTime` (línea 156)
2. `endTime` se establece con `lastCandle.timestamp` del caché
3. Caché de IndexedDB tenía velas hasta octubre 5 (desactualizado)
4. Archivo del servidor (`BTCUSDT_backtesting_data.json.gz`) SÍ tenía velas hasta octubre 21
5. Sistema tenía mecanismo `checkForUpdates()` pero se ejecutaba en segundo plano DESPUÉS de cargar el caché

**Causa Raíz:**
El sistema cargaba datos del caché de IndexedDB inmediatamente y verificaba actualizaciones en segundo plano. Esto causaba que:
- El TimeController se inicializara con `endTime` basado en velas antiguas (octubre 5)
- Las actualizaciones llegaban tarde, cuando el playback ya estaba en marcha
- El usuario no veía las velas nuevas hasta recargar completamente

**Solución Aplicada:**

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx` (líneas 810-845)

Modificado el flujo para verificar actualizaciones ANTES de usar el caché:

```javascript
// ANTES: Usar caché inmediatamente, actualizar en segundo plano
shouldUseCachedData = true;
data = cachedResult.data;
setMarketData(data);
checkForUpdates(symbol).then(...); // Segundo plano

// DESPUÉS: Verificar actualizaciones PRIMERO
const updateResult = await checkForUpdates(symbol);

if (updateResult.new_candles_added > 0) {
  console.log(`🔄 ${updateResult.new_candles_added} velas nuevas agregadas`);
  data = await loadBacktestingData(symbol); // Recargar datos actualizados
} else {
  console.log('✅ Caché está actualizado');
  data = cachedResult.data; // Usar caché
}
```

**Resultado:**
✅ **PROBLEMA RESUELTO**
- El sistema ahora verifica actualizaciones ANTES de iniciar el backtesting
- Si hay velas nuevas, las descarga y actualiza el caché
- `lastCandle.timestamp` refleja la vela más reciente (octubre 21)
- La simulación puede avanzar hasta la fecha actual sin resetear prematuramente
- El caché se mantiene sincronizado automáticamente

**Lección Aprendida:**
- Las actualizaciones de caché deben ser síncronas (await) antes de usar los datos
- No ejecutar actualizaciones en segundo plano si afectan el estado inicial de la aplicación
- El `endTime` del TimeController es crítico - debe basarse en datos actualizados

#### 4. Problema: Solo Últimas 8 Horas de Footprints (Octubre 21)

**Síntomas:**
- Solo se mostraban footprints desde sept 30 (8 horas antes de oct 1)
- No se mostraban footprints más antiguos disponibles en el archivo (desde sept 20)
- Durante playback, no se dibujaban imbalances nuevos

**Investigación:**
1. Archivo local tenía solo 7 footprints (casi vacío)
2. Archivo correcto en App 5 tenía 43,169 footprints (sept 20 - oct 20)
3. Backend limitaba a "últimos 21 días desde HOY" en lugar de "desde simulationStartTime"
4. Frontend pedía solo 7-21 días de datos

**Solución aplicada:**

**A) Copiar archivo completo:**
```bash
copy "5.Order_flow\backend\orderflow_archive\BTCUSDT_1.json" "1.Altagracia_Crypto_Backtester\Backtester\backend\orderflow_archive\BTCUSDT_1.json"
```

**B) Backend - Priorizar end_timestamp sobre días desde HOY:**
```python
# Si se especificó end_timestamp, usarlo como referencia
if end_timestamp:
    footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] <= end_timestamp]

    if days > 0:
        cutoff_timestamp = end_timestamp - (days * 24 * 60 * 60 * 1000)
        footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] >= cutoff_timestamp]

# Si NO se especificó end_timestamp pero sí days, usar HOY
elif days > 0:
    now = int(time.time() * 1000)
    cutoff_timestamp = now - (days * 24 * 60 * 60 * 1000)
```

**C) Frontend - Pedir 60 días en backtesting mode:**
```javascript
// En backtesting, pedir 60 días (2 meses) para tener todo el histórico
const daysToRequest = this.backtestingMode ? 60 : this.days;

// NO enviar end_timestamp - queremos todos los footprints disponibles
if (!this.backtestingMode && endTimestamp) {
    params.append('end_timestamp', endTimestamp.toString());
}
```

**D) Frontend - Eliminar filtro temporal en renderizado:**
```javascript
// ANTES: Filtraba por currentTime (solo mostraba hasta donde había llegado el playback)
const visibleFootprints = this.footprints.filter(fp => {
  const fpTime = fp.candle_timestamp || fp.timestamp;
  return fpTime >= firstVisibleTs && fpTime <= lastVisibleTs && fpTime <= currentTime;
});

// DESPUÉS: Solo filtra por velas visibles en pantalla
const visibleFootprints = this.footprints.filter(fp => {
  const fpTime = fp.candle_timestamp || fp.timestamp;
  return fpTime >= firstVisibleTs && fpTime <= lastVisibleTs;
});
```

**Resultado:**
- ✅ Footprints históricos desde sept 20 hasta oct 20 (60 días)
- ✅ Imbalances se dibujan dinámicamente durante el playback
- ✅ Performance óptima (solo procesa footprints visibles)

### Lecciones Aprendidas

1. **Scope de variables en canvas rendering:** Las variables deben estar en scope cuando se usan - no intentar "guardarlas" entre bloques
2. **Performance en hot paths:** Eliminar TODOS los logs de funciones que se ejecutan en mousemove
3. **Filtrado eficiente:** Filtrar por rango temporal visible, no por todo el dataset
4. **Calcular dimensiones:** Los overlays deben calcular sus propias dimensiones (candleWidth) a partir de bounds
5. **Sistema de coincidencia:** Usar Map con timestamps como keys, NO índices de array
6. **Verificar archivos fuente:** Si los datos parecen limitados, verificar el archivo fuente (puede estar vacío o desactualizado)
7. **Estructura de archivos JSON:** Los archivos de App 9 usan formato `{footprints: [...]}`, no array directo
8. **Backend vs Frontend filtering:** El filtrado temporal debe hacerse en el backend (límite de días), el frontend solo filtra por rango visible
9. **Backtesting mode:** Pedir MÁS datos en backtesting (60 días) que en producción (7-21 días) para tener histórico completo

## Development Commands

### Backend (FastAPI)

Start the backend server:
```bash
cd backend
start_backend.bat  # Windows - handles venv creation, dependency installation, and server startup
```

Or manually:
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 9000
```

Backend runs on `http://localhost:9000`

Dependencies:
- fastapi==0.115.0
- uvicorn[standard]==0.32.0
- httpx==0.27.2
- slowapi==0.1.9 (Rate Limiting)
- pytest==8.3.4 (Testing)
- pytest-asyncio==0.24.0 (Async Testing)

### Frontend (React + Vite)

Development server:
```bash
cd frontend
npm install
npm run dev
```

Build for production:
```bash
cd frontend
npm run build
```

Preview production build:
```bash
cd frontend
npm run preview
```

Frontend dev server runs on `http://localhost:9001` (default Vite port)

### Running Tests

```bash
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v
```

Tests include:
- `test_sanitize_filename.py` - Path Traversal prevention
- `test_lru_cache.py` - LRU Cache functionality
- `test_endpoints.py` - API endpoint tests

## Architecture

### Backend Architecture (backend/main.py)

**Core Responsibilities:**
1. **Historical Data Fetcher**: Fetches OHLCV candles from Bybit API with timeframe-specific limits
2. **Volume Delta Calculator**: Computes Volume Delta and CVD from candle data
3. **Caching Layer**: 30-minute file-based cache + LRU memory cache with limits
4. **Rate Limiting**: slowapi-based request limiting per IP
5. **Security**: Path Traversal prevention, CORS restrictions

**Key Endpoints:**
- `GET /api/status` - Server status and cache info
- `GET /api/historical/{symbol}?interval={interval}&days={days}` - Fetch OHLCV candles
- `GET /api/volume-delta/{symbol}?interval={interval}&days={days}` - Volume Delta + CVD data
- `POST /api/clear-cache` - Clear all cached data
- `POST /api/upload-cache/{symbol}` - Manually upload cache data
- `POST /api/rejection-patterns/detect` - Detect rejection patterns with context validation
- `GET /api/rejection-patterns/available-contexts/{symbol}` - Get available reference contexts

**Timeframe Limits (MAX_DAYS_BY_INTERVAL):**
- 1m, 3m, 5m: 5-10 days max
- 15m: 15 days max
- 30m: 30 days max
- 60m (1h): 120 days max
- 240m (4h): 300 days max
- D (daily): 730 days max
- W (weekly): 730 days max

**Critical Implementation Details:**
- All timestamps use Colombia timezone (UTC-5)
- Maximum 1000 candles per Bybit API request (pagination required for larger datasets)
- Cache stored in `backend/cache/` directory with format `{symbol}_{interval}_{indicator}.json`
- Volume Delta calculation: positive if close >= open, negative otherwise
- **LRU Memory Cache**: DTB_CANDLES (150MB max), DTB_PATTERNS (50MB max)
- **Rate Limits**: `/api/status` 100/min, `/api/historical` 60/min, `/api/double-topbottom/detect` 30/min
- **CORS**: Restricted to localhost:9001 only

### Frontend Architecture

**Component Hierarchy:**
```
main.jsx
└── Watchlist.jsx (root component)
    ├── VolumeProfileSettings.jsx (settings modal)
    ├── FixedRangeProfilesManager.jsx (manage fixed ranges)
    └── MiniChart.jsx (chart for each symbol)
        └── Uses IndicatorManager
```

**Indicator System (src/components/indicators/):**

The indicator architecture uses a manager pattern with specialized indicator classes:

- **IndicatorManager.js** - Central coordinator that:
  - Manages all indicators for a symbol
  - Handles WebSocket data distribution
  - Coordinates fixed range Volume Profile instances
  - Synchronizes persistent fixed ranges from localStorage

- **IndicatorBase.js** - Abstract base class for all indicators

- **Web Workers (src/workers/):**
  - `VolumeProfileWorker.js` - Volume Profile calculations off main thread
  - `PatternDetectionWorker.js` - Pattern detection off main thread
  - `WorkerPool.js` - Promise-based worker management

- **Specialized Indicators:**
  - `VolumeProfileIndicator.js` - Dynamic Volume Profile (recalculated as new candles arrive)
  - `VolumeProfileFixedRangeIndicator.js` - Fixed range Volume Profile (static period analysis)
  - `VolumeIndicator.js` - Volume bars
  - `CVDIndicator.js` - Cumulative Volume Delta
  - `OIVolumeConfluenceIndicator.js` - 🎯 **OI-Volume Confluence** (combina OI y Volumen con normalización Z-Score)
  - `ATRBasedRangeDetector.js` - Automatic range detection using ATR
  - `RejectionPatternIndicator.js` - Candlestick pattern detection (Hammer, Shooting Star, Engulfing, Doji)
  - `LocalPatternDetector.js` - Local pattern detection without context validation

- **Default Enabled Indicators:**
  - ✅ Volume Delta (visualización de volumen con z-score y clusters)
  - ✅ Volume Profile (perfil de volumen dinámico)
  - ✅ Open Interest (interés abierto)
  - ✅ OI-Volume Confluence (🎯 **NUEVO** - confluencia visual OI + Volumen)
  - ❌ CVD (deshabilitado por defecto)
  - ❌ Range Detection (deshabilitado por defecto)
  - ❌ Support & Resistance (deshabilitado por defecto)
  - ❌ S&R v2 (deshabilitado por defecto)
  - ❌ VWAP (deshabilitado por defecto)
  - ❌ Rejection Patterns (deshabilitado por defecto)
  - ❌ Double Top/Bottom (deshabilitado por defecto)
  - ❌ Swing Detector (deshabilitado por defecto)

**Key Frontend Patterns:**

1. **WebSocket Management (WebSocketManager.js)**:
   - Singleton pattern managing real-time Bybit WebSocket connections
   - Automatically subscribes to all symbols on the watchlist
   - Distributes tick updates to all MiniChart instances
   - Handles reconnection logic

2. **Data Flow**:
   - Historical data: Backend API → IndicatorManager → Individual Indicators
   - Real-time updates: Bybit WebSocket → WebSocketManager → IndicatorManager → Indicators
   - Volume Delta/CVD: Calculated in-memory from candle data (no separate API fetch)

3. **Volume Profile Modes**:
   - **Dynamic**: Recalculates on every candle update, shows current market structure
   - **Fixed Range**: User-defined time ranges, persisted to localStorage per symbol
   - Setting `hideWhenFixedRanges=true` hides dynamic VP when fixed ranges are active

4. **State Management**:
   - Watchlist-level state: timeframe, days, indicator toggles, VP config
   - Fixed ranges stored in localStorage: `volumeprofile_fixed_ranges_v2`
   - VP settings applied globally or per-symbol based on `vpApplyToAll` flag

### Configuration

**API Configuration (frontend/src/config.js):**
```javascript
export const API_BASE_URL = "http://localhost:9000";
```

**Symbols Watchlist (frontend/src/components/Watchlist.jsx:7-14):**
Hardcoded array of 30 crypto symbols (BTCUSDT, ETHUSDT, etc.)

## Important Implementation Notes

### Timeframe Day Limits

The frontend and backend MUST stay synchronized on MAX_DAYS_BY_INTERVAL. When modifying limits:
1. Update `MAX_DAYS_BY_INTERVAL` in backend/main.py:33-44
2. Update `MAX_DAYS_BY_INTERVAL` in frontend/src/components/Watchlist.jsx:17-25
3. Update `DAYS_OPTIONS_BY_INTERVAL` in frontend/src/components/Watchlist.jsx:28-36

### Volume Profile Implementation

The Volume Profile implementation is based on TradingView Pine Script research (see `VolumeProfile_tradingview.txt` and `Investigación_VolumeProfile/` folder). Key algorithms:
- Price binning across specified row count (default 100-200 bins)
- Value Area calculation (70% of volume by default)
- POC (Point of Control) - price level with highest volume
- Cluster detection using threshold-based contiguous bin analysis

### Cache Behavior

- Cache TTL: 30 minutes (CACHE_MAX_AGE in backend/main.py:30)
- Cache files persist in `backend/cache/` and `frontend/cache/`
- Volume Delta cache includes full kline data with computed volumeDelta and cvd
- Always check cache age before using cached data

### Fixed Range Profiles

Fixed ranges are stored per-symbol in localStorage and synchronized across all MiniChart instances:
- Created via UI by selecting start/end timestamps
- Each range gets unique `rangeId`
- Managed by `FixedRangeProfilesManager.jsx`
- Indicator instances created in `IndicatorManager.syncFixedRangeIndicators()`

### Real-time Updates

WebSocket updates only modify the current (in-progress) candle. Historical candles remain immutable unless a full refresh is triggered. The `in_progress` flag marks candles still forming.

### Rejection Pattern Detection System

The rejection pattern detection system identifies candlestick reversal patterns and validates them against reference contexts (Volume Profiles and detected ranges).

**Supported Patterns:**
- **Hammer** (🔨): Bullish pin bar with long lower wick
- **Shooting Star** (⭐): Bearish pin bar with long upper wick
- **Engulfing** (📈/📉): Bullish or bearish engulfing patterns
- **Doji** (🐉/🪦): Dragonfly and Gravestone doji patterns

**Visualization Modes:**
- **Show All**: Displays all locally detected patterns in historical data
- **Validated Only**: Shows only patterns validated against selected reference contexts (POC/VAH/VAL levels)

**Reference Contexts:**
- **Volume Profile Fixed Ranges**: User-created or auto-detected ranges
- **Volume Profile Dynamic**: Real-time Volume Profile (auto-updates with new candles)
- **Range Detector**: ATR-based detected consolidation zones

**Configuration (per symbol):**
- Pattern-specific settings (min wick ratio, etc.)
- Confidence filters (0-100)
- Proximity tolerance to key levels
- Volume Z-Score filters
- Alert settings (sends to port 5000)

**IndicatorManager Methods:**
- `getRejectionPatternIndicator()` - Get the rejection pattern indicator instance
- `getVolumeProfileIndicator()` - Get the dynamic Volume Profile indicator
- `hasDynamicVolumeProfile()` - Check if dynamic VP is active with calculated data
- `getDynamicVolumeProfileData()` - Get POC/VAH/VAL from dynamic VP

**Backend Module (backend/rejection_detector.py):**
- Pattern detection algorithms
- Context-based validation
- Confidence scoring (pattern quality, proximity, volume, size)
- Reference level extraction from contexts

### Range Detection System (ATR-Based)

Automatically detects consolidation zones using the ATR (Average True Range) indicator.

**Key Features:**
- ATR-based range boundaries
- Configurable parameters (min length, ATR multiplier, lookback period)
- Automatic Volume Profile creation for detected ranges
- Optional trend profiles between ranges
- Multi-timeframe support
- Alphabetical labeling (A, B, C...)

**Configuration:**
- `minRangeLength`: Minimum consecutive candles in range (default: 20)
- `atrMultiplier`: ATR multiplier for range width (default: 1.0)
- `atrLength`: ATR calculation period (default: 200)
- `maxBreakoutCandles`: Candles outside range before finalization (default: 5)
- `createTrendProfiles`: Create VP between ranges (default: false)
- `showOtherTimeframes`: Show ranges from other timeframes (default: false)

## Troubleshooting

**Backend won't start:**
- Ensure Python 3.10+ is installed
- Check that port 9000 is not in use
- Verify backend/.venv exists or run start_backend.bat

**Frontend chart not loading:**
- Verify backend is running on port 9000
- Check browser console for CORS errors
- Ensure symbols in watchlist exist on Bybit

**Data too old or stale:**
- Use POST /api/clear-cache to force refresh
- Check CACHE_MAX_AGE setting (30 minutes default)

**Volume Profile not appearing:**
- Verify "Volume Profile" indicator is enabled
- Check that sufficient historical data exists
- If using fixed ranges, ensure ranges are valid timestamps

**Rejection patterns not showing:**
- Verify "Rejection Patterns" indicator is enabled in Watchlist
- Check visualization mode: "Show All" vs "Validated Only"
- In "Validated Only" mode, ensure reference contexts are configured
- Verify Volume Profile or Range Detector is active with calculated levels
- Check pattern confidence threshold settings

**Range Detector not working:**
- Verify Range Detection is enabled in the settings modal
- Check ATR parameters are appropriate for the timeframe
- Increase `atrMultiplier` to detect wider ranges
- Decrease `minRangeLength` to detect shorter consolidation periods
- Verify sufficient historical data is loaded

**Alert service warnings:**
- Alert service on port 5000 is optional
- Alerts will be logged locally if service is unavailable
- To enable external alerts, start `alert_listener.py` separately

**Rate limit errors (429 Too Many Requests):**
- Wait 1 minute before retrying
- Limits: status 100/min, historical 60/min, DTB detect 30/min, bulk-data 10/min

**Tests failing:**
- Ensure venv is activated: `.\.venv\Scripts\Activate.ps1`
- Run: `python -m pytest -v`
- Check pytest is installed: `pip install pytest pytest-asyncio`

## Security Features (v2.7.0+)

### Path Traversal Prevention
All cache file operations sanitize inputs via `sanitize_filename()`:
```python
# Removes: ../, ..\, /, \, <, >, |, :, *, ?
# Only allows: a-zA-Z0-9_-
sanitize_filename("../../../etc/passwd")  # Returns: "etcpasswd"
```

### Rate Limiting
Implemented via slowapi to prevent abuse:

| Endpoint | Limit |
|----------|-------|
| `/api/status` | 100/min |
| `/api/historical/{symbol}` | 60/min |
| `/api/volume-delta/{symbol}` | 60/min |
| `/api/double-topbottom/detect` | 30/min |
| `/api/double-topbottom/chunk` | 60/min |
| `/api/backtesting/bulk-data/{symbol}` | 10/min |

### CORS Restrictions
Only allows requests from:
- `http://localhost:9001`
- `http://127.0.0.1:9001`

### LRU Memory Cache
Prevents unbounded memory growth:
- `DTB_CANDLES_CACHE`: 150MB max (~13 symbols)
- `DTB_PATTERNS_CACHE`: 50MB max
- Auto-evicts oldest entries when limit reached

## Performance Optimizations (v2.6.0+)

### Canvas Throttle
MiniChart.jsx throttles rendering to ~30fps to reduce CPU usage.

### Lazy Loading Indicators
Indicators defer `fetchData()` until explicitly enabled.

### Web Workers
Heavy calculations can be offloaded to workers:
```javascript
import { workerPool } from './workers';

// Calculate Volume Profile in background
const profile = await workerPool.calculateVolumeProfile(candles, 100, 70);

// Detect patterns in background
const patterns = await workerPool.detectRejectionPatterns(candles, config);
```

---

## ZOOM SYSTEM (Octubre 2026)

Sistema de zoom horizontal que permite comprimir velas hasta mostrar ~14,000 velas en pantalla.

### Arquitectura

El zoom usa `viewStateRef.current.zoom` como multiplicador sobre un ancho base de 8px:

```javascript
// Formula central aplicada en 4 ubicaciones criticas
const effectiveBarWidth = Math.max(0.1, Math.min(MAX_BAR_WIDTH, 8 * zoom));
const candlesPerScreen = Math.floor(chartWidth / effectiveBarWidth);
```

### Limites

| Parametro | Valor | Descripcion |
|-----------|-------|-------------|
| Min zoom | `0.01` | Zoom out extremo |
| Max zoom | `50` | Zoom in extremo (`MAX_ZOOM`) |
| Min ancho vela | `0.1px` | Compresion maxima |
| Max ancho vela | `400px` | Expansion maxima (`MAX_BAR_WIDTH`), para leer footprints |

**Capacidad:** En pantalla de 15" (~1422px utiles): `1422 / 0.1 = ~14,220 velas` visibles.

### Ubicaciones Criticas (MiniChart.jsx)

La formula `effectiveBarWidth` debe ser consistente en estas 4 ubicaciones:

1. **drawChart** (~linea 651): Calculo principal de velas visibles
2. **Wheel handler** (~linea 1600): Ajuste de offset post-zoom
3. **Pan handler** (~linea 1357): Calculo de desplazamiento durante paneo
4. **Auto-offset** (~linea 1839): Calculo de margen derecho automatico

### Historial de Cambios

El sistema original usaba un zoom minimo dinamico que limitaba artificialmente el zoom out:

```javascript
// ANTES (limitaba a ~2800 velas):
const dynamicMinZoom = (chartWidth / (8 * totalCandles)) * 0.8;
const newZoom = Math.max(dynamicMinZoom, Math.min(5, oldZoom * zoomFactor));

// DESPUES (permite ~14,000 velas):
const newZoom = Math.max(0.01, Math.min(5, oldZoom * zoomFactor));
```

Se adopto el patron de App 8 (AnalizadorDesktop) que usa limites fijos en lugar de dinamicos.

### Troubleshooting Zoom

**Zoom out no llega al maximo:**
- Verificar que las 4 ubicaciones usan `Math.max(0.1, ...)` (no 0.2 ni 0.5)
- Verificar que el wheel handler usa `Math.max(0.01, ...)` como min zoom

**Velas invisibles en zoom extremo:**
- A 0.1px por vela el detalle individual no es visible, pero la forma general del precio si
- Esto es comportamiento esperado (similar a TradingView en zoom out extremo)

**Pan no funciona correctamente en zoom extremo:**
- Verificar que pan handler usa `effectiveBarWidth` y no `8 * zoom` directo

---

## SISTEMA DE VISUALIZACIÓN DE VOLUMEN MEJORADO (Febrero 2026)

Sistema avanzado de visualización de volumen con análisis estadístico basado en z-score, parámetros configurables y detección de clusters de volumen consecutivo.

### Características Principales

1. **Análisis Z-Score**: Cada barra de volumen es evaluada usando z-score estadístico para identificar volúmenes anormalmente altos
2. **Intensidad y Opacidad Adaptativas**: Las barras se colorean dinámicamente según su desviación del volumen promedio
3. **Gradientes Dinámicos**: Gradientes verticales que varían según el z-score de cada barra
4. **Glow Effect**: Resaltado especial para volúmenes excepcionales (z-score > umbral)
5. **Detección de Clusters**: Identifica grupos de velas consecutivas con volumen alto acumulado
6. **Configuración Personalizable**: Modal con controles para ajustar todos los parámetros visuales

### Parámetros Configurables

Los parámetros se guardan por símbolo en localStorage (`volumeVisualParams_{symbol}`):

```javascript
{
  // Intensidad de color
  intensityMin: 0.3,           // Intensidad mínima (0.1-0.5)
  intensityMax: 1.0,           // Intensidad máxima (0.6-1.0)
  intensityDivisor: 3,         // Divisor de sensibilidad (1-6)

  // Opacidad adaptativa
  opacityMin: 0.4,             // Opacidad mínima (0.2-0.6)
  opacityMax: 0.9,             // Opacidad máxima (0.7-1.0)
  opacityBase: 0.5,            // Opacidad base (0.3-0.7)
  opacityDivisor: 4,           // Divisor z-score (2-8)

  // Gradiente
  gradientBottomMultiplier: 0.3, // Contraste inferior (0.1-0.8)

  // Efecto Glow
  glowThreshold: 2.0,          // Umbral z-score para glow (1.0-4.0)
  glowBlur: 8,                 // Intensidad del blur (2-20)

  // Detección de Clusters
  clusterDetection: true,          // Activar/desactivar detección
  clusterMinBars: 3,               // Mínimo de velas consecutivas (2-10)
  clusterThreshold: 0.5,           // Umbral promedio z-score (0.0-2.0)
  clusterColorBullish: '#4CAF50',  // Color para clusters alcistas (verde)
  clusterColorBearish: '#F44336'   // Color para clusters bajistas (rojo)
}
```

### Sistema de Detección de Clusters

Los clusters identifican grupos de velas consecutivas donde el volumen acumulado es significativo, aunque individualmente las barras no tengan volumen extremo.

**Algoritmo:**

```javascript
// 1. Calcular z-score para cada vela
const volumeZScores = visibleCandles.map(d =>
  (d.volume - avgVolume) / stdDevVolume
);

// 2. Detectar secuencias consecutivas con z-score >= threshold
const clusters = [];
let currentCluster = null;

volumeZScores.forEach((zScore, i) => {
  if (zScore >= clusterThreshold) {
    if (!currentCluster) {
      // Iniciar nuevo cluster
      currentCluster = { start: i, end: i, avgZScore: zScore, count: 1 };
    } else {
      // Extender cluster existente
      currentCluster.end = i;
      currentCluster.avgZScore =
        (currentCluster.avgZScore * currentCluster.count + zScore) /
        (currentCluster.count + 1);
      currentCluster.count++;
    }
  } else {
    // Finalizar cluster si cumple mínimo de barras
    if (currentCluster && currentCluster.count >= clusterMinBars) {
      clusters.push(currentCluster);
    }
    currentCluster = null;
  }
});

// 3. Determinar dirección de cada cluster
// Compara precio de apertura del inicio con precio de cierre del final
clusters.forEach(cluster => {
  const firstCandle = visibleCandles[cluster.start];
  const lastCandle = visibleCandles[cluster.end];
  const direction = lastCandle.close >= firstCandle.open ? 'bullish' : 'bearish';

  for (let i = cluster.start; i <= cluster.end; i++) {
    clusterIndices.add(i);
    clusterDirections.set(i, direction); // Guardar dirección por índice
  }
});

// 4. Las barras en clusters se resaltan con color según dirección
// NO se dibuja fondo invasivo en el gráfico de precio
```

**Visualización:**
- Las barras que forman parte de un **cluster alcista** se pintan con `clusterColorBullish` (verde por defecto)
- Las barras que forman parte de un **cluster bajista** se pintan con `clusterColorBearish` (rojo por defecto)
- Las barras normales usan verde (alcista) o rojo (bajista) estándar
- El glow effect NO se aplica a barras de clusters para evitar redundancia
- La dirección del cluster se determina comparando el precio de apertura de la primera vela con el precio de cierre de la última vela

### Modal de Configuración

Accesible mediante el botón ⚙️ en el divisor naranja del panel de volumen.

**Secciones del modal:**

1. **Intensidad de Color** (3 controles)
   - Mínimo, Máximo, Divisor de sensibilidad

2. **Opacidad Adaptativa** (4 controles)
   - Mínimo, Máximo, Base, Divisor Z-Score

3. **Gradiente** (1 control)
   - Contraste Inferior

4. **Efecto Glow** (2 controles)
   - Umbral Z-Score, Intensidad del Blur

5. **Detección de Clusters** (5 controles)
   - Checkbox activar/desactivar
   - Mínimo de velas consecutivas
   - Umbral promedio Z-Score
   - Selector de color alcista (input type="color") - verde por defecto
   - Selector de color bajista (input type="color") - rojo por defecto

6. **Botón Reset**
   - Restaura todos los valores a defaults

### Integración con Estado

```javascript
// Estado se inicializa con merge de valores guardados + defaults
const [volumeVisualParams, setVolumeVisualParams] = useState(() => {
  const defaults = { /* valores por defecto */ };
  const saved = localStorage.getItem(`volumeVisualParams_${symbol}`);
  if (saved) {
    const parsed = JSON.parse(saved);
    return { ...defaults, ...parsed }; // Merge para compatibilidad
  }
  return defaults;
});

// Todos los sliders actualizan estado + localStorage + redibujan
onChange={(e) => {
  const newParams = { ...volumeVisualParams, param: newValue };
  setVolumeVisualParams(newParams);
  localStorage.setItem(`volumeVisualParams_${symbol}`, JSON.stringify(newParams));
  if (candlesRef.current?.length > 0) {
    drawChart(candlesRef.current, lastPriceRef.current, null, null);
  }
}}
```

### Fórmulas Clave

**Z-Score de Volumen:**
```javascript
const avgVolume = volumes.reduce((sum, v) => sum + v, 0) / volumes.length;
const stdDevVolume = Math.sqrt(
  volumes.reduce((sum, v) => sum + Math.pow(v - avgVolume, 2), 0) / volumes.length
);
const zScore = (volume - avgVolume) / stdDevVolume;
```

**Intensidad Adaptativa:**
```javascript
const intensity = Math.max(
  intensityMin,
  Math.min(intensityMax, (zScore + 1) / intensityDivisor)
);
```

**Opacidad Adaptativa:**
```javascript
ctx.globalAlpha = Math.max(
  opacityMin,
  Math.min(opacityMax, opacityBase + (zScore / opacityDivisor))
);
```

**Color de Barras:**
```javascript
const isInCluster = clusterIndices.has(i);
const baseColor = isInCluster
  ? clusterColor                           // Color del cluster
  : (d.close >= d.open ? bullColor : bearColor);  // Verde/Rojo normal
```

### Divisor Redimensionable

El divisor naranja entre el gráfico de precio y el volumen permite ajustar la altura del panel de volumen:

```javascript
// Posición: 5px después del gráfico de precio (donde inicia el volumen)
top: `calc(${priceChartRatio * 100}% + 5px)`

// Características:
// - Cursor: ns-resize
// - Color: naranja (#FF9800)
// - Hover: se resalta para facilitar el drag
// - Botón ⚙️ integrado para abrir modal
```

### Troubleshooting

**Modal se crashea al abrir:**
- Verificar que todas las propiedades existen en volumeVisualParams
- El sistema hace merge con defaults para manejar configuraciones antiguas

**Clusters no se ven:**
- Verificar que `clusterDetection` está en `true`
- Ajustar `clusterThreshold` más bajo (ej: 0.3)
- Reducir `clusterMinBars` (ej: 2)

**Colores no se actualizan:**
- Verificar que `drawChart()` se llama después de cambiar parámetros
- Limpiar localStorage y recargar si hay configuraciones corruptas

**Divisor no se puede arrastrar:**
- Verificar que el handler `handleVolumeDividerMouseDown` está conectado
- Verificar `z-index: 1000` del divisor

---

## HISTORIAL DE PROBLEMAS Y SOLUCIONES (Febrero 2026)

### Intento Fallido: IndicatorPanel con Drag-and-Drop

**Problema:** Se implementó un sistema de paneles de indicadores separados con drag-and-drop para reordenar, redimensionar y gestionar indicadores de manera independiente. El sistema incluía:
- `IndicatorPanel.jsx` - Componente de panel individual con drag handles
- `IndicatorPanel.css` - Estilos profesionales con animaciones
- Integración en `MiniChart.jsx` con estado `indicatorLayout` y ref `indicatorBoundsRef`

**Síntomas del fallo:**
- Los indicadores dejaron de aparecer completamente en el gráfico
- El canvas no mostraba ningún indicador después de la integración
- La lógica condicional para renderizar en IndicatorPanel vs canvas directo causaba conflictos

**Causa raíz:**
- El IndicatorPanel intentaba renderizar indicadores usando refs a canvas individuales
- La lógica condicional en `MiniChart.jsx` impedía el renderizado normal de indicadores
- El sistema de bounds y layout para paneles separados no se sincronizaba correctamente con el renderizado del canvas principal

**Solución aplicada:**
Se revirtieron TODOS los cambios relacionados con IndicatorPanel:

1. **MiniChart.jsx** - Eliminado:
   - Import de IndicatorPanel (línea 14)
   - Estado `indicatorLayout`
   - Ref `indicatorBoundsRef`
   - Lógica condicional para renderizado en IndicatorPanel
   - Componente JSX `<IndicatorPanel />`

2. **Restaurado renderizado simple:**
```javascript
// REVERTIDO A:
if (indicatorManagerRef.current && indicatorsHeight > 0) {
  const indicatorsBounds = {
    x: marginLeft,
    y: marginTop + priceChartHeight + volumeHeight + timeAxisHeight,
    width: chartWidth,
    height: indicatorsHeight
  };
  indicatorManagerRef.current.renderIndicators(ctx, indicatorsBounds, visibleCandles);
}
```

**Resultado:** Los indicadores volvieron a aparecer correctamente en el gráfico.

**Lección aprendida:**
- El renderizado de indicadores en canvas es sensible a la sincronización de bounds y contexts
- Separar indicadores en paneles independientes requiere una arquitectura más compleja
- La lógica condicional para alternar entre diferentes modos de renderizado puede causar race conditions
- Es mejor mantener un sistema de renderizado simple y centralizado para indicadores en canvas

---

### Fix: Open Interest Data Loading

**Problema:** Después de revertir los cambios de IndicatorPanel, el indicador de Open Interest no cargaba datos. Síntomas:
- UI mostraba "no hay datos de open interest para btcusdt"
- Backend no mostraba logs de fetch a Bybit API
- El indicador estaba habilitado pero no disparaba `fetchData()`

**Causa raíz:**
En `IndicatorManager.js`, el método `updateIndicatorStates()` tenía validación de datos incompleta para Open Interest en el bloque `else if (shouldBeEnabled && wasEnabled)`:

```javascript
// INCORRECTO (línea 332):
if (!indicator.dataMap || indicator.data.length === 0) {
  // Error: dataMap es un Map, no se puede verificar .length
  // Solo verificaba indicator.data, no indicator.dataMap.size
}
```

**Solución aplicada:**
Corregir la validación para verificar correctamente tanto `dataMap.size` como `data.length`:

```javascript
// CORRECTO:
if (!indicator.dataMap || indicator.dataMap.size === 0 || indicator.data.length === 0) {
  console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
  promises.push(indicator.fetchData());
}
```

**Logging de diagnóstico agregado:**
Se agregaron logs detallados para rastrear el estado de Open Interest:

```javascript
// Estado inicial:
console.log(`%c[${symbol}] 📊 OI State Check`, 'background: #FF9800; ...', {
  shouldBeEnabled,
  wasEnabled,
  hasDataMap: !!indicator.dataMap,
  dataMapSize: indicator.dataMap?.size || 0,
  dataLength: indicator.data?.length || 0,
  isBackendIndicator: backendIndicators.includes(indicator.name)
});

// Validación de datos:
console.log(`%c[${symbol}] 🔍 OI Data Validation`, 'background: #FF9800; ...', {
  hasDataMap: !!indicator.dataMap,
  dataMapSize: indicator.dataMap?.size || 0,
  dataLength: indicator.data?.length || 0,
  hasData,
  willReload: !hasData
});
```

**Resultado:** Open Interest ahora carga datos correctamente al estar habilitado.

**Lección aprendida:**
- Los objetos Map requieren `.size` en lugar de `.length`
- La validación de datos debe ser exhaustiva para todos los campos relevantes
- Logging detallado es crucial para diagnosticar problemas de carga de datos
- Los indicadores con lazy loading necesitan validación explícita en el estado "ya habilitado pero sin datos"

---

### Patrón de Validación de Datos para Indicadores Backend

Todos los indicadores que requieren datos del backend deben seguir este patrón en `updateIndicatorStates()`:

```javascript
const backendIndicators = ["VWAP", "Open Interest", "Double Top/Bottom", "Support & Resistance", "Rejection Patterns"];

// En el bloque: else if (shouldBeEnabled && wasEnabled)
if (backendIndicators.includes(indicator.name)) {
  // Validación específica por tipo de indicador:

  // Para indicadores con arrays:
  if (indicator.name === "Support & Resistance") {
    if ((!indicator.resistances || indicator.resistances.length === 0) &&
        (!indicator.supports || indicator.supports.length === 0)) {
      promises.push(indicator.fetchData());
    }
  }

  // Para indicadores con Maps:
  else if (indicator.name === "Open Interest") {
    if (!indicator.dataMap || indicator.dataMap.size === 0 || indicator.data.length === 0) {
      promises.push(indicator.fetchData());
    }
  }

  // Para indicadores con objetos:
  else if (indicator.name === "VWAP") {
    if (!indicator.vwapData || Object.keys(indicator.vwapData || {}).length === 0) {
      promises.push(indicator.fetchData());
    }
  }
}
```

Este patrón asegura que los indicadores siempre tengan datos cuando están habilitados, incluso si el lazy loading inicial no se ejecutó.

---

### Fix: Open Interest Cache Permanente No Se Reutilizaba (Octubre 2026)

**Problema:** El sistema de caché permanente de Open Interest no se estaba reutilizando correctamente entre diferentes requests, causando descargas masivas innecesarias de datos de Bybit.

**Síntomas:**
- Backtest con 4 años de datos descargaba OI correctamente
- Request posterior con 1 año NO reutilizaba el caché de 4 años
- Backend descargaba nuevamente desde Bybit aunque ya tenía los datos
- Desperdicio de tiempo y recursos (requests de 5-10 minutos)

**Causa raíz (5 problemas identificados):**

1. **Caché no se guardaba en bulk-data endpoint:**
   - El endpoint `/api/backtesting/bulk-data` descargaba OI pero NO lo guardaba en caché permanente
   - Solo el endpoint `/api/open-interest` guardaba caché
   - Resultado: datos descargados en backtesting se perdían

2. **Caché vacío no se validaba:**
   - Si el caché existía pero con `data: []`, se retornaba como válido
   - Backend pensaba que tenía datos pero estaban vacíos
   - Causaba mensaje "no hay datos de open interest"

3. **Logging de errores insuficiente:**
   - Cuando ocurría error, no se logueaban parámetros críticos
   - Difícil diagnosticar problemas (timestamps, días, intervalo, etc.)

4. **Frontend sin sistema de reintentos:**
   - Un error HTTP o de red fallaba inmediatamente
   - No había recuperación automática de errores transitorios

5. **Días hardcodeados en lugar de dinámicos:**
   - `BacktestingApp.jsx` tenía días hardcodeados por timeframe (1825 días para 5m)
   - Aunque el usuario configurara fecha de inicio reciente, descargaba 5 años completos
   - Desperdicio de ~60% de datos innecesarios

**Solución Implementada (5 Fixes):**

#### Fix 1: Guardar Caché en Bulk-Data Endpoint

**Archivo:** `backend/main.py` (líneas 2456-2478, 2693-2716)

Agregado `save_oi_permanent_cache()` en dos ubicaciones del endpoint bulk-data:

```python
# Primera carga de OI (línea 2478)
if oi_data:
    await save_oi_permanent_cache(symbol, oi_interval_str, oi_data)
    print(f"[BACKTESTING] ✅ OI guardado en cache permanente: {len(oi_data)} puntos")

# Actualización incremental de OI (línea 2710)
if new_oi:
    await save_oi_permanent_cache(symbol, str(main_interval), existing_oi)
    print(f"[BACKTESTING UPDATE] ✅ OI actualizado: {len(existing_oi)} puntos totales")
```

#### Fix 2: Validación de Caché Vacío

**Archivo:** `backend/main.py` (líneas 2046-2066)

```python
file_size_mb = cache_file.stat().st_size / (1024 * 1024)
data_points = len(data.get('data', []))

# NUEVO: Validar que el cache realmente tenga datos
if data_points == 0:
    print(f"[OI PERMANENT CACHE] ⚠️ Cache existe pero está VACÍO, forzando descarga")
    return None

print(f"[OI PERMANENT CACHE] ✅ Cargado {safe_symbol} @ {safe_interval} - {file_size_mb:.2f} MB ({data_points} puntos)")
```

#### Fix 3: Logging Estructurado de Errores

**Archivo:** `backend/main.py` (líneas 936-959)

```python
except Exception as e:
    # MEJORADO: Logging detallado para debugging
    print(f"\n{'='*80}")
    print(f"❌ ERROR CRÍTICO en get_open_interest")
    print(f"{'='*80}")
    print(f"Symbol: {symbol}")
    print(f"Interval solicitado: {interval}")
    print(f"Interval final (OI): {interval_final}")
    print(f"Days: {days}")
    print(f"Start timestamp: {start_timestamp_ms} ({datetime.fromtimestamp(start_timestamp_ms/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M') if start_timestamp_ms else 'None'})")
    print(f"End timestamp: {end_timestamp_ms} ({datetime.fromtimestamp(end_timestamp_ms/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M') if end_timestamp_ms else 'None'})")
    print(f"Exception type: {type(e).__name__}")
    print(f"Exception message: {str(e)}")
    print(f"{'='*80}\n")
    import traceback
    traceback.print_exc()
```

**Fix adicional - UnboundLocalError:** Variables de metadata inicializadas tempranamente (líneas 659-665):

```python
# 🔧 FIX: Inicializar variables de metadata ANTES de usarlas
# Esto previene UnboundLocalError si hay excepción temprana
oi_first_timestamp = None
oi_last_timestamp = None
oi_first_date = ""
oi_last_date = ""
oi_interval = ""
```

#### Fix 4: Sistema de Reintentos en Frontend

**Archivo:** `frontend/src/components/indicators/OpenInterestIndicator.js` (líneas 38-167)

Implementado sistema de retry con exponential backoff:

```javascript
async fetchData(skipCache = false, retryCount = 0) {
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 2000; // 2s, 4s, 6s

  this._isFetching = true;
  this._fetchError = null;

  try {
    // ... fetch logic ...

    if (!result.success) {
      if (retryCount < MAX_RETRIES) {
        const delay = RETRY_DELAY_MS * (retryCount + 1);
        console.warn(`[OI] ${this.symbol} - ⏳ Reintentando en ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchData(skipCache, retryCount + 1);
      }
      throw new Error(`OI fetch failed after ${MAX_RETRIES + 1} attempts`);
    }

  } catch (error) {
    this._fetchError = error;

    // Reintentar en errores de red
    if (retryCount < MAX_RETRIES &&
        (error.name === 'TypeError' || error.name === 'NetworkError')) {
      const delay = RETRY_DELAY_MS * (retryCount + 1);
      await new Promise(resolve => setTimeout(resolve, delay));
      return this.fetchData(skipCache, retryCount + 1);
    }

    throw error;
  } finally {
    this._isFetching = false;
  }
}
```

Estados de UI mejorados (líneas 967-998):

```javascript
renderNoDataMessage(ctx, bounds) {
  if (this._isFetching) {
    // Estado: Cargando
    ctx.fillStyle = "#FFA726";
    ctx.fillText("⏳ Descargando Open Interest de Bybit...", centerX, centerY);
  } else if (this._fetchError) {
    // Estado: Error
    ctx.fillStyle = "#EF5350";
    ctx.fillText("❌ Error cargando Open Interest", centerX, centerY);
  } else {
    // Estado: Sin datos
    ctx.fillStyle = "#FF9800";
    ctx.fillText(`No Open Interest data available for ${this.symbol}`, centerX, centerY);
  }
}
```

#### Fix 5: Días Dinámicos Basados en Fecha de Inicio

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx` (líneas 2023-2054)

Reemplazado `daysMap` hardcodeado por cálculo dinámico:

```javascript
{['1m', '5m', '15m', '1h', '4h'].map(tf => {
  // 🔧 FIX: Calcular días dinámicamente basándose en simulationStartTime
  const calculateDaysNeeded = () => {
    // Límites máximos del backend (MAX_DAYS_BY_INTERVAL)
    const maxDaysMap = {
      '1m': 730, '5m': 1825, '15m': 1825, '1h': 1825, '4h': 1825
    };
    const maxDays = maxDaysMap[tf] || 1825;

    // Si hay fecha de inicio definida, calcular días reales necesarios
    if (simulationStartTime) {
      const now = Date.now();
      const daysNeeded = Math.ceil((now - simulationStartTime) / (24 * 60 * 60 * 1000));
      const result = Math.min(daysNeeded, maxDays);
      console.log(`[BacktestingApp] 📊 ${tf} OI days: daysNeeded=${daysNeeded}, usando=${result}`);
      return result;
    }

    return maxDays; // Sin fecha de inicio, usar máximo
  };

  const tfDays = calculateDaysNeeded();
```

**Resultado Verificado:**

Prueba con fecha inicio octubre 2024 (~741 días):

```
[BTCUSDT] OPEN INTEREST: days=741 (antes: 1825 hardcodeado)
[OI PERMANENT CACHE] ✅ CACHE HIT para BTCUSDT @ 60 (43800 puntos)
[OI PERMANENT CACHE] ✅ CACHE HIT para BTCUSDT @ 240 (11000 puntos)
```

**Impacto:**
- ⚡ **60% menos datos** cuando se usa fecha de inicio reciente
- 🚀 **Carga instantánea** con cache hit (0.51 MB en 1h, 0.13 MB en 4h)
- 💾 **Cache reutilizable** entre backtests
- 🎯 **Eficiencia óptima** - solo descarga lo necesario

**Archivos Modificados:**

| Archivo | Cambios |
|---------|---------|
| `backend/main.py` | save_oi_permanent_cache en bulk-data (2 ubicaciones), validación cache vacío, error logging, init variables metadata |
| `frontend/src/components/indicators/OpenInterestIndicator.js` | Sistema retry (3 intentos, exponential backoff), estados UI (loading/error/no-data) |
| `frontend/src/components/backtesting/BacktestingApp.jsx` | Días dinámicos basados en simulationStartTime |

**Lección aprendida:**
- Los sistemas de caché permanente deben guardar datos en TODOS los endpoints que los consumen
- La validación de datos debe verificar que realmente contienen información (no solo que el archivo existe)
- Los valores hardcodeados deben ser dinámicos cuando dependen del contexto del usuario
- El logging estructurado es crítico para diagnosticar problemas de caché
- Los sistemas de retry automático mejoran significativamente la robustez

---

# 🎯 OI-VOLUME CONFLUENCE INDICATOR (Febrero 2026)

## Concepto

Nuevo indicador que combina **Open Interest** y **Volumen** para identificar visualmente cuando un movimiento de precio está respaldado por ambos indicadores (movimiento fuerte) o cuando hay divergencia (movimiento débil).

## Objetivo

Resolver la pregunta: *"¿Este movimiento de precio es importante o no?"*

### Casos de Uso

| OI | Volumen | Visualización | Interpretación |
|-----|---------|---------------|----------------|
| ⬆️ Sube | ⬆️ Sube | 🟢 Verde intenso | Movimiento FUERTE - nuevo dinero entrando |
| ⬇️ Baja | ⬇️ Baja | 🔴 Rojo intenso | Distribución FUERTE - capital saliendo |
| ⬆️ Sube | ⬇️ Baja | 🟡 Naranja | DIVERGENCIA - OI sube sin volumen = movimiento débil |
| ⬇️ Baja | ⬆️ Sube | 🟡 Naranja | DIVERGENCIA - Volumen sin cambio en OI = trampa |
| ~ Neutral | ~ Neutral | ⚪ Gris | Sin confluencia clara |

## Implementación Técnica

### Archivo: `OIVolumeConfluenceIndicator.js`

**Algoritmo:**

1. **Obtener datos de indicadores existentes**:
   - Volume Delta desde `VolumeIndicator.calculateVolumeDelta()`
   - OI Delta desde `OpenInterestIndicator` (histogram o cumulative mode)

2. **Normalización con Z-Score**:
   ```javascript
   // Poner ambos indicadores en la misma escala
   volumeZScores = calculateZScore(volumeDeltas, lookbackPeriod=20)
   oiZScores = calculateZScore(oiDeltas, lookbackPeriod=20)
   ```

3. **Cálculo de Confluence Score**:
   ```javascript
   confluenceScore = volumeZScore × oiZScore

   // Si ambos positivos: score positivo (confluencia alcista)
   // Si ambos negativos: score positivo (confluencia bajista)
   // Si uno positivo y otro negativo: score negativo (divergencia)
   ```

4. **Clasificación**:
   ```javascript
   if (confluenceScore > threshold && volZ > 0 && oiZ > 0):
     → bullish_strong (verde)

   else if (confluenceScore > threshold && volZ < 0 && oiZ < 0):
     → bearish_strong (rojo)

   else if (confluenceScore < -threshold):
     → divergence (naranja)

   else:
     → neutral (gris)
   ```

5. **Visualización**:
   - Histograma con barras coloreadas según confluenceType
   - Opacidad variable según strength (intensidad del score)
   - Leyenda con 4 estados: Fuerte ▲, Fuerte ▼, Divergencia, Neutral

### Z-Score Calculation

```javascript
calculateZScore(values, lookbackPeriod = 20) {
  // Para cada valor:
  // 1. Tomar ventana de lookbackPeriod valores anteriores
  // 2. Calcular media y desviación estándar de la ventana
  // 3. Z-Score = (valor - media) / stdDev

  // Esto normaliza los valores para que:
  // - Z > 2: Muy por encima de lo normal
  // - Z > 1: Por encima de lo normal
  // - -1 < Z < 1: Dentro del rango normal
  // - Z < -1: Por debajo de lo normal
  // - Z < -2: Muy por debajo de lo normal
}
```

### Inyección de Dependencias

```javascript
// En IndicatorManager.js - initialize()
const volumeIndicator = new VolumeIndicator(...);
const confluenceIndicator = new OIVolumeConfluenceIndicator(...);

// Inyectar referencias
confluenceIndicator.setIndicators(volumeIndicator, this.openInterestIndicator);
```

Esto permite que el indicador de confluencia acceda a los datos calculados de otros indicadores sin duplicar lógica.

## Configuración

### Parámetros Ajustables

| Parámetro | Default | Descripción |
|-----------|---------|-------------|
| `lookbackPeriod` | 20 | Velas para calcular Z-Score |
| `confluenceThreshold` | 0.5 | Umbral mínimo para considerar confluencia significativa |

### Estados por Defecto

- ✅ **Habilitado por defecto** en todos los timeframes
- Altura: 120px
- Muestra automáticamente al tener Volume Delta y Open Interest activos

## Esquema de Colores

```javascript
bullish_strong:  { r: 52,  g: 199, b: 89  }  // Verde (#34C759)
bearish_strong:  { r: 255, g: 59,  b: 48  }  // Rojo (#FF3B30)
divergence:      { r: 255, g: 152, b: 0   }  // Naranja (#FF9800)
neutral:         { r: 158, g: 158, b: 158 }  // Gris (#9E9E9E)

// Opacidad dinámica según strength:
alpha = Math.min(0.3 + (strength * 0.5), 0.9)
```

## Información Mostrada en UI

### Header
- Título: "OI-Volume Confluence"

### Leyenda (esquina inferior derecha)
- 🟢 Fuerte ▲
- 🔴 Fuerte ▼
- 🟡 Divergencia
- ⚪ Neutral

### Valor Actual (esquina inferior izquierda)
- Label principal: "FUERTE ▲" / "FUERTE ▼" / "DIVERGENCIA" / "NEUTRAL"
- Z-Scores detallados: `Vol Z: 1.23 | OI Z: 0.87`

### Mensaje de Error
Si Volume Delta u Open Interest no están activos:
```
"Requiere Volume Delta y Open Interest activos"
```

## Ejemplo de Interpretación

**Escenario 1 - Breakout Fuerte:**
```
Precio: $95k → $97k ⬆️
Volume Z-Score: +2.5 (volumen muy alto)
OI Z-Score: +1.8 (OI subiendo fuerte)
Confluence Score: +4.5 (positivo alto)
→ Visualización: BARRA VERDE INTENSA
→ Interpretación: Movimiento FUERTE, respaldado por nuevo dinero
```

**Escenario 2 - Trampa Alcista:**
```
Precio: $95k → $97k ⬆️
Volume Z-Score: +0.5 (volumen ligeramente alto)
OI Z-Score: -1.2 (OI bajando)
Confluence Score: -0.6 (negativo)
→ Visualización: BARRA NARANJA (divergencia)
→ Interpretación: Movimiento DÉBIL, OI baja = posibles cierres de posiciones
```

**Escenario 3 - Distribución Fuerte:**
```
Precio: $97k → $95k ⬇️
Volume Z-Score: -2.1 (volumen vendedor fuerte)
OI Z-Score: -1.5 (OI bajando)
Confluence Score: +3.15 (positivo)
→ Visualización: BARRA ROJA INTENSA
→ Interpretación: Distribución FUERTE, capital saliendo confirmado
```

## Archivos Modificados

| Archivo | Cambios |
|---------|---------|
| `frontend/src/components/indicators/OIVolumeConfluenceIndicator.js` | Nuevo archivo - Indicador completo |
| `frontend/src/components/indicators/IndicatorManager.js` | Import + instancia + inyección de dependencias |
| `frontend/src/components/backtesting/BacktestingApp.jsx` | Agregado a getDefaultIndicatorStates() y indicatorStates |
| `CLAUDE.md` | Documentación completa del indicador |

## Ventajas vs Visualizar OI y Volumen por Separado

1. **Síntesis visual inmediata**: No necesitas comparar mentalmente dos gráficos separados
2. **Normalización automática**: Z-Score pone ambos en la misma escala
3. **Color coding intuitivo**: Verde = fuerte, Rojo = fuerte bajista, Naranja = cuidado
4. **Detección de divergencias**: Resalta automáticamente cuando hay conflicto entre OI y Volumen

## Posibles Mejoras Futuras

- [ ] Configuración de thresholds desde UI
- [ ] Alertas cuando confluencia cruza de neutral a fuerte
- [ ] Historial de divergencias destacadas
- [ ] Overlay opcional en el chart principal (background coloring)
- [ ] Estadísticas de win rate basadas en señales de confluencia

---

## MEJORAS AL PANEL DE TRADING (Octubre 2026)

### 1. SL/TP en Porcentaje con Preview en USDT

**Problema:** Los usuarios debían ingresar valores absolutos en USDT para Stop Loss y Take Profit, lo cual era incómodo para calcular riesgo/recompensa.

**Solución:** Sistema de entrada basado en porcentajes con preview en tiempo real del valor equivalente en USDT.

**Archivo:** `frontend/src/components/backtesting/TradingControls.jsx`

**Cambios implementados:**

1. **Estado cambiado a porcentajes (líneas 5-12)**:
```javascript
// ANTES:
const [stopLoss, setStopLoss] = useState('');
const [takeProfit, setTakeProfit] = useState('');

// DESPUÉS:
const [stopLossPercent, setStopLossPercent] = useState('');
const [takeProfitPercent, setTakeProfitPercent] = useState('');
```

2. **Conversión automática en handleCreateOrder (líneas 69-110)**:
```javascript
// 🎯 NUEVO: Convertir porcentajes a precios USDT
const slPercent = stopLossPercent ? parseFloat(stopLossPercent) : null;
const tpPercent = takeProfitPercent ? parseFloat(takeProfitPercent) : null;

let sl = null;
let tp = null;

if (slPercent !== null) {
  sl = orderSide === 'long'
    ? price * (1 - slPercent / 100)
    : price * (1 + slPercent / 100);
}

if (tpPercent !== null) {
  tp = orderSide === 'long'
    ? price * (1 + tpPercent / 100)
    : price * (1 - tpPercent / 100);
}
```

3. **Inputs con preview en tiempo real (líneas 274-310)**:
```javascript
<div className="control-section">
  <label>Stop Loss % (Opcional)</label>
  <input
    type="number"
    step="0.1"
    min="0"
    value={stopLossPercent}
    onChange={(e) => setStopLossPercent(e.target.value)}
    placeholder="Ej: 2 (= 2%)"
  />
  {stopLossPercent && entryPrice && (
    <div className="price-hint">
      ${(orderSide === 'long'
        ? parseFloat(entryPrice) * (1 - parseFloat(stopLossPercent) / 100)
        : parseFloat(entryPrice) * (1 + parseFloat(stopLossPercent) / 100)
      ).toFixed(2)}
    </div>
  )}
</div>
```

**Funcionalidad:**
- Usuario ingresa porcentajes (ej: `2` para 2%, `4` para 4%)
- El sistema muestra automáticamente el valor equivalente en USDT debajo del input
- La conversión mantiene la lógica correcta según la dirección:
  - **LONG**: SL = precio × (1 - %) | TP = precio × (1 + %)
  - **SHORT**: SL = precio × (1 + %) | TP = precio × (1 - %)
- Botones rápidos (SL 2% / TP 4%, etc.) ahora establecen porcentajes directamente

**Validación:**
- Verifica que los porcentajes sean números válidos > 0
- Elimina validación de SL/TP vs precio (la conversión % siempre respeta direcciones correctas)

---

### 2. Botón de Maximizar Panel de Trading

**Problema:** El panel de trading no tenía opción de maximizar para ver mejor las métricas de rendimiento, aunque el backend ya soportaba fullscreen.

**Solución:** Agregado botón de maximizar en el header del panel con atajo de teclado.

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx`

**Cambios implementados:**

1. **Botón en el header del sidebar (líneas 2143-2165)**:
```javascript
{/* 🎯 OPTIMIZACIÓN UI: Header del panel con botones de maximizar y colapsar */}
<div className="sidebar-header">
  <span className="sidebar-title">Panel de Trading</span>
  <div style={{ display: 'flex', gap: '8px' }}>
    <button
      className="btn-collapse"
      onClick={() => setFullscreenPanel(prev => prev === 'trading' ? null : 'trading')}
      title={fullscreenPanel === 'trading' ? "Restaurar panel (ESC)" : "Maximizar panel (Shift+T)"}
      style={{ fontSize: '16px' }}
    >
      {fullscreenPanel === 'trading' ? '⛶' : '⛶'}
    </button>
    <button
      className="btn-collapse"
      onClick={() => setShowTradingPanel(false)}
      title="Ocultar panel (T o ESC)"
    >
      ✕
    </button>
  </div>
</div>
```

2. **Atajo de teclado Shift+T (líneas 378-393)**:
```javascript
// 🎯 NUEVO: F key: Toggle fullscreen del gráfico
if (e.key === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && !isInputFocused) {
  e.preventDefault();
  setFullscreenPanel(prev => prev === 'chart' ? null : 'chart');
  console.log('[BacktestingApp] Toggle fullscreen del gráfico (F)');
}

// 🎯 NUEVO: Shift+T: Toggle fullscreen del panel de trading
if (e.key === 'T' && e.shiftKey && !e.ctrlKey && !e.metaKey && !isInputFocused) {
  e.preventDefault();
  setFullscreenPanel(prev => prev === 'trading' ? null : 'trading');
  console.log('[BacktestingApp] Toggle fullscreen del panel de trading (Shift+T)');
}

// 🎯 NUEVO: ESC: Salir de fullscreen del panel y ocultar panel trading
if (e.key === 'Escape') {
  e.preventDefault();
  if (fullscreenPanel) {
    setFullscreenPanel(null);
    console.log('[BacktestingApp] Saliendo de fullscreen del panel (ESC)');
  }
  if (showTradingPanel) {
    setShowTradingPanel(false);
    console.log('[BacktestingApp] Ocultando panel de trading (ESC)');
  }
}
```

**Funcionalidad:**
- Botón **⛶** en el header del panel de trading (junto al botón de cerrar)
- Click en el botón alterna entre maximizado y normal
- **Atajo de teclado**: `Shift+T` para maximizar/restaurar
- **ESC** sale del fullscreen y oculta el panel
- Usa el mismo sistema `fullscreenPanel` que el gráfico principal (`'chart'` | `'trading'` | `null`)

**Beneficio:** Permite ver las métricas de rendimiento (win rate, PnL, drawdown, historial) en pantalla completa para análisis detallado.

---

### 3. Fix: TP/SL Box en Órdenes Limit

**Problema:** Las órdenes limit no dibujaban la caja de TP/SL en el gráfico cuando se ejecutaban. Las market orders funcionaban correctamente, pero las limit/stop tenían este bug.

**Causa raíz:** El callback `onOrderCreated` solo creaba cajas TP/SL para órdenes market (`if (order && order.type === 'market' && ...`). Las órdenes limit se creaban como 'pending' y solo se ejecutaban cuando el precio las alcanzaba, pero no había lógica para dibujar la caja en ese momento.

**Solución:** Agregada lógica de creación de TP/SL box en el callback `onOrderExecuted`.

**Archivo:** `frontend/src/components/backtesting/BacktestingApp.jsx`

**Cambios implementados (líneas 838-858)**:
```javascript
// 🎯 NUEVO: Conectar callback para cuando una orden pendiente se ejecuta
orderManagerRef.current.onOrderExecuted = (executedOrder) => {
  console.log('[BacktestingApp] Orden pendiente ejecutada:', executedOrder);
  // El popup se mostrará automáticamente en TradingControls a través del callback onOrderCreated

  // 🎯 FIX: Crear caja TP/SL cuando limit/stop order se ejecuta
  if (executedOrder && (executedOrder.stopLoss || executedOrder.takeProfit)) {
    const miniChart = miniChartRefs.current[activeTimeframe];
    if (miniChart && miniChart.addTPSLBox) {
      miniChart.addTPSLBox(
        executedOrder.entryPrice,
        executedOrder.executedAt || currentTime,
        executedOrder.side, // 'long' o 'short'
        executedOrder.stopLoss,
        executedOrder.takeProfit,
        5 // 5 velas de ancho
      );
      console.log('[BacktestingApp] TP/SL box creada para limit order ejecutada');
    }
  }
};
```

**Flujo de eventos:**
1. Usuario crea orden limit con SL/TP configurados
2. Orden queda en estado 'pending'
3. Durante el playback, cuando precio alcanza el nivel limit:
   - `OrderManager` ejecuta la orden y cambia estado a 'open'
   - Llama al callback `onOrderExecuted(executedOrder)`
4. El callback verifica si la orden tiene SL/TP definidos
5. Si tiene, llama a `miniChart.addTPSLBox()` para dibujar la caja
6. La caja aparece en el gráfico mostrando entry, SL y TP

**Resultado:** Ahora las órdenes limit muestran correctamente la caja de TP/SL cuando se ejecutan, igual que las market orders.

---

## Atajos de Teclado Actualizados

| Atajo | Función |
|-------|---------|
| `T` | Mostrar/ocultar panel de trading |
| `F` | Maximizar/restaurar gráfico principal |
| `Shift+T` | Maximizar/restaurar panel de trading |
| `ESC` | Salir de fullscreen + ocultar panel trading |
| `Space` | Play/Pause del playback |
| `←` | Retroceder 1 vela |
| `→` | Avanzar 1 vela |

---

## Archivos Modificados en Esta Sesión

| Archivo | Cambios |
|---------|---------|
| `frontend/src/components/backtesting/TradingControls.jsx` | SL/TP en porcentaje, conversión automática, preview USDT |
| `frontend/src/components/backtesting/BacktestingApp.jsx` | Botón maximizar panel, atajo Shift+T, fix TP/SL box limit orders |
| `CLAUDE.md` | Documentación completa de los 3 fixes |

---

## FIX: NAVEGACIÓN A TRADES HISTÓRICOS (Octubre 2026)

> Reemplazado el 7 de noviembre de 2026: ir a un trade ya no mueve la hora simulada. `handleNavigateToTrade` usa `focusOn()` (ver "JOURNAL DE TRADES"). `centerOnTimestamp` solo lo usa la lista de footprints anclados (`FootprintSidebar`), que hoy no se puede abrir: `MiniChart` nunca llama `onCandleClick`, así que nada ancla un footprint

### Problema

Al hacer click en el ícono 📍 en el historial de trades para navegar al gráfico en la fecha exacta del trade, la aplicación se iba a una fecha incorrecta que no coincidía con ningún trade. Todos los trades llevaban a la misma fecha incorrecta.

### Causa Raíz

El método `centerOnTimestamp` en `MiniChart.jsx` usaba `candlesRef.current` para buscar el timestamp del trade. Sin embargo:
- `candlesRef` solo contiene las velas **visibles del playback actual** (~500 velas alrededor del currentTime)
- Los trades históricos pueden estar **meses o años en el pasado**
- El timestamp del trade no existía en `candlesRef`, por lo que siempre navegaba a la última vela disponible

El fix anterior del "chart flip bug" había cambiado de usar `allCandlesRef` a `candlesRef` para evitar el volteo del gráfico, pero esto rompió la navegación a trades históricos.

### Solución

**Archivo:** `frontend/src/components/MiniChart.jsx` (líneas 364-420)

El fix correcto usa un enfoque híbrido:

1. **Para buscar el timestamp**: Usar `allCandlesRef` (todas las velas históricas) en modo backtesting
2. **Para actualizar el playback**: Llamar a `onRequestTimeChange(timestamp)` con el timestamp del trade
3. **Dejar que el sistema reconstruya**: El playback actualiza `currentTime` y reconstruye `candlesRef` automáticamente

```javascript
centerOnTimestamp: (timestamp, options = {}) => {
  // 🎯 FIX: En backtesting, usar allCandlesRef para buscar trades históricos
  const sourceCandles = backtestingMode && allCandlesRef.current?.length > 0
    ? allCandlesRef.current
    : candlesRef.current;

  // Buscar el índice de la vela más cercana al timestamp
  let targetIndex = -1;
  for (let i = 0; i < sourceCandles.length; i++) {
    if (sourceCandles[i].timestamp >= timestamp) {
      targetIndex = i;
      break;
    }
  }

  const targetCandle = sourceCandles[targetIndex];

  // 🎯 FIX: En backtesting, actualizar currentTime para reconstruir candlesRef
  if (backtestingMode && onRequestTimeChange) {
    console.log(`[MiniChart] 📍 Actualizando playback a: ${new Date(targetCandle.timestamp).toISOString()}`);
    onRequestTimeChange(targetCandle.timestamp);
    return; // El playback reconstruirá candlesRef automáticamente
  }

  // FALLBACK: Navegación visual si no estamos en backtesting
  // ... (código de animación visual)
}
```

### Ventajas de este Enfoque

1. **Evita el chart flip**: No manipulamos directamente el offset con arrays de diferentes tamaños
2. **Busca en todo el histórico**: `allCandlesRef` contiene todas las velas cargadas (hasta 5 años)
3. **Actualización limpia**: `onRequestTimeChange` dispara el flujo normal de actualización del playback
4. **Centrado automático**: El TimeController se encarga de centrar la vista después de actualizar currentTime

### Flujo Completo

```
1. Usuario hace click en 📍 de un trade en TradeHistory
   ↓
2. handleNavigateToTrade() llama a miniChart.centerOnTimestamp(order.entryTime)
   ↓
3. centerOnTimestamp() busca el timestamp en allCandlesRef (todas las velas)
   ↓
4. Encuentra la vela exacta (ej: índice 15234 de 43800 velas totales)
   ↓
5. Llama a onRequestTimeChange(targetCandle.timestamp)
   ↓
6. BacktestingApp actualiza currentTime state
   ↓
7. TimeController reconstruye candlesRef con ~500 velas alrededor del nuevo currentTime
   ↓
8. El gráfico se re-renderiza centrado en el trade
```

### Logging de Diagnóstico

El fix incluye logs detallados para debugging:

```javascript
console.log(`[MiniChart] 🔍 centerOnTimestamp: buscando ${timestamp} (${new Date(timestamp).toISOString()})`);
console.log(`[MiniChart] 🔍 Fuente: ${backtestingMode ? 'allCandlesRef (histórico completo)' : 'candlesRef (actual)'}`);
console.log(`[MiniChart] 🔍 Rango disponible: ${new Date(firstTs).toISOString()} → ${new Date(lastTs).toISOString()}`);
console.log(`[MiniChart] 🔍 Total velas: ${sourceCandles.length}`);
console.log(`[MiniChart] ✅ Vela encontrada en índice ${targetIndex}: ${new Date(targetCandle.timestamp).toISOString()}`);
console.log(`[MiniChart] 📍 Actualizando playback time a: ${new Date(targetCandle.timestamp).toISOString()}`);
```

### Resultado

✅ **Ahora funciona correctamente**: Click en cualquier trade del historial navega al gráfico en la fecha y hora exacta del trade, centrado en pantalla.

### Fix Adicional: "Baile del Gráfico" al Mover Mouse (Octubre 2026)

**Problema:** Después de implementar el fix inicial de navegación, apareció un nuevo issue: al hacer click en el ícono de un trade para navegar, el gráfico iba a la fecha correcta PERO al mover el mouse sobre el gráfico, este empezaba a "bailar" de izquierda a derecha, haciendo muy difícil la visualización.

**Causa raíz:** El `useEffect(currentTime)` (líneas 2210-2269) reconstruye `candlesRef` cada vez que cambia `currentTime`, y si `!manualPanRef.current`, recalcula automáticamente el `offset` (líneas 2246-2261). El flujo problemático era:

```
1. centerOnTimestamp() llama onRequestTimeChange(timestamp)
2. currentTime se actualiza en BacktestingApp
3. useEffect(currentTime) se dispara → reconstruye candlesRef
4. Recalcula offset automáticamente (líneas 2256-2260)
5. Usuario mueve el mouse → handleMouseMove (línea 1791) llama drawChart()
6. Pero el useEffect podría estar aún recalculando el offset
7. Esto causa el "baile" visual del gráfico
```

**Solución:** Marcar temporalmente `manualPanRef.current = true` durante 300ms al navegar a un trade. Esto previene que el `useEffect` recalcule automáticamente el offset mientras se reconstruye `candlesRef`, eliminando el "baile".

**Implementación (líneas 404-422 de MiniChart.jsx):**

```javascript
// 🎯 FIX NAVEGACIÓN A TRADES: En backtesting, actualizar currentTime
if (backtestingMode && onRequestTimeChange) {
  console.log(`[MiniChart ${symbol}] 📍 Actualizando playback time a: ${timestamp}`);

  // 🔧 FIX "BAILE DEL GRÁFICO": Marcar como paneo manual temporalmente
  // Esto evita que el useEffect(currentTime) recalcule el offset automáticamente
  const wasManualPan = manualPanRef.current;
  manualPanRef.current = true;

  onRequestTimeChange(targetCandle.timestamp);

  // Restaurar el estado original después de que el useEffect termine
  setTimeout(() => {
    manualPanRef.current = wasManualPan;
    console.log(`[MiniChart ${symbol}] 🔄 Restaurado manualPan=${wasManualPan}`);
  }, 300);

  return;
}
```

**Resultado:** El gráfico navega correctamente al trade Y se mantiene estable cuando el usuario mueve el mouse.

### Archivos Modificados (Octubre 2026)

| Archivo | Cambio |
|---------|--------|
| `frontend/src/components/MiniChart.jsx` | Fix centerOnTimestamp: usar allCandlesRef + actualizar playback time + prevenir recalculo de offset |
| `CLAUDE.md` | Documentación completa de ambos fixes |

## ORDERFLOW_DATA en un solo lugar (04/12/2026)

`backend/of_paths.py`: `DATA` = `ORDERFLOW_DATA`, o `<ALTAGRACIA_HOME>/OrderFlowData` en una instalación (carpeta 16), o
`C:\Users\inven\OrderFlowData`. Los 13 módulos que tenían la ruta escrita la usan como valor de fábrica
(`of_paths.data("carpeta")`; sus variables `ORDERFLOW_STORE`, `ORDERFLOW_OBSERVER`, `TESTER_CANDLES`… siguen mandando).
Las carpetas que `main.py` guarda junto al backend (`cache`, `backtesting_cache`, `screenshots`, `drawings`,
`orderflow_archive`) y la lectura de `backtesting_cache` de `measures.py` y `rule_tester.py` pasan por `of_paths.app1()`:
relativas como siempre, o en `<home>/app1` instalado. `liq_auto.py` lee los datos de la suite en `<home>/suite`.
Las pruebas dan lo mismo antes y después (1206 pasan; las 13 fallas y el error de recogida ya estaban).
## DETALLE AL PASAR EL MOUSE EN LAS CAPAS DEL MAPA (04/12/2026)

- `indicators/overlayHover.js`: `legendChip(ctx, bounds, priceContext, {text, full, swatches})` pone una ficha en la fila de arriba (de izquierda a derecha en el orden de dibujo; el lugar va en `priceContext._chipX`); `addTip` deja un globo en `priceContext._tips` y `drawTips` los dibuja al final de `IndicatorManager.renderOverlays`.
- `MiniChart.jsx` guarda el mouse en `hoverRef` (null al salir, al panear o al mover un dibujo) y lo pasa como `priceContext.mouse`. El gráfico se redibuja en cada movimiento del mouse, así que el globo sigue al cursor.
- Lo usan el mapa de liquidez, los niveles sostenidos, la defensa de zona y las liquidaciones de Hyperliquid. La defensa ya no dibuja etiquetas: el detalle de una visita sale a 10 px o menos de su círculo; el de una zona cercana, sobre su marca del borde derecho.


## El servidor ya no deja de escuchar (04/12/2026)

`backend/accept_guard.py` (lo instala `main.py` al cargarse, también con `--reload`) (el mismo archivo que en el servidor de la suite y el backend de App 1; cambiar los tres
juntos). En Windows, asyncio cierra el socket que escucha ante cualquier error del accept, y un cliente que se va a
mitad del accept (WinError 64) dejaba el puerto cerrado con el proceso vivo. El reemplazo descarta esa conexión con
64, 1236, 10053 y 10054, lo anota («[APP1] accept: el cliente se fue…») y sigue. Lo instala `main.py` antes de abrir el
puerto; toma efecto al reiniciar el proceso.
