// src/components/indicators/IndicatorManager.js
// ✅ SOLUCIÓN COMPLETA: Fixed Ranges con instancias persistentes (no async)
// ✅ SOLUCIÓN 1: hideWhenFixedRanges funcional - Oculta VolumeProfile cuando hay Fixed Ranges activos

import { drawTips } from './overlayHover.js';
import VolumeProfileIndicator from "./VolumeProfileIndicator";
import VolumeIndicator from "./VolumeIndicator";
import CVDIndicator from "./CVDIndicator";
import VolumeProfileFixedRangeIndicator, { VP_FIXED_ROWS } from "./VolumeProfileFixedRangeIndicator";
import { candleItemId } from "./analysisLevels.js";
import RangeDetectionIndicator from "./RangeDetectionIndicator";
import SwingBasedRangeDetector from "./SwingBasedRangeDetector";
import ATRBasedRangeDetector from "./ATRBasedRangeDetector";
import RejectionPatternIndicator from "./RejectionPatternIndicator";
import SupportResistanceIndicator from "./SupportResistanceIndicator";
import SupportResistance2Indicator from "./SupportResistance2Indicator";
import OpenInterestIndicator from "./OpenInterestIndicator";
import VWAPIndicator from "./VWAPIndicator";
import DoubleTopBottomIndicator from "./DoubleTopBottomIndicator";
import SwingDetectorIndicator from "./SwingDetectorIndicator"; // 🎯 Swing High/Low
import OIVolumeConfluenceIndicator from "./OIVolumeConfluenceIndicator"; // 🎯 OI-Volume Confluence
import OIContextIndicator from "./OIContextIndicator.js"; // Contexto OI: respaldo y liquidaciones (04/12)
import OrderFlowIndicator from "./OrderFlowIndicator"; // 🎯 Order Flow (Footprints)
import FVGIndicator from "./FVGIndicator";
import EMAIndicator from "./EMAIndicator";
import { volumeNodes } from "../volumeNodes.js";
import HorizontalRangesIndicator from "./HorizontalRangesIndicator";
import VolumeProfilePeriodicIndicator from "./VolumeProfilePeriodicIndicator";
import ResponseVolumeIndicator from "./ResponseVolumeIndicator";
import VPAIndicator from "./VPAIndicator.js"; // Lector VPA de Coulling (21/11)
import LiquidationsIndicator from "./LiquidationsIndicator";
import OrderFlowElementsIndicator from "./OrderFlowElementsIndicator";
import LiquidityMapIndicator from "./LiquidityMapIndicator"; // Mapa de liquidez del libro grabado (solo la suite)
import SustainedLevelsIndicator from "./SustainedLevelsIndicator"; // Niveles de liquidez sostenida (solo la suite)
import HyperliquidLiqIndicator from "./HyperliquidLiqIndicator"; // Liquidaciones pendientes de las ballenas de Hyperliquid (solo la suite)
import ZoneDefenseIndicator from "./ZoneDefenseIndicator"; // Defensa de las zonas dibujadas (solo la suite)
import { WilliamsHub } from "./williams.js"; // Bill Williams (20/11): un cálculo compartido por sus ocho indicadores
import {
  ACIndicator, AlligatorIndicator, AOIndicator, FractalsIndicator, GatorIndicator, MFIIndicator, WilliamsZonesIndicator, WiseMenIndicator
} from "./WilliamsIndicators.js";
import SMCIndicator from "./SMCIndicator.js"; // Estructura SMC con reglas propias (20/11)
import { SessionProfiles } from "./sessionProfile.js";
import { MIN_PANEL_HEIGHT, clearPanelLayout, movePanel, orderPanels, panelLayout, savePanelLayout } from "./panelLayout.js";

// El OI acumulado de la cocina: el cambio desde la vela de hace tantas (las últimas 1,000). El mismo de kitchen_page.OI_BACK
const KITCHEN_OI_BACK = 999;


class IndicatorManager {
  constructor(symbol, interval, days = 30) {
    this.symbol = symbol;
    this.interval = interval;
    this.days = days;
    this.indicators = [];
    this.heightScale = 1.0;
    this.panelLayout = panelLayout(symbol);
    this.fixedRangeProfiles = [];
    this.fixedRangeIndicators = []; // ✅ Instancias de fixed ranges

    // 🎯 NUEVO: Range Detection System
    this.rangeDetector = null;       // Detector de rangos (solo si está habilitado)
    this.autoRangeProfiles = [];     // Rangos auto-detectados

    // 📊 NUEVO: Support & Resistance Indicator
    this.supportResistanceIndicator = null; // Indicador de S/R (solo si está habilitado)

    // 📊 NUEVO: Support & Resistance v2 (Swing Points Based)
    this.supportResistance2Indicator = null;

    // 📊 NUEVO: Open Interest Indicator
    this.openInterestIndicator = null; // Indicador de Open Interest (solo si está habilitado)


    console.log(`[${this.symbol}] 🔧 IndicatorManager: Inicializando con ${days} días @ ${interval}`);
  }

  async initialize(backtestingMode = false, simulationStartTime = null) {
    // 🎯 Guardar modo backtesting para usarlo en otros métodos
    this.backtestingMode = backtestingMode;
    this.simulationStartTime = simulationStartTime; // 🎯 NUEVO: Fecha de inicio de la simulación
    this.allCandles = null; // 🎯 NUEVO: Almacenar referencia a todas las velas para precálculo

    // Crear el indicador de S/R
    this.supportResistanceIndicator = new SupportResistanceIndicator(this.symbol, this.interval, this.days);
    this.supportResistanceIndicator.localOnly = backtestingMode;

    // Crear el indicador de S/R v2 (Swing Points Based)
    this.supportResistance2Indicator = new SupportResistance2Indicator(this.symbol, this.interval, this.days);

    // Crear el indicador de Open Interest
    this.openInterestIndicator = new OpenInterestIndicator(this.symbol, this.interval, this.days);
    this.openInterestIndicator.requestRedraw = () => this.requestRedraw?.();


    // 🎯 Crear indicador de OI-Volume Confluence
    const volumeIndicator = new VolumeIndicator(this.symbol, this.interval, this.days);
    const confluenceIndicator = new OIVolumeConfluenceIndicator(this.symbol, this.interval, this.days);

    // Inyectar referencias de Volume y OI al indicador de confluencia
    confluenceIndicator.setIndicators(volumeIndicator, this.openInterestIndicator);

    // 🎯 Crear indicador de Order Flow con fecha de inicio de simulación
    this.orderFlowIndicator = new OrderFlowIndicator(this.symbol, this.interval, this.days, backtestingMode, simulationStartTime);
    this.fvgIndicator = new FVGIndicator(this.symbol, this.interval, this.days);
    this.emaIndicator = new EMAIndicator(this.symbol, this.interval, this.days);
    this.horizontalRangesIndicator = new HorizontalRangesIndicator(this.symbol, this.interval, this.days);
    const sessionProfiles = new SessionProfiles(this.symbol);
    this.vpPeriodicIndicator = new VolumeProfilePeriodicIndicator(this.symbol, this.interval, this.days, sessionProfiles);
    this.responseVolumeIndicator = new ResponseVolumeIndicator(this.symbol, this.interval, this.days);
    this.vpaIndicator = new VPAIndicator(this.symbol, this.interval, this.days);
    this.liquidationsIndicator = new LiquidationsIndicator(this.symbol, this.interval, this.days);
    this.liquidationsIndicator.requestRedraw = () => this.requestRedraw?.();
    this.ofElementsIndicator = new OrderFlowElementsIndicator(this.symbol, this.interval, this.days);
    const doubleTopBottomIndicator = new DoubleTopBottomIndicator(this.symbol, this.interval, this.days, { backtestingMode });
    doubleTopBottomIndicator.requestRedraw = () => this.requestRedraw?.();
    volumeIndicator.setDeltaSource(this.orderFlowIndicator);
    // Contexto OI (04/12/2026): lee el OI, el volumen y los footprints de los indicadores que ya hay
    this.oiContextIndicator = new OIContextIndicator(this.symbol, this.interval, this.days);
    this.oiContextIndicator.setSources(volumeIndicator, this.openInterestIndicator, this.orderFlowIndicator);
    // Mapa de liquidez (13/11): lo enciende la pestaña "Mapa" de la suite; se dibuja detrás de las velas
    this.liquidityMapIndicator = new LiquidityMapIndicator(this.symbol, this.interval, this.days);
    this.liquidityMapIndicator.requestRedraw = () => this.requestRedraw?.();
    this.sustainedLevelsIndicator = new SustainedLevelsIndicator(this.symbol, this.interval, this.days);
    this.sustainedLevelsIndicator.requestRedraw = () => this.requestRedraw?.();
    this.zoneDefenseIndicator = new ZoneDefenseIndicator(this.symbol, this.interval, this.days);
    this.zoneDefenseIndicator.requestRedraw = () => this.requestRedraw?.();
    // Liquidaciones Hyperliquid (21/11): lo enciende el gráfico principal de la suite; App 1 no tiene esos datos
    this.hyperliquidLiqIndicator = new HyperliquidLiqIndicator(this.symbol, this.interval, this.days);
    this.hyperliquidLiqIndicator.requestRedraw = () => this.requestRedraw?.();
    this.oiContextIndicator.setZoneSources(this.liquidationsIndicator, this.hyperliquidLiqIndicator);
    // Bill Williams (20/11): los ocho leen un solo cálculo de la ventana a la vista
    this.williamsHub = new WilliamsHub(this.symbol, this.interval);
    const hub = this.williamsHub;
    this.williamsIndicators = {
      zones: new WilliamsZonesIndicator(this.symbol, this.interval, this.days, hub, () => !!this.orderFlowIndicator?.enabled),
      alligator: new AlligatorIndicator(this.symbol, this.interval, this.days, hub),
      fractals: new FractalsIndicator(this.symbol, this.interval, this.days, hub),
      wise: new WiseMenIndicator(this.symbol, this.interval, this.days, hub),
      ao: new AOIndicator(this.symbol, this.interval, this.days, hub),
      ac: new ACIndicator(this.symbol, this.interval, this.days, hub),
      gator: new GatorIndicator(this.symbol, this.interval, this.days, hub),
      mfi: new MFIIndicator(this.symbol, this.interval, this.days, hub)
    };
    this.smcIndicator = new SMCIndicator(this.symbol, this.interval, this.days);

    this.indicators = [
      this.williamsIndicators.zones, // Repinta las velas: antes que cualquier otro dibujo encima de ellas
      this.liquidityMapIndicator, // Su dibujo es el fondo (renderBackground), antes de las velas
      this.sustainedLevelsIndicator, // También de fondo, encima del mapa y debajo de las velas
      this.zoneDefenseIndicator, // Marcas de las visitas a tus zonas, encima de las velas
      this.liquidationsIndicator, // Primero: sus franjas quedan debajo de los demás dibujos
      this.hyperliquidLiqIndicator, // Franjas como las de Liquidaciones, también debajo de los demás dibujos
      this.horizontalRangesIndicator, // Cajas de rango horizontal, debajo de los elementos, perfiles y footprints
      this.smcIndicator, // Estructura SMC: order blocks, rupturas, iguales y rango
      this.ofElementsIndicator, // Franjas y marcas de order flow, debajo de los perfiles y footprints
      new VolumeProfileIndicator(this.symbol, this.interval, this.days),
      volumeIndicator,
      new CVDIndicator(this.symbol, this.interval, this.days),
      this.openInterestIndicator,
      confluenceIndicator, // 🎯 OI-Volume Confluence
      this.oiContextIndicator, // Contexto OI: panel de confluencia e histograma, tarjeta y liquidaciones
      new RejectionPatternIndicator(this.symbol, this.interval, this.days, backtestingMode),
      doubleTopBottomIndicator,
      this.supportResistanceIndicator,
      this.supportResistance2Indicator,
      new VWAPIndicator(this.symbol, this.interval, this.days, { backtestingMode }),
      new SwingDetectorIndicator(this.symbol, this.interval, this.days), // 🎯 Swing High/Low
      this.orderFlowIndicator, // 🎯 Order Flow (Footprints)
      this.fvgIndicator,
      this.emaIndicator,
      this.vpPeriodicIndicator,
      this.responseVolumeIndicator,
      this.vpaIndicator,
      this.williamsIndicators.alligator,
      this.williamsIndicators.fractals,
      this.williamsIndicators.wise,
      this.williamsIndicators.ao,
      this.williamsIndicators.ac,
      this.williamsIndicators.gator,
      this.williamsIndicators.mfi
    ];

    // Habilitar el indicador de patrones por defecto
    const patternIndicator = this.indicators.find(ind => ind.name === "Rejection Patterns");
    if (patternIndicator) {
      patternIndicator.enabled = true;
      patternIndicator.setShowMode('all'); // Mostrar todos los patrones por defecto
      patternIndicator.getRangeProfile = (rangeId) => this.fixedRangeIndicators.find(item => item.rangeId === rangeId)?.profile;
    }

    // 🎯 Conectar SwingDetector con VWAPIndicator para el filtro VWAP
    const swingDetector = this.indicators.find(ind => ind.name === "Swing Detector");
    const vwapIndicator = this.indicators.find(ind => ind.name === "VWAP");
    if (swingDetector && vwapIndicator) {
      swingDetector.setVWAPIndicator(vwapIndicator);
    }
    // Si el gráfico ya avisó si está a la vista (01/12/2026), los indicadores recién armados lo saben
    if (this.liveActive !== undefined) this.setLiveActive(this.liveActive);
    if (swingDetector) {
      // Los rectángulos del gráfico marcan dónde actúa su filtro VWAP. Los que definen un VP Fixed no cuentan
      swingDetector.setDrawingManager(() => this.getDrawingManager?.());
      swingDetector.getProfileRectIds = () => new Set(this.getFixedRangeProfiles().map(profile => profile.sourceRectId).filter(Boolean));
    }

    // 🎯 OPTIMIZACIÓN: NO cargar datos de indicadores pesados aquí
    // updateIndicatorStates() se llamará después con los estados reales
    // y solo cargará los indicadores que realmente están habilitados
    //
    // Solo cargamos Volume Profile porque es crítico para la visualización inicial
    await Promise.all(
      this.indicators.map(ind => {
        // Volume Profile siempre se carga (es parte esencial del chart)
        if (ind.name === "Volume Profile") {
          console.log(`[${this.symbol}] Fetching data for ${ind.name} (siempre requerido)`);
          return ind.fetchData();
        }
        // Open Interest: solo si ya tiene datos precargados
        if (ind.name === "Open Interest" && ind._dataPreloaded) {
          console.log(`[${this.symbol}] Fetching data for ${ind.name} (datos precargados)`);
          return ind.fetchData();
        }
        // Los demás indicadores se cargarán on-demand en updateIndicatorStates()
        console.log(`[${this.symbol}] ⏳ Deferring load for ${ind.name} (lazy loading)`);
        return Promise.resolve();
      })
    );

    this.loadFixedRangeProfilesFromStorage();
    this.syncFixedRangeIndicators(); // ✅ Sincronizar instancias

    // 🎯 NUEVO: Cargar configuración de Range Detection
    this.loadRangeDetectionConfig();
  }

  // ✅ NUEVO: Sincroniza instancias de fixed range indicators con los datos
   syncFixedRangeIndicators() {
    // Limpiar instancias anteriores
    this.fixedRangeIndicators = [];
    
    // ✅ CORREGIDO: Filtrar solo perfiles del símbolo actual
    const profilesForThisSymbol = this.fixedRangeProfiles.filter(
      p => p.symbol === this.symbol
    );
    
    // Crear instancia para cada perfil del símbolo actual
    profilesForThisSymbol.forEach(profileData => {
      const indicator = new VolumeProfileFixedRangeIndicator(
        this.symbol,
        this.interval,
        profileData.rangeId
      );
      indicator.loadFromData(profileData);
      // 🎯 NUEVO: Restaurar rangeLabel si existe
      if (profileData.rangeLabel) {
        indicator.rangeLabel = profileData.rangeLabel;
      }
      this.fixedRangeIndicators.push(indicator);
    });
    
    console.log(`[${this.symbol}] 🔄 Sincronizadas ${this.fixedRangeIndicators.length} instancias de Fixed Ranges`);
  }


  /**
   * 🎯 NUEVO: Precalcular TODOS los indicadores con velas completas (modo backtesting)
   * @param {Array} candles - Todas las velas históricas del timeframe
   * @param {number} playbackStartTime - Timestamp de inicio del playback (para evitar sesgo de supervivencia)
   */
  async precalculateAllIndicators(candles, playbackStartTime = null) {
    if (!candles || candles.length === 0) {
      console.warn(`[${this.symbol}] No candles provided for precalculation`);
      return;
    }

    // 🎯 NUEVO: Guardar referencia a las velas para uso posterior (activación dinámica)
    this.allCandles = candles;

    const startTime = Date.now();
    console.log(`[${this.symbol}] 🚀 PRECALCULANDO todos los indicadores con ${candles.length} velas...`);
    if (playbackStartTime) {
      console.log(`[${this.symbol}] 📅 playbackStartTime: ${new Date(playbackStartTime).toISOString()}`);
    }

    try {
      const tasks = [];

      for (const indicator of this.indicators) {
        if (!indicator.enabled) {
          console.log(`[${this.symbol}] ⏭️  Saltando ${indicator.name} (deshabilitado)`);
          continue;
        }

        // DTB: usa precalculateWithCandles con playbackStartTime
        if (indicator.name === "Double Top/Bottom") {
          if (indicator.precalculateWithCandles) {
            console.log(`[${this.symbol}] 🔍 Precalculando ${indicator.name}...`);
            tasks.push(indicator.precalculateWithCandles(candles, playbackStartTime));
          }
        }
        // S&R: inicializar playback time para evitar sesgo de supervivencia
        if (indicator.name === "Support & Resistance" && playbackStartTime) {
          if (indicator.updatePlaybackDate) {
            console.log(`[${this.symbol}] 🎯 Inicializando S&R playbackTime: ${new Date(playbackStartTime).toISOString()}`);
            indicator.updatePlaybackDate(playbackStartTime);
          }
        }
      }

      // Esperar a que todos los precálculos terminen
      await Promise.all(tasks);

      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      console.log(`[${this.symbol}] ✅ PRECÁLCULO COMPLETADO en ${duration}s`);
      console.log(`[${this.symbol}] 📊 Indicadores listos para playback`);

    } catch (error) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      console.error(`[${this.symbol}] ❌ Error en precálculo después de ${duration}s:`, error);
      throw error;
    }
  }

  // ✅ SIMPLIFICADO: refresh solo para Volume Profile y Open Interest
  async refresh() {
    const startTime = Date.now();
    console.log(`[${this.symbol}] 🔄 Refrescando indicadores...`);

    try {
      await Promise.all(
        this.indicators.map(async (indicator) => {
          if (indicator.enabled && (indicator.name === "Volume Profile" || indicator.name === "Open Interest")) {
            await indicator.fetchData();
          }
        })
      );

      const duration = Date.now() - startTime;
      console.log(`[${this.symbol}] ✅ IndicatorManager: Refresh completado en ${duration}ms`);
    } catch (error) {
      console.error(`[${this.symbol}] ❌ Error en refresh:`, error);
    }
  }

  toggleIndicator(name, enabled) {
    const indicator = this.indicators.find(ind => ind.name === name);
    if (indicator) {
      indicator.setEnabled(enabled);
    }
  }

  /**
   * 🎯 NUEVO: Actualiza estados de indicadores SIN recrear el IndicatorManager
   * @param {Object} indicatorStates - Objeto con estados {indicatorName: true/false}
   * @param {boolean} backtestingMode - Si está en modo backtesting
   * @param {Array} candles - Velas del marco, para los indicadores que se calculan al activarse
   */
  async updateIndicatorStates(indicatorStates, backtestingMode = false, candles = null) {
    console.log(`[${this.symbol}] 🔄 Actualizando estados de indicadores:`, JSON.stringify(indicatorStates));

    if (candles?.length > 0) this.allCandles = candles;

    const promises = [];

    // 🎯 Indicadores que requieren datos del backend
    const backendIndicators = ["VWAP", "Open Interest", "Double Top/Bottom", "Support & Resistance", "Rejection Patterns", "Order Flow"];

    for (const indicator of this.indicators) {
      const shouldBeEnabled = indicatorStates[indicator.name] || false;
      const wasEnabled = indicator.enabled;

      // 🔍 DEBUG: Log para S&R específicamente
      if (indicator.name === "Support & Resistance") {
        console.log(`[${this.symbol}] 📊 S&R State Check: shouldBeEnabled=${shouldBeEnabled}, wasEnabled=${wasEnabled}, hasData=${(indicator.resistances?.length || 0) + (indicator.supports?.length || 0)}`);
      }

      // 🔍 DEBUG: Log para Open Interest específicamente
      if (indicator.name === "Open Interest") {
        console.log(`%c[${this.symbol}] 📊 OI State Check`, 'background: #FF9800; color: white; font-weight: bold; padding: 4px;', {
          shouldBeEnabled,
          wasEnabled,
          hasDataMap: !!indicator.dataMap,
          dataMapSize: indicator.dataMap?.size || 0,
          dataLength: indicator.data?.length || 0,
          isBackendIndicator: backendIndicators.includes(indicator.name)
        });
      }

      if (shouldBeEnabled && !wasEnabled) {
        // 🎯 Indicador se está ACTIVANDO
        console.log(`[${this.symbol}] ✅ Activando ${indicator.name}`);
        indicator.setEnabled(true);

        // 🎯 NUEVO: En modo backtesting, usar precalculateWithCandles para DTB
        if (backtestingMode && indicator.name === "Double Top/Bottom") {
          if (this.allCandles && this.allCandles.length > 0 && indicator.precalculateWithCandles) {
            console.log(`[${this.symbol}] 🔍 Precalculando ${indicator.name} (activación dinámica en backtesting) con ${this.allCandles.length} velas`);
            promises.push(indicator.precalculateWithCandles(this.allCandles));
          } else {
            console.warn(`[${this.symbol}] ⚠️ No hay velas disponibles para precalcular ${indicator.name}`);
          }
        }
        // 🎯 CRÍTICO: Si es VWAP u otro indicador que requiere datos del backend
        else if (backendIndicators.includes(indicator.name)) {
          // En modo normal o para otros indicadores, llamar fetchData()
          console.log(`[${this.symbol}] 🌐 Cargando datos para ${indicator.name} (activación dinámica)`);
          promises.push(indicator.fetchData());
        }
      } else if (!shouldBeEnabled && wasEnabled) {
        // 🎯 Indicador se está DESACTIVANDO
        console.log(`[${this.symbol}] ❌ Desactivando ${indicator.name}`);
        indicator.setEnabled(false);
      } else if (shouldBeEnabled && wasEnabled) {
        // 🎯 FIX v2: Si ya estaba habilitado pero no tiene datos, intentar cargar
        // Esto soluciona el caso donde el indicador tiene enabled=true por defecto
        // pero el fetch inicial no se ejecutó (ahora usamos lazy loading)
        if (backendIndicators.includes(indicator.name)) {
          // S&R: verificar si tiene datos
          if (indicator.name === "Support & Resistance") {
            if ((!indicator.resistances || indicator.resistances.length === 0) &&
                (!indicator.supports || indicator.supports.length === 0)) {
              console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
              promises.push(indicator.fetchData());
            }
          }
          // VWAP: verificar si tiene datos
          else if (indicator.name === "VWAP") {
            if (!indicator.vwapData || Object.keys(indicator.vwapData || {}).length === 0) {
              console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
              promises.push(indicator.fetchData());
            }
          }
          // DTB: verificar si tiene patrones (en modo NO backtesting)
          else if (indicator.name === "Double Top/Bottom" && !backtestingMode) {
            if (!indicator.patterns || indicator.patterns.length === 0) {
              console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
              promises.push(indicator.fetchData());
            }
          }
          // DTB en backtesting: una sesión restaurada lo trae activo sin haberlo calculado
          else if (indicator.name === "Double Top/Bottom") {
            if (!indicator.candlesSentToBackend && !indicator.loading && this.allCandles?.length > 0) {
              promises.push(indicator.precalculateWithCandles(this.allCandles));
            }
          }
          // Rejection Patterns: verificar si tiene patrones
          else if (indicator.name === "Rejection Patterns") {
            if (!indicator.patterns || indicator.patterns.length === 0) {
              console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
              promises.push(indicator.fetchData());
            }
          }
          // Open Interest: verificar si tiene datos
          else if (indicator.name === "Open Interest") {
            const hasData = indicator.dataMap && indicator.dataMap.size > 0 && indicator.data.length > 0;
            console.log(`%c[${this.symbol}] 🔍 OI Data Validation`, 'background: #FF9800; color: white; padding: 4px;', {
              hasDataMap: !!indicator.dataMap,
              dataMapSize: indicator.dataMap?.size || 0,
              dataLength: indicator.data?.length || 0,
              hasData,
              willReload: !hasData
            });

            if (!hasData) {
              console.log(`%c[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`, 'background: #F44336; color: white; font-weight: bold; padding: 4px;');
              promises.push(indicator.fetchData());
            }
          }
          // Order Flow: verificar si tiene datos
          else if (indicator.name === "Order Flow") {
            const hasData = indicator.footprints && indicator.footprints.length > 0;
            if (!hasData) {
              console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
              promises.push(indicator.fetchData());
            }
          }
        }
      }
    }

    // Esperar a que todos los fetchData() o precalculateWithCandles() terminen
    await Promise.all(promises);
    console.log(`[${this.symbol}] ✅ Estados actualizados correctamente`);
  }

  async applyConfig(name, config, candles = null, playbackStartTime = null) {
    const indicator = this.indicators.find(ind => ind.name === name);
    if (indicator && indicator.applyConfig) {
      // Una altura escrita en el modal reemplaza la que se arrastró en el gráfico
      if (config?.height !== undefined && config.height !== indicator.height) {
        delete this.panelLayout.heights[name];
        this.savePanels();
      }
      // 🎯 Si se proporcionan velas, usarlas y actualizarlas en allCandles
      if (candles && candles.length > 0) {
        this.allCandles = candles;
      }
      // 🎯 CRÍTICO: Pasar velas al indicador para permitir precálculo al habilitar
      // Si es DTB, también pasar playbackStartTime para evitar sesgo de supervivencia
      if (name === "Double Top/Bottom" && playbackStartTime) {
        await indicator.applyConfig(config, candles || this.allCandles, playbackStartTime);
      } else {
        await indicator.applyConfig(config, candles || this.allCandles);
      }
    }
  }

  /**
   * 🎯 NUEVO: Actualizar fecha de playback para indicadores con chunks (DTB)
   * @param {number} timestamp - Timestamp actual del playback
   */
  async updateDTBPlaybackDate(timestamp) {
    const dtbIndicator = this.indicators.find(ind => ind.name === "Double Top/Bottom");
    if (dtbIndicator && dtbIndicator.updatePlaybackDate) await dtbIndicator.updatePlaybackDate(timestamp);
  }

  /**
   * 🎯 Actualizar fecha de playback para Swing Detector
   * @param {number} timestamp - Timestamp actual del playback
   */
  updateSwingPlaybackTime(timestamp) {
    const swingIndicator = this.indicators.find(ind => ind.name === "Swing Detector");
    if (swingIndicator && swingIndicator.updatePlaybackTime) {
      swingIndicator.updatePlaybackTime(timestamp);
    }
  }

  /**
   * 🎯 Actualizar fecha de playback para Support & Resistance
   * @param {number} timestamp - Timestamp actual del playback
   */
  updateSRPlaybackTime(timestamp) {
    const srIndicator = this.indicators.find(ind => ind.name === "Support & Resistance");
    if (srIndicator && srIndicator.updatePlaybackDate) {
      srIndicator.updatePlaybackDate(timestamp);
    }
  }

  /**
   * 🎯 Actualizar fecha de playback para TODOS los indicadores que lo soporten
   * @param {number} timestamp - Timestamp actual del playback
   */
  async updateAllPlaybackTime(timestamp) {
    // DTB (async)
    const dtbIndicator = this.indicators.find(ind => ind.name === "Double Top/Bottom");
    if (dtbIndicator && dtbIndicator.updatePlaybackDate) {
      await dtbIndicator.updatePlaybackDate(timestamp);
    }

    // Swing Detector
    const swingIndicator = this.indicators.find(ind => ind.name === "Swing Detector");
    if (swingIndicator && swingIndicator.updatePlaybackTime) {
      swingIndicator.updatePlaybackTime(timestamp);
    }

    // Support & Resistance
    const srIndicator = this.indicators.find(ind => ind.name === "Support & Resistance");
    if (srIndicator && srIndicator.updatePlaybackDate) {
      srIndicator.updatePlaybackDate(timestamp);
    }
  }

  getIndicatorConfig(name) {
    const indicator = this.indicators.find(ind => ind.name === name);
    if (indicator && indicator.getConfig) {
      return indicator.getConfig();
    }
    return null;
  }

  setIndicatorMode(name, mode) {
    const indicator = this.indicators.find(ind => ind.name === name);
    if (indicator && indicator.setMode) {
      indicator.setMode(mode);
    }
  }

  setFixedRange(name, start, end) {
    const indicator = this.indicators.find(ind => ind.name === name);
    if (indicator && indicator.setFixedRange) {
      indicator.setFixedRange(start, end);
    }
  }

  // Altura pedida para un panel: la que eligió el usuario o la de fábrica
  getRequestedHeight(indicator) {
    const height = indicator.getHeight();
    return height > 0 ? this.panelLayout.heights[indicator.name] ?? height : 0;
  }

  getTotalHeight() {
    return this.indicators.reduce((sum, ind) => sum + this.getRequestedHeight(ind), 0);
  }

  setHeightScale(scale) {
    this.heightScale = scale;
  }

  // Altura de un panel con la escala actual, sin bajar de lo legible
  getPanelHeight(indicator) {
    const height = this.getRequestedHeight(indicator);
    if (height <= 0) return 0;
    return Math.max(Math.min(height, MIN_PANEL_HEIGHT), Math.floor(height * this.heightScale));
  }

  getScaledHeight() {
    return this.indicators.reduce((sum, indicator) => sum + this.getPanelHeight(indicator), 0);
  }

  // Ancho del cuerpo de cada vela a la vista (21/11): hoy solo el Lector VPA, con «Velas con ancho por volumen».
  // Un arreglo con una parte del lugar de cada vela (o null para el ancho de siempre), o null si nadie lo pide
  candleWidthFactors(visibleCandles, knownCandles) {
    for (const indicator of this.indicators) {
      if (!indicator.enabled || typeof indicator.candleWidths !== 'function') continue;
      try {
        const widths = indicator.candleWidths(visibleCandles, knownCandles);
        if (widths) return widths;
      } catch (error) {
        console.error(`[${this.symbol}] Error en el ancho de las velas de ${indicator.name}:`, error);
      }
    }
    return null;
  }

  // Detrás de las velas (13/11): lo que un indicador dibuja como fondo. Hoy solo el mapa de liquidez de la suite
  hasBackgrounds() {
    return this.indicators.some(indicator => indicator.enabled && typeof indicator.renderBackground === 'function');
  }

  renderBackgrounds(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    for (const indicator of this.indicators) {
      if (!indicator.enabled || typeof indicator.renderBackground !== 'function') continue;
      try {
        indicator.renderBackground(ctx, bounds, visibleCandles, allCandles, priceContext);
      } catch (error) {
        console.error(`[${this.symbol}] Error en el fondo de ${indicator.name}:`, error);
      }
    }
  }

  renderOverlays(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    // 🔍 DEBUG: Log de indicadores con renderOverlay
    const overlayIndicators = this.indicators.filter(i => i.renderOverlay);
    if (!this._overlayLogged) {
      console.log(`[${this.symbol}] 🎯 renderOverlays - Indicadores con overlay:`,
        overlayIndicators.map(i => `${i.name}(enabled=${i.enabled})`).join(', ')
      );
      const srInd = this.indicators.find(i => i.name === "Support & Resistance");
      if (srInd) {
        console.log(`[${this.symbol}] 📊 S&R Status: enabled=${srInd.enabled}, resistances=${srInd.resistances?.length || 0}, supports=${srInd.supports?.length || 0}`);
      }
      // 🔍 DEBUG: S&R v2
      const sr2Ind = this.indicators.find(i => i.name === "S&R v2");
      if (sr2Ind) {
        console.log(`[${this.symbol}] 📊 S&R v2 Status: enabled=${sr2Ind.enabled}, resistances=${sr2Ind.resistances?.length || 0}, supports=${sr2Ind.supports?.length || 0}`);
      }
      this._overlayLogged = true;
    }

    // ✅ SOLUCIÓN 1: Verificar si hay Fixed Range Profiles activos para este símbolo
    const activeFixedRanges = this.fixedRangeIndicators.filter(
      ind => ind.enabled && ind.symbol === this.symbol
    );
    const hasActiveFixedRanges = activeFixedRanges.length > 0;

    // Renderizar indicadores normales (Volume Profile dinámico)
    this.indicators.forEach(indicator => {
      if (indicator.renderOverlay && indicator.enabled) {
        // ✅ SOLUCIÓN 1: Si es Volume Profile y debe ocultarse cuando hay Fixed Ranges activos
        if (indicator.name === "Volume Profile") {
          // No renderizar el Volume Profile dinámico
          if (indicator.hideWhenFixedRanges && hasActiveFixedRanges) return;
        }

        // Renderizar el indicador normalmente
        indicator.renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext);
      }
    });

    // ✅ NUEVO: Renderizar Fixed Range Profiles (SÍNCRONO) con contexto de precio
    this.renderFixedRangeProfiles(ctx, bounds, visibleCandles, allCandles, priceContext);

    // Los globos de detalle (al pasar el mouse por una ficha o una marca), encima de todo
    drawTips(ctx, bounds, priceContext);
  }

  // ✅ NUEVO: Método SÍNCRONO para renderizar Fixed Range Profiles
  renderFixedRangeProfiles(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    if (!this.fixedRangeIndicators || this.fixedRangeIndicators.length === 0) return;

    // 🎯 NUEVO: Verificar si se deben mostrar rangos de otros timeframes
    const showOtherTimeframes = this.rangeDetector?.config.showOtherTimeframes || false;

    // Filtrar rangos según símbolo, enabled, y timeframe
    this.rangesAhead = new Set();
    const activeIndicators = this.fixedRangeIndicators.filter(indicator => {
      if (!indicator.enabled || indicator.symbol !== this.symbol) {
        return false;
      }

      // Obtener el perfil correspondiente para verificar el interval
      const profile = this.fixedRangeProfiles.find(p => p.rangeId === indicator.rangeId);

      // Si no es auto-detectado (rangos manuales), siempre mostrar
      if (!profile || !profile.isAutoDetected) {
        return true;
      }

      // Un rango que termina después de la hora simulada viene de un análisis con velas posteriores
      if (priceContext?.knownCandles && profile.endTimestamp > priceContext.knownUntil) {
        this.rangesAhead.add(indicator);
        return false;
      }

      // Si es auto-detectado, verificar timeframe
      if (showOtherTimeframes) {
        return true; // Mostrar todos los timeframes
      } else {
        return profile.interval === this.interval; // Solo mostrar del timeframe actual
      }
    });

    this.rangesShown = new Set(activeIndicators);   // Los que se dibujan en este cuadro (ver getFixedRangeLevels)

    // Renderizar cada uno con el contexto de precio (incluye verticalZoom)
    activeIndicators.forEach(indicator => {
      try {
        if (indicator.renderOverlay) {
          indicator.renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext);
        }
      } catch (error) {
        console.error(`[${this.symbol}] Error renderizando fixed range ${indicator.rangeId}:`, error);
      }
    });
  }

  /** Niveles a la vista que se pueden incluir en el análisis */
  getSelectableLevels() {
    const rangesActive = this.fixedRangeIndicators.some(item => item.enabled && item.symbol === this.symbol);
    return [...this.indicators, ...this.fixedRangeIndicators]
      .filter(indicator => indicator.enabled && indicator.selectableLevels && !this.rangesAhead?.has(indicator))
      .filter(indicator => !(indicator.hideWhenFixedRanges && rangesActive))
      .flatMap(indicator => indicator.selectableLevels())
      .concat(this.panelTargets());
  }

  /**
   * Los perfiles de rango fijo que se dibujaron en el último cuadro, con sus niveles como los tiene calculados el
   * indicador: en reproducción, solo con las velas ya ocurridas. Los pide la cocina de estrategias, que los ofrece como
   * zona (26/11/2026)
   */
  getFixedRangeLevels() {
    return this.fixedRangeIndicators
      .filter(indicator => this.rangesShown?.has(indicator) && indicator.profile?.poc && indicator.profile.valueArea)
      .map(indicator => ({
        id: indicator.rangeId, label: indicator.rangeLabel || '', start: indicator.startTimestamp, end: indicator.endTimestamp,
        poc: indicator.profile.poc.price, vah: indicator.profile.valueArea.vahPrice, val: indicator.profile.valueArea.valPrice,
        real: !!indicator.profile.isReal,
        // Sus clusters de volumen: las zonas de más volumen, dentro o fuera del área de valor (28/11)
        nodes: volumeNodes(indicator.profile.levels)
      }));
  }

  /**
   * La columna de cada vela en los paneles (delta de volumen, CVD, interés abierto, confluencia, Volumen de
   * Respuesta), con lo que el panel dice de ella. Entra como marca en la vela, a su cierre
   */
  panelTargets() {
    const offer = this._panelOffer;
    if (!offer?.visibleCandles?.length) return [];
    const candleWidth = offer.width / offer.visibleCandles.length;
    if (candleWidth < 3) return [];
    const targets = [];
    for (const { name, top, height } of offer.rects) {
      const indicator = this.indicators.find(item => item.name === name);
      if (!indicator?.enabled || !indicator.panelReadings) continue;
      let readings;
      try {
        readings = indicator.panelReadings(offer.visibleCandles);
      } catch {
        continue; // Un panel sin datos todavía no ofrece nada
      }
      offer.visibleCandles.forEach((candle, i) => {
        const kind = readings.get(candle.timestamp);
        if (!kind || candle.in_progress) return;
        const left = offer.x + i * candleWidth;
        targets.push({
          id: candleItemId(name, 'panel', candle.timestamp, null, this.interval),
          source: name, kind, price: candle.close, time: candle.timestamp, mark: true, panel: true,
          left, right: left + candleWidth, top: top + 18, bottom: top + height
        });
      });
    }
    return targets;
  }

  /** Paneles a la vista, en el orden elegido */
  getPanels() {
    const panels = this.indicators.filter(indicator => indicator.enabled && indicator.render && indicator.getHeight() > 0);
    const names = orderPanels(panels.map(panel => panel.name), this.panelLayout.order);
    return names.map(name => panels.find(panel => panel.name === name));
  }

  /** Lugar de cada panel, apilados desde top */
  getPanelRects(top) {
    let y = top;
    return this.getPanels().map(indicator => {
      const rect = { name: indicator.name, top: y, height: this.getPanelHeight(indicator), requested: this.getRequestedHeight(indicator) };
      y += rect.height;
      return rect;
    });
  }

  movePanel(name, step) {
    const names = this.indicators.map(indicator => indicator.name);
    const visible = this.getPanels().map(panel => panel.name);
    this.panelLayout.order = movePanel(this.panelLayout.order, names, visible, name, step);
    this.savePanels();
  }

  setPanelHeight(name, height) {
    this.panelLayout.heights[name] = height;
  }

  savePanels() {
    savePanelLayout(this.symbol);
  }

  resetPanels() {
    clearPanelLayout(this.symbol);
  }

  renderIndicators(ctx, bounds, visibleCandles) {
    // Dónde quedó cada panel en este cuadro, para ofrecer sus velas a "Incluir en el análisis"
    this._panelOffer = { x: bounds.x, width: bounds.width, rects: this.getPanelRects(bounds.y), visibleCandles };
    for (const { name, top, height } of this.getPanelRects(bounds.y)) {
      const indicator = this.indicators.find(item => item.name === name);
      indicator.render(ctx, { x: bounds.x, y: top, width: bounds.width, height }, visibleCandles);
    }
  }

  // ==================== FIXED RANGE PROFILES ====================

  createFixedRangeProfile(startTimestamp, endTimestamp, sourceRectId = null) {
    const rangeId = `range_${Date.now()}`;

    const newProfile = {
      rangeId: rangeId,
      symbol: this.symbol,
      startTimestamp: startTimestamp,
      endTimestamp: endTimestamp,
      sourceRectId: sourceRectId,
      enabled: true,
      rows: VP_FIXED_ROWS,
      rowsV2: true,
      valueAreaPercent: 70,
      histogramMaxWidth: 20,
      useGradient: true,
      baseColor: "#2196F3",
      valueAreaColor: "#FF9800",
      pocColor: "#F44336",
      vahValColor: "#9C27B0",
      rangeShadeColor: "#CCCCCC", 
      enableClusterDetection: true,
      clusterThreshold: 1.5,
      clusterColor: "#4CAF50"
    };
    
    this.fixedRangeProfiles.push(newProfile);
    
    // ✅ NUEVO: Crear instancia inmediatamente
    const indicator = new VolumeProfileFixedRangeIndicator(
      this.symbol,
      this.interval,
      rangeId
    );
    indicator.loadFromData(newProfile);
    this.fixedRangeIndicators.push(indicator);
    
    console.log(`[${this.symbol}] 📊 Fixed Range creado: ${rangeId}`, {
      start: new Date(startTimestamp).toISOString(),
      end: new Date(endTimestamp).toISOString()
    });
    
    return rangeId;
  }

  getFixedRangeProfiles() {
    return this.fixedRangeProfiles.filter(p => p.symbol === this.symbol);
  }

  deleteFixedRangeProfile(rangeId) {
    this.fixedRangeProfiles = this.fixedRangeProfiles.filter(p => p.rangeId !== rangeId);
    
    // ✅ NUEVO: Eliminar instancia también
    this.fixedRangeIndicators = this.fixedRangeIndicators.filter(
      ind => ind.rangeId !== rangeId
    );
    
    console.log(`[${this.symbol}] 🗑️ Fixed Range eliminado: ${rangeId}`);
  }

  toggleFixedRangeProfile(rangeId, enabled) {
    // Actualizar en datos
    const profile = this.fixedRangeProfiles.find(p => p.rangeId === rangeId);
    if (profile) {
      profile.enabled = enabled;
    }
    
    // ✅ NUEVO: Actualizar en instancia
    const indicator = this.fixedRangeIndicators.find(ind => ind.rangeId === rangeId);
    if (indicator) {
      indicator.enabled = enabled;
    }
    
    console.log(`[${this.symbol}] 🔄 Fixed Range ${enabled ? 'habilitado' : 'deshabilitado'}: ${rangeId}`);
  }

  updateFixedRangeConfig(rangeId, config) {
    // Actualizar en datos
    const profile = this.fixedRangeProfiles.find(p => p.rangeId === rangeId);
    if (profile) {
      Object.assign(profile, config);
    }
    
    // ✅ NUEVO: Actualizar en instancia
    const indicator = this.fixedRangeIndicators.find(ind => ind.rangeId === rangeId);
    if (indicator) {
      indicator.loadFromData(profile);
    }
    
    console.log(`[${this.symbol}] ⚙️ Fixed Range configurado: ${rangeId}`);
  }

  saveFixedRangeProfilesToStorage() {
    try {
      localStorage.setItem('fixedRangeProfiles', JSON.stringify(this.fixedRangeProfiles));
      console.log(`[${this.symbol}] 💾 Fixed Ranges guardados en localStorage`);
    } catch (error) {
      console.error('Error saving fixed range profiles:', error);
    }
  }

  loadFixedRangeProfilesFromStorage() {
    try {
      const stored = localStorage.getItem('fixedRangeProfiles');
      if (stored) {
        this.fixedRangeProfiles = JSON.parse(stored);
        const count = this.fixedRangeProfiles.filter(p => p.symbol === this.symbol).length;
        console.log(`[${this.symbol}] 📂 ${count} Fixed Ranges cargados desde localStorage`);
      }
    } catch (error) {
      console.error('Error loading fixed range profiles:', error);
      this.fixedRangeProfiles = [];
    }
  }

  // ✅ NUEVO: Método para verificar gaps y refrescar si es necesario
  // En vivo (01/12/2026): si el gráfico está a la vista. Los indicadores que se repiten solos (el VWAP) no piden nada
  // mientras está oculto, y al volver a verse se ponen al día
  setLiveActive(active) {
    this.liveActive = !!active;
    (this.indicators || []).forEach(indicator => {
      try {
        indicator.setLiveActive?.(this.liveActive);
      } catch {
        // sigue con los demás
      }
    });
  }

  checkAndRefreshIfNeeded(candles) {
    // Este método ya no es necesario porque los indicadores calculan en tiempo real
    // Se mantiene por compatibilidad pero no hace nada
    return;
  }

  // ==================== RANGE DETECTION SYSTEM ====================

  /**
   * Habilita el detector de rangos para este símbolo
   */
  enableRangeDetection(config = {}) {
    if (!this.rangeDetector) {
      // 🎯 Usar ATRBasedRangeDetector (inspirado en LuxAlgo)
      this.rangeDetector = new ATRBasedRangeDetector(this.symbol, this.interval, this.days);
      console.log(`[${this.symbol}] 🎯 Range Detection HABILITADO (ATR-Based)`);
    }

    if (Object.keys(config).length > 0) {
      this.rangeDetector.updateConfig(config);
    }

    this.rangeDetector.setEnabled(true);
    this.saveRangeDetectionConfig();
  }

  /**
   * Deshabilita el detector de rangos
   */
  disableRangeDetection() {
    if (this.rangeDetector) {
      this.rangeDetector.setEnabled(false);
      console.log(`[${this.symbol}] 🎯 Range Detection DESHABILITADO`);
    }
    this.saveRangeDetectionConfig();
  }

  /**
   * Verifica si el detector está habilitado para este símbolo
   */
  isRangeDetectionEnabled() {
    return this.rangeDetector && this.rangeDetector.enabled;
  }

  /**
   * Actualiza la configuración del detector
   */
  updateRangeDetectionConfig(config) {
    if (this.rangeDetector) {
      this.rangeDetector.updateConfig(config);
      this.saveRangeDetectionConfig();
    }
  }

  /**
   * Establece un rango de fechas para análisis
   */
  setRangeDetectionDateFilter(startDate, endDate) {
    if (this.rangeDetector) {
      this.rangeDetector.setDateFilter(startDate, endDate);
      console.log(`[${this.symbol}] 📅 Filtro de fecha aplicado: ${new Date(startDate).toISOString()} → ${new Date(endDate).toISOString()}`);
    }
  }

  /**
   * Limpia el filtro de fechas
   */
  clearRangeDetectionDateFilter() {
    if (this.rangeDetector) {
      this.rangeDetector.clearDateFilter();
      console.log(`[${this.symbol}] 📅 Filtro de fecha eliminado`);
    }
  }

  /**
   * Analiza las velas en busca de rangos de consolidación
   * @param {Array} allCandles - Todas las velas disponibles
   */
  analyzeRanges(allCandles) {
    console.log(`[${this.symbol}] 🎯 IndicatorManager.analyzeRanges() llamado con ${allCandles?.length || 0} velas`);

    if (!this.rangeDetector) {
      console.log(`[${this.symbol}] ❌ No hay rangeDetector`);
      return [];
    }

    if (!this.rangeDetector.enabled) {
      console.log(`[${this.symbol}] ❌ rangeDetector está deshabilitado`);
      return [];
    }

    console.log(`[${this.symbol}] ✅ Llamando a rangeDetector.analyze()...`);
    const detectedRanges = this.rangeDetector.analyze(allCandles);

    // Procesar rangos confirmados y crear/actualizar Fixed Ranges automáticamente
    const confirmedRanges = this.rangeDetector.getDetectedRanges();

    // Primero crear nuevos rangos
    confirmedRanges.forEach(range => {
      this.createAutoFixedRange(range);
    });

    // También actualizar rangos existentes que se hayan extendido
    const allConfirmedRanges = this.rangeDetector.getDetectedRanges();
    allConfirmedRanges.forEach(range => {
      if (range.profileCreated) {
        // Si ya tiene profile creado, verificar si necesita actualización
        this.createAutoFixedRange(range);
      }
    });

    // 🎯 NUEVO: Crear VP de tendencia entre rangos (si está habilitado)
    this.createTrendProfilesBetweenRanges();

    return detectedRanges;
  }

  /**
   * Crea o actualiza un Fixed Range automáticamente desde un rango detectado
   */
  createAutoFixedRange(range) {
    // Verificar si ya existe un Fixed Range para este rango
    const existingProfile = this.fixedRangeProfiles.find(
      p => p.rangeId === range.id && p.isAutoDetected
    );

    if (existingProfile) {
      // 🎯 ACTUALIZAR el rango existente si se extendió
      if (existingProfile.endTimestamp !== range.endTimestamp) {
        console.log(`[${this.symbol}] 🔄 Actualizando Volume Profile del rango ${range.id}: ${new Date(existingProfile.endTimestamp).toISOString()} → ${new Date(range.endTimestamp).toISOString()}`);

        existingProfile.endTimestamp = range.endTimestamp;
        existingProfile.startTimestamp = range.startTimestamp; // Podría cambiar también

        // Buscar el indicador asociado y actualizar
        const existingIndicator = this.fixedRangeIndicators.find(
          ind => ind.rangeId === range.id
        );

        if (existingIndicator) {
          existingIndicator.loadFromData(existingProfile);
          // Forzar recarga de datos con el nuevo rango
          existingIndicator.needsRefresh = true;
        }

        // Guardar cambios
        this.saveFixedRangeProfilesToStorage();
      }
      return; // Ya existe y fue actualizado
    }

    const rangeProfile = {
      rangeId: range.id,
      symbol: this.symbol,
      interval: this.interval,       // 🎯 NUEVO: Guardar el timeframe
      startTimestamp: range.startTimestamp,
      endTimestamp: range.endTimestamp,
      enabled: true,
      isAutoDetected: true,  // 🎯 FLAG especial para rangos auto-detectados
      detectionScore: range.score,
      detectionMetrics: range.metrics,

      // Configuración visual diferenciada (morado transparente)
      rows: VP_FIXED_ROWS,
      rowsV2: true,
      valueAreaPercent: 70,
      histogramMaxWidth: 25,
      useGradient: true,
      baseColor: "#9C27B0",          // Morado para auto-detectados
      valueAreaColor: "#BA68C8",     // Morado claro
      pocColor: "#7B1FA2",           // Morado oscuro
      vahValColor: "#AB47BC",
      rangeShadeColor: "#CE93D8",    // Morado muy claro para el sombreado
      enableClusterDetection: true,  // 🎯 Activar detección de clusters
      clusterThreshold: 1.5,
      clusterColor: "#E65100"        // 🎯 Naranja ligeramente oscuro para clusters
    };

    // 🎯 NUEVO: Asignar letra alfabética automáticamente
    const autoRanges = this.getAutoDetectedRanges();
    const rangeIndex = autoRanges.length; // El índice del nuevo rango
    const rangeLabel = this.indexToAlphaLabel(rangeIndex);
    rangeProfile.rangeLabel = rangeLabel;

    this.fixedRangeProfiles.push(rangeProfile);

    // Crear instancia del indicador
    const indicator = new VolumeProfileFixedRangeIndicator(
      this.symbol,
      this.interval,
      range.id
    );
    indicator.loadFromData(rangeProfile);
    indicator.rangeLabel = rangeLabel; // Asignar la etiqueta al indicador
    this.fixedRangeIndicators.push(indicator);

    // Marcar el rango como procesado
    this.rangeDetector.markRangeAsProcessed(range.id);

    // Guardar en localStorage
    this.saveFixedRangeProfilesToStorage();

    console.log(`[${this.symbol}] ✨ AUTO Fixed Range creado [${rangeLabel}]:`, {
      id: range.id,
      label: rangeLabel,
      start: new Date(range.startTimestamp).toISOString(),
      end: new Date(range.endTimestamp).toISOString(),
      type: range.type,
      duration: range.duration
    });
  }

  /**
   * 🎯 NUEVO: Crea VP entre rangos detectados (para tendencias)
   */
  createTrendProfilesBetweenRanges() {
    if (!this.rangeDetector || !this.rangeDetector.config.createTrendProfiles) {
      console.log(`[${this.symbol}] ⏭️ createTrendProfiles desactivado o no hay detector`);
      return; // No crear si la opción está desactivada
    }

    // Obtener rangos auto-detectados ordenados por timestamp
    const autoRanges = this.getAutoDetectedRanges()
      .filter(p => !p.isTrendProfile) // Excluir los VP de tendencia ya creados
      .sort((a, b) => a.startTimestamp - b.startTimestamp);

    console.log(`[${this.symbol}] 📊 createTrendProfiles - Rangos encontrados: ${autoRanges.length}`);

    if (autoRanges.length < 2) {
      console.log(`[${this.symbol}] ⚠️ Se necesitan al menos 2 rangos para crear tendencias (encontrados: ${autoRanges.length})`);
      return; // Necesitamos al menos 2 rangos para crear gaps
    }

    // Detectar gaps entre rangos consecutivos
    for (let i = 0; i < autoRanges.length - 1; i++) {
      const currentRange = autoRanges[i];
      const nextRange = autoRanges[i + 1];

      // Gap entre el final del rango actual y el inicio del siguiente
      const gapStart = currentRange.endTimestamp;
      const gapEnd = nextRange.startTimestamp;

      console.log(`[${this.symbol}] 🔍 Gap ${i + 1}: ${new Date(gapStart).toISOString()} → ${new Date(gapEnd).toISOString()} (${(gapEnd - gapStart) / 60000} min)`);

      // Verificar si ya existe un VP de tendencia para este gap
      const gapExists = this.fixedRangeProfiles.some(p =>
        p.isTrendProfile &&
        p.startTimestamp === gapStart &&
        p.endTimestamp === gapEnd
      );

      if (gapExists) {
        console.log(`[${this.symbol}] ⏭️ Gap ya existe, saltando...`);
        continue; // Ya existe VP para este gap
      }

      // Verificar que hay un gap real (más de 1 timestamp de diferencia)
      if (gapEnd - gapStart > 60000) { // Al menos 1 minuto de diferencia
        console.log(`[${this.symbol}] ✅ Creando Trend Profile para gap de ${(gapEnd - gapStart) / 60000} min`);
        // Crear VP de tendencia con color diferenciado (azul/verde)
        const trendRangeId = `trend_${gapStart}_${gapEnd}`;

        const trendProfile = {
          rangeId: trendRangeId,
          symbol: this.symbol,
          interval: this.interval,       // 🎯 NUEVO: Guardar el timeframe
          startTimestamp: gapStart,
          endTimestamp: gapEnd,
          enabled: true,
          isAutoDetected: true,
          isTrendProfile: true, // 🎯 Marcador especial

          // Configuración visual diferenciada (azul/verde para tendencias)
          rows: VP_FIXED_ROWS,
          rowsV2: true,
          valueAreaPercent: 70,
          histogramMaxWidth: 25,
          useGradient: true,
          baseColor: "#2196F3",          // Azul para tendencias
          valueAreaColor: "#64B5F6",     // Azul claro
          pocColor: "#1565C0",           // Azul oscuro
          vahValColor: "#42A5F5",
          rangeShadeColor: "#90CAF9",    // Azul muy claro para el sombreado
          enableClusterDetection: true,
          clusterThreshold: 1.5,
          clusterColor: "#FF6F00"        // Naranja para clusters
        };

        this.fixedRangeProfiles.push(trendProfile);

        // Crear instancia del indicador
        const indicator = new VolumeProfileFixedRangeIndicator(
          this.symbol,
          this.interval,
          trendRangeId
        );
        indicator.loadFromData(trendProfile);
        this.fixedRangeIndicators.push(indicator);

        console.log(`[${this.symbol}] 📈 Trend Profile creado:`, {
          id: trendRangeId,
          start: new Date(gapStart).toISOString(),
          end: new Date(gapEnd).toISOString(),
          duration: (gapEnd - gapStart) / 60000 + ' min'
        });
      }
    }

    // Guardar en localStorage
    this.saveFixedRangeProfilesToStorage();
  }

  /**
   * Obtiene rangos auto-detectados
   */
  getAutoDetectedRanges() {
    return this.fixedRangeProfiles.filter(p =>
      p.symbol === this.symbol && p.isAutoDetected
    );
  }

  /**
   * Elimina todos los rangos auto-detectados
   */
  clearAutoDetectedRanges() {
    const autoRangeIds = this.fixedRangeProfiles
      .filter(p => p.symbol === this.symbol && p.isAutoDetected)
      .map(p => p.rangeId);

    autoRangeIds.forEach(rangeId => {
      this.deleteFixedRangeProfile(rangeId);
    });

    this.saveFixedRangeProfilesToStorage();
    console.log(`[${this.symbol}] 🗑️ ${autoRangeIds.length} rangos auto-detectados eliminados`);
  }

  /**
   * Guarda la configuración del detector en localStorage
   * 🎯 MODIFICADO: Ahora guarda por símbolo Y timeframe
   */
  saveRangeDetectionConfig() {
    try {
      const enabledSymbols = JSON.parse(
        localStorage.getItem('range_detection_enabled_symbols') || '[]'
      );

      if (this.isRangeDetectionEnabled()) {
        if (!enabledSymbols.includes(this.symbol)) {
          enabledSymbols.push(this.symbol);
        }

        // 🎯 NUEVO: Guardar configuración específica del símbolo + timeframe
        const configKey = `range_detection_config_${this.symbol}_${this.interval}`;
        localStorage.setItem(configKey, JSON.stringify({
          enabled: true,
          config: this.rangeDetector.config,
          lastUpdate: Date.now()
        }));
      } else {
        const index = enabledSymbols.indexOf(this.symbol);
        if (index > -1) {
          enabledSymbols.splice(index, 1);
        }
      }

      localStorage.setItem('range_detection_enabled_symbols', JSON.stringify(enabledSymbols));
      console.log(`[${this.symbol}@${this.interval}] 💾 Config de Range Detection guardada`);
    } catch (error) {
      console.error(`[${this.symbol}] ❌ Error guardando config:`, error);
    }
  }

  /**
   * Carga la configuración del detector desde localStorage
   * 🎯 MODIFICADO: Ahora carga por símbolo Y timeframe
   */
  loadRangeDetectionConfig() {
    try {
      const enabledSymbols = JSON.parse(
        localStorage.getItem('range_detection_enabled_symbols') || '[]'
      );

      if (enabledSymbols.includes(this.symbol)) {
        // 🎯 NUEVO: Cargar configuración específica del símbolo + timeframe
        const configKey = `range_detection_config_${this.symbol}_${this.interval}`;
        const stored = localStorage.getItem(configKey);

        if (stored) {
          const { config } = JSON.parse(stored);
          this.enableRangeDetection(config);
          console.log(`[${this.symbol}] 📂 Config de Range Detection cargada`);
        } else {
          this.enableRangeDetection();
        }
      }
    } catch (error) {
      console.error(`[${this.symbol}] ❌ Error cargando config:`, error);
    }
  }

  destroy() {
    console.log(`[${this.symbol}] 🧹 IndicatorManager destruido`);
    // Un indicador con temporizador propio lo detiene (13/11/2026): en vivo, el VWAP repide cada 30 s y seguía pidiendo
    // la moneda anterior después de cambiar de moneda, en los cinco marcos, hasta cerrar la página. En reproducción
    // ese temporizador no existe
    (this.indicators || []).forEach(indicator => {
      try {
        if (indicator.dispose) indicator.dispose();
        else indicator.stopAutoRefresh?.();
      } catch {
        // sigue con los demás
      }
    });
    // Limpiar instancias
    this.fixedRangeIndicators = [];
    this.rangeDetector = null;
  }

  /**
   * 🎯 NUEVO: Convierte índice numérico a etiqueta alfabética
   * 0 -> A, 1 -> B, ..., 25 -> Z, 26 -> AA, 27 -> AB, etc.
   */
  indexToAlphaLabel(index) {
    let label = '';
    let num = index;

    do {
      label = String.fromCharCode(65 + (num % 26)) + label;
      num = Math.floor(num / 26) - 1;
    } while (num >= 0);

    return label;
  }

  // ==================== REJECTION PATTERN SYSTEM ====================

  /**
   * Actualiza la configuración del indicador de patrones de rechazo
   */
  updateRejectionPatternConfig(config) {
    const indicator = this.indicators.find(ind => ind.name === "Rejection Patterns");
    if (indicator) {
      indicator.updateConfig(config);
      console.log(`[${this.symbol}] 🎯 Rejection Pattern config updated`);
    }
  }

  /**
   * Fuerza la detección de patrones (útil después de cambiar configuración)
   */
  async detectRejectionPatterns() {
    const indicator = this.indicators.find(ind => ind.name === "Rejection Patterns");
    if (indicator && indicator.enabled) {
      await indicator.fetchData();
      console.log(`[${this.symbol}] 🔍 Rejection patterns detected: ${indicator.getPatternCount()}`);
      return indicator.patterns;
    }
    return [];
  }

  /**
   * Obtiene el indicador de patrones de rechazo
   */
  getRejectionPatternIndicator() {
    return this.indicators.find(ind => ind.name === "Rejection Patterns");
  }

  /**
   * Obtiene el indicador de Order Flow
   */
  getHorizontalRangesIndicator() {
    return this.horizontalRangesIndicator;
  }

  /** El cálculo compartido de los indicadores de Bill Williams: su configuración vale para los ocho */
  getWilliamsHub() {
    return this.williamsHub;
  }

  getWilliamsIndicator(name) {
    return Object.values(this.williamsIndicators || {}).find(indicator => indicator.name === name) || null;
  }

  getSMCIndicator() {
    return this.smcIndicator;
  }

  getFVGIndicator() {
    return this.fvgIndicator;
  }

  /**
   * Cocina de estrategias (27/11): lo que calculan los indicadores encendidos, con los ajustes de la sesión, en esas velas
   * ya cerradas (`timestamps`, en orden). Un valor por vela, o null:
   * - lines: líneas sobre el precio (el VWAP y sus bandas);
   * - nums: series de un panel (interés abierto, delta de volumen, CVD);
   * - marks: marcas, como pares [hora de la vela con que se conoce, lado].
   * Solo lee: cada indicador ya calcula sin mirar más allá de la hora simulada.
   */
  /**
   * Los ajustes del modal de cada indicador, con los nombres de la regla del probador (27/11): con ellos calculan los
   * detectores de la cocina en lugar de sus valores de fábrica. Valen aunque el indicador esté apagado: son los de la sesión.
   */
  getKitchenSettings() {
    const out = {};
    const attempt = (fn) => { try { fn(); } catch { /* Un indicador sin ajustes deja los de fábrica */ } };
    attempt(() => {
      const cfg = this.smcIndicator.config;
      out.smc = {
        internal: cfg.internal.length, swing: cfg.swing.length, pick: cfg.ob.pick, area: cfg.ob.area, mitigation: cfg.ob.mitigation,
        eqLength: cfg.equal.length, eqThreshold: cfg.equal.threshold
      };
    });
    attempt(() => {
      const cfg = this.williamsHub.config.wise;
      out.wise = { lookback: cfg.lookback, angBars: cfg.angBars, minGapAtr: cfg.minGapAtr, requireAo: !!cfg.requireAo };
    });
    attempt(() => {
      const p = this.vpaIndicator.config.params;
      out.vpa = { legAtr: p.legAtr, fire: p.fire, meter: p.meter, decay: p.decay, rangeBars: p.rangeBars, maxRangeAtr: p.maxRangeAtr, pullBars: p.pullBars };
    });
    attempt(() => { out.rv = { leg: this.responseVolumeIndicator.config.legAtr }; });
    attempt(() => {
      const sr = this.supportResistance2Indicator;
      out.sr = { bars: sr.swingBars, cluster: sr.clusterDistancePct };
    });
    return out;
  }

  /**
   * `known`: cuántas de esas velas ya ocurrieron en la hora simulada; las demás van por adelantado (27/11), para que la
   * cocina calcule antes de que lleguen. Solo es una lectura: nada de lo adelantado se dibuja ni cambia un indicador.
   * El VWAP (calculado una vez con todo el histórico), el interés abierto (cargado por tramos, que aquí se piden hasta
   * la última vela) y el CVD (sale de las velas) dan valor en las adelantadas. El delta también, cuando es el estimado
   * de las velas; si es el real de los footprints ya vistos, solo en las ocurridas. El Swing, solo en las ocurridas.
   */
  /**
   * Los ajustes del gráfico que la suite guarda al armar una estrategia en vivo (28/11): con ellos el servidor arma el
   * VWAP, el flow del interés abierto y el CVD como los dibuja el gráfico. `session`: los del modal (getKitchenSettings).
   */
  getKitchenLiveSettings() {
    const page = {};
    const find = (name) => this.indicators.find(indicator => indicator.name === name);
    const attempt = (fn) => { try { fn(); } catch { /* Un indicador que no está deja sus ajustes de fábrica */ } };
    attempt(() => {
      const vwap = find('VWAP');
      if (!vwap) return;
      page.vwap = {
        type: vwap.vwapType, resetHour: vwap.resetHour, rollingPeriod: vwap.rollingPeriod, bandMultipliers: [...(vwap.bandMultipliers || [])],
        anchorTimestamp: vwap.anchorTimestamp ?? null, applyCryptoAdjustment: vwap.applyCryptoAdjustment !== false
      };
    });
    attempt(() => { const oi = find('Open Interest'); if (oi) page.oi = { smoothing: oi.smoothing }; });
    attempt(() => { const cvd = find('CVD'); if (cvd) page.cvd = { resetPeriod: cvd.resetPeriod }; });
    // Las reglas del Swing que cambian sus marcas (29/11): viajan con la versión de una estrategia que las lee. Su filtro
    // VWAP (dentro de los rectángulos) y sus zonas de precio no: se dibujan sabiendo lo que pasó
    let swing = null;
    attempt(() => {
      const found = find('Swing Detector');
      if (found) swing = { swingBars: found.swingBars, direction: found.direction, volumeFilter: { ...(found.volumeFilter || {}) } };
    });
    return { page, session: this.getKitchenSettings(), ...(swing ? { swing } : {}) };
  }

  getKitchenSeries(candles, known = candles?.length) {
    const out = { lines: {}, nums: {}, marks: {}, settings: this.getKitchenSettings() };
    if (!Array.isArray(candles) || !candles.length) return out;
    const lived = Number.isFinite(known) ? Math.max(0, Math.min(candles.length, known)) : candles.length;
    const past = lived < candles.length ? candles.slice(0, lived) : candles;
    const on = (name) => this.indicators.find(indicator => indicator.name === name && indicator.enabled);
    const attempt = (fn) => { try { fn(); } catch { /* Un indicador sin datos no detiene a los demás */ } };
    const number = (value) => (Number.isFinite(value) ? value : null);
    attempt(() => {
      const vwap = on('VWAP');
      if (!vwap?.dataMap?.size) return;
      const points = candles.map(candle => vwap.dataMap.get(candle.timestamp));
      if (!points.some(Boolean)) return;
      out.lines.vwap = points.map(point => number(point?.vwap));
      if (vwap.showBands === false) return;
      for (const band of [1, 2, 3]) {
        out.lines[`vwap_u${band}`] = points.map(point => number(point?.bands?.[`upper_${band}`]));
        out.lines[`vwap_l${band}`] = points.map(point => number(point?.bands?.[`lower_${band}`]));
      }
    });
    attempt(() => {
      const oi = on('Open Interest');
      if (!oi?.dataMap?.size) return;
      // Lo adelantado puede pasar del tramo cargado: se pide, y llega para el pedido siguiente
      if (lived < candles.length && oi._rangeTo !== null && oi._rangeTo !== undefined && candles[candles.length - 1].timestamp > oi._rangeTo) {
        oi._loadVisibleRange?.(candles);
      }
      // Los tres modos del indicador, se muestre el que se muestre: el cambio por vela (histograma), su suma
      // (acumulado) y el flow, con el suavizado del modal
      const series = (rows, field) => { const map = new Map((rows || []).map(row => [row.timestamp, row[field]])); return candles.map(candle => number(map.get(candle.timestamp))); };
      const histogram = oi.calculateHistogramMode(candles);
      if (!histogram?._hasOICoverage) return;
      out.nums.oi_hist = series(histogram, 'delta');
      // El OI acumulado de la cocina (29/11, decidido por el usuario): el cambio del OI en las últimas 1,000 velas, sin
      // depender de dónde empieza la ventana. Antes era la suma desde la primera vela a la vista, y cambiaba al correrse.
      // kitchen_page.oi_series (backend) hace la misma cuenta: con menos velas, desde la primera que haya
      const values = histogram.map(row => row.oiValue);
      out.nums.oi = candles.map((candle, i) => number(values[i] - values[Math.max(0, i - KITCHEN_OI_BACK)]));
      out.nums.oi_flow = series(oi.calculateFlowMode(candles), 'oiFlow');
    });
    const byTime = (rows, field) => {
      const map = new Map((rows || []).map(row => [row.timestamp, row[field]]));
      return candles.map(candle => number(map.get(candle.timestamp)));
    };
    attempt(() => {
      const volume = on('Volume Delta');
      if (!volume?.calculateVolumeDelta) return;
      // El delta real sale de los footprints ya vistos, y no los hay de las velas que vienen: ahí no se adelanta. El
      // estimado (el volumen con el signo de la vela, lo usual con mil velas) sale de las velas, y sí
      const real = volume.deltaSource?.realDeltas?.(past) ?? null;
      if (real || past === candles) {
        out.nums.delta = byTime(volume.calculateVolumeDelta(past), 'volumeDelta');
        return;
      }
      const shown = volume.usesRealDelta; // Lo que dice el panel no cambia por esta lectura
      out.nums.delta = byTime(volume.calculateVolumeDelta(candles), 'volumeDelta');
      volume.usesRealDelta = shown;
    });
    attempt(() => {
      const cvd = on('CVD');
      if (!cvd) return;
      // El CVD de la cocina (29/11, decidido por el usuario): la suma del delta estimado de las últimas N velas, con N su
      // reinicio (100 de fábrica), sumadas de la más vieja a la más nueva como kitchen_page.cvd_series. Es lo que se veía en
      // la última vela; antes el reinicio contaba desde la primera vela a la vista y cambiaba al correrse. El panel del
      // indicador no cambia
      const count = Math.max(1, Math.round(Number(cvd.resetPeriod) || 100));
      const delta = candles.map(candle => (candle.close > candle.open ? candle.volume : candle.close < candle.open ? -candle.volume : 0));
      out.nums.cvd = delta.map((_, i) => {
        let total = 0;
        for (let k = Math.max(0, i - count + 1); k <= i; k += 1) total += delta[k];
        return number(total);
      });
    });
    attempt(() => {
      const swing = on('Swing Detector');
      const frame = candles.length > 1 ? candles[candles.length - 1].timestamp - candles[candles.length - 2].timestamp : 0;
      if (!swing?.signals?.length || !(frame > 0)) return;
      // Un swing se conoce al cerrar la última vela de su derecha
      const bars = Number.isFinite(swing.swingBars) ? swing.swingBars : 5;
      out.marks.swing = swing.signals.map(signal => [signal.timestamp + bars * frame, signal.type === 'SWING_LOW' ? 1 : -1]);
    });
    return out;
  }

  getEMAIndicator() {
    return this.emaIndicator;
  }

  getLiquidationsIndicator() {
    return this.liquidationsIndicator;
  }

  getOFElementsIndicator() {
    return this.ofElementsIndicator;
  }

  getVPPeriodicIndicator() {
    return this.vpPeriodicIndicator;
  }

  getResponseVolumeIndicator() {
    return this.responseVolumeIndicator;
  }

  getOIContextIndicator() {
    return this.oiContextIndicator;
  }

  /** Detalle de una señal bajo el clic (hoy los círculos del Contexto OI), o null: el gráfico lo muestra en un globo */
  signalDetailAt(x, y) {
    for (const indicator of this.indicators) {
      if (!indicator.enabled || typeof indicator.detailAt !== 'function') continue;
      const detail = indicator.detailAt(x, y);
      if (detail) return detail;
    }
    return null;
  }

  getVPAIndicator() {
    return this.vpaIndicator;
  }

  getOrderFlowIndicator() {
    return this.orderFlowIndicator;
  }

  /**
   * Obtiene el indicador de Volume Profile dinámico
   */
  getVolumeProfileIndicator() {
    return this.indicators.find(ind => ind.name === "Volume Profile");
  }

  /**
   * Verifica si el Volume Profile dinámico está activo y tiene datos calculados
   */
  hasDynamicVolumeProfile() {
    const vpIndicator = this.getVolumeProfileIndicator();
    return vpIndicator && vpIndicator.enabled && vpIndicator.profile !== null;
  }

  /**
   * Obtiene los datos del Volume Profile dinámico (POC, VAH, VAL)
   */
  getDynamicVolumeProfileData() {
    const vpIndicator = this.getVolumeProfileIndicator();
    if (!vpIndicator || !vpIndicator.profile) {
      return null;
    }

    const profile = vpIndicator.profile;
    return {
      poc: profile.poc?.price || null,
      vah: profile.valueArea?.vahPrice || null,
      val: profile.valueArea?.valPrice || null,
      minPrice: profile.minPrice,
      maxPrice: profile.maxPrice,
      startTimestamp: profile.startTimestamp,
      endTimestamp: profile.endTimestamp
    };
  }
}

export default IndicatorManager;
