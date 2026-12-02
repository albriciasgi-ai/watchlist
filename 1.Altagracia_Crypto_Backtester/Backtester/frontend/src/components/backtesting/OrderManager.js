/**
 * OrderManager - Sistema de gestión de órdenes para backtesting
 *
 * Características:
 * - Crear órdenes (market, limit, stop)
 * - Gestionar TP/SL
 * - Calcular PnL
 * - Rastrear métricas de rendimiento
 */

// Comisiones Bybit VIP 0. La orden limit paga maker; mercado, stop, TP y SL pagan taker.
const FEE_MAKER = 0.0002;
const FEE_TAKER = 0.00055;

/**
 * Regla de llenado de las órdenes limit (13/11/2026).
 * 'cross': se llena solo si el precio pasa más allá del límite. Una vela que apenas toca su precio no la
 * llena, porque en el mercado puede haber cola delante y el precio puede rebotar sin llenarla. Cuando el
 * precio negocia más allá, todo lo que había en ese precio ya se negoció o se retiró: la orden se llenó.
 * 'touch': la regla anterior, se llena al tocar. Se vuelve a ella con
 * localStorage.setItem('limit_fill_rule', 'touch') y recargando la página.
 */
export function limitFillRule(storage = globalThis.localStorage) {
  try {
    return storage?.getItem?.('limit_fill_rule') === 'touch' ? 'touch' : 'cross';
  } catch {
    return 'cross';
  }
}

/** ¿La vela llena la limit? El margen de 1e-9 del precio trata como toque el ruido de coma flotante. */
export function limitFilled(side, entryPrice, candleLow, candleHigh, rule = 'cross') {
  if (!Number.isFinite(entryPrice)) return false;
  if (side === 'long') {
    if (!Number.isFinite(candleLow)) return false;
    return rule === 'touch' ? candleLow <= entryPrice : candleLow < entryPrice - Math.abs(entryPrice) * 1e-9;
  }
  if (!Number.isFinite(candleHigh)) return false;
  return rule === 'touch' ? candleHigh >= entryPrice : candleHigh > entryPrice + Math.abs(entryPrice) * 1e-9;
}

class OrderManager {
  constructor(initialBalance = 10000) {
    this.orders = []; // Todas las órdenes (abiertas, cerradas y pendientes)
    this.openOrders = []; // Solo órdenes abiertas (ejecutadas)
    this.closedOrders = []; // Órdenes cerradas
    this.pendingOrders = []; // 🎯 NUEVO: Órdenes pendientes (limit/stop no ejecutadas)
    this.initialBalance = initialBalance;
    this.currentBalance = initialBalance;
    this.unrealizedPnL = 0;
    this.realizedPnL = 0;
    this.nextOrderId = 1;
    this.nextTradeNumber = 1; // Número del trade: solo lo reciben las órdenes que se ejecutan
    this.limitFillRule = limitFillRule(); // 'cross' salvo que se pida la regla anterior

    // Callbacks (legacy support)
    this.onOrderCreated = null;
    this.onOrderClosed = null;
    this.onBalanceUpdate = null;
    this.onOrderExecuted = null; // 🎯 NUEVO: Callback cuando una orden pendiente se ejecuta

    // 🎯 FIX: Sistema de eventos (event-driven pattern)
    this.eventListeners = {
      tradeOpened: [],
      tradeClosed: [],
      balanceChanged: [],
      orderExecuted: [],
      orderCancelled: []
    };

    console.log('[OrderManager] Inicializado con balance:', initialBalance);
  }

  /**
   * 🎯 FIX: Subscribirse a eventos
   * @param {string} eventName - Nombre del evento ('tradeClosed', 'tradeOpened', 'balanceChanged', 'orderExecuted')
   * @param {function} callback - Función callback a ejecutar cuando ocurre el evento
   */
  on(eventName, callback) {
    if (this.eventListeners[eventName]) {
      this.eventListeners[eventName].push(callback);
      console.log(`[OrderManager] Listener registrado para evento: ${eventName}`);
    } else {
      console.warn(`[OrderManager] Evento desconocido: ${eventName}`);
    }
  }

  /**
   * 🎯 FIX: Remover subscripción a eventos
   * @param {string} eventName - Nombre del evento
   * @param {function} callback - Función callback a remover
   */
  off(eventName, callback) {
    if (this.eventListeners[eventName]) {
      this.eventListeners[eventName] = this.eventListeners[eventName].filter(
        cb => cb !== callback
      );
      console.log(`[OrderManager] Listener removido para evento: ${eventName}`);
    }
  }

  /**
   * 🎯 FIX: Emitir evento
   * @param {string} eventName - Nombre del evento
   * @param {any} data - Datos del evento
   */
  emit(eventName, data) {
    if (this.eventListeners[eventName]) {
      console.log(`[OrderManager] Emitiendo evento: ${eventName}`, data);
      this.eventListeners[eventName].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[OrderManager] Error en callback de ${eventName}:`, error);
        }
      });
    }
  }

  /**
   * Crea una nueva orden
   */
  createOrder({
    type = 'market', // 'market', 'limit', 'stop'
    side = 'long', // 'long' or 'short'
    quantity,
    entryPrice,
    currentTime,
    currentPrice = null, // 🎯 NUEVO: Precio actual del mercado
    stopLoss = null,
    takeProfit = null,
    notes = ''
  }) {
    const order = {
      id: this.nextOrderId++,
      type,
      side,
      quantity,
      entryPrice,
      entryTime: currentTime,
      stopLoss,
      takeProfit,
      notes,
      status: type === 'market' ? 'open' : 'pending', // 🎯 NUEVO: limit/stop empiezan como pending
      exitPrice: null,
      exitTime: null,
      pnl: 0,
      pnlPercent: 0,
      commission: 0,
      executedAt: null, // 🎯 NUEVO: Timestamp cuando se ejecutó (para pending orders)
      executedPrice: null, // 🎯 NUEVO: Precio al que se ejecutó realmente

      // 📸 SCREENSHOT SYSTEM
      screenshotPath: null, // Ruta relativa: "session_123/order_456.png"
      screenshotCaptured: false, // Flag indicando si se capturó screenshot
      screenshotTimestamp: null, // Timestamp de cuando se capturó
      screenshotMetadata: null, // Metadata: { width, height, size }
      exitCaptureAt: null, // Hora simulada en que toca la imagen de cierre
      exitScreenshotPath: null, // Imagen varias velas después de cerrar
      exitScreenshotTimestamp: null,
      exitScreenshotMetadata: null,
      tpslBoxId: null // Caja TP/SL del gráfico, para extenderla al cerrar
    };

    // 🎯 NUEVO: Para market orders, ejecutar inmediatamente
    if (type === 'market') {
      order.status = 'open';
      order.tradeNumber = this.nextTradeNumber++;
      order.executedAt = currentTime;
      order.executedPrice = currentPrice || entryPrice;
      order.commission = order.executedPrice * quantity * FEE_TAKER;

      this.orders.push(order);
      this.openOrders.push(order);

      console.log('[OrderManager] Orden MARKET ejecutada:', {
        id: order.id,
        side: order.side,
        price: order.executedPrice,
        quantity: order.quantity
      });

      // 🎯 FIX: Emitir evento de trade abierto (para dibujar línea de entrada)
      this.emit('tradeOpened', {
        order: order,
        balance: this.getBalance(),
        timestamp: currentTime
      });
    } else {
      // 🎯 NUEVO: Limit/Stop orders van a pendientes
      order.status = 'pending';
      this.orders.push(order);
      this.pendingOrders.push(order);

      console.log('[OrderManager] Orden LIMIT/STOP pendiente:', {
        id: order.id,
        type: order.type,
        side: order.side,
        targetPrice: order.entryPrice,
        quantity: order.quantity
      });
    }

    if (this.onOrderCreated) {
      this.onOrderCreated(order);
    }

    return order;
  }

  /**
   * Cierra una orden manualmente
   */
  closeOrder(orderId, exitPrice, currentTime, reason = 'manual') {
    const orderIndex = this.openOrders.findIndex(o => o.id === orderId);

    if (orderIndex === -1) {
      console.error('[OrderManager] Orden no encontrada:', orderId);
      return null;
    }

    const order = this.openOrders[orderIndex];

    // Calcular PnL desde el precio realmente ejecutado
    const pnlInfo = this.calculatePnL({ ...order, entryPrice: order.executedPrice || order.entryPrice }, exitPrice);

    order.exitPrice = exitPrice;
    order.exitTime = currentTime;
    order.status = 'closed';
    order.pnl = pnlInfo.pnl;
    order.pnlPercent = pnlInfo.pnlPercent;
    order.closeReason = reason;

    // Actualizar balance
    this.currentBalance += pnlInfo.pnl;
    this.realizedPnL += pnlInfo.pnl;

    // Mover a cerradas
    this.openOrders.splice(orderIndex, 1);
    this.closedOrders.push(order);

    console.log('[OrderManager] Orden cerrada:', {
      id: order.id,
      pnl: order.pnl.toFixed(2),
      pnlPercent: order.pnlPercent.toFixed(2) + '%',
      reason
    });

    // 🎯 FIX: Emitir evento de trade cerrado (event-driven)
    this.emit('tradeClosed', {
      order: order,
      balance: this.getBalance(),
      metrics: this.getMetrics(),
      timestamp: currentTime
    });

    // Legacy callback support
    if (this.onOrderClosed) {
      this.onOrderClosed(order);
    }

    if (this.onBalanceUpdate) {
      this.onBalanceUpdate(this.getBalance());
    }

    return order;
  }

  /**
   * Calcula PnL de una orden
   */
  calculatePnL(order, currentPrice) {
    let pnl = 0;
    let pnlPercent = 0;

    if (order.side === 'long') {
      pnl = (currentPrice - order.entryPrice) * order.quantity;
    } else {
      pnl = (order.entryPrice - currentPrice) * order.quantity;
    }

    // Restar comisión de salida
    const exitCommission = currentPrice * order.quantity * FEE_TAKER;
    pnl -= (order.commission + exitCommission);

    pnlPercent = (pnl / (order.entryPrice * order.quantity)) * 100;

    return { pnl, pnlPercent };
  }

  /**
   * Actualiza órdenes abiertas con el precio actual
   * Ejecuta stop loss y take profit automáticamente
   * 🎯 NUEVO: También ejecuta órdenes pendientes (limit/stop)
   * 🎯 FIX: Ahora acepta candle completo para verificar SL/TP con high/low
   * @param {number|Object} priceOrCandle - Precio actual o candle completo {high, low, close, open}
   * @param {number} currentTime - Timestamp actual
   */
  updateOrders(priceOrCandle, currentTime) {
    // 🎯 FIX: Extraer high, low, close del candle (o usar precio para backwards compatibility)
    let currentPrice, candleHigh, candleLow;

    if (typeof priceOrCandle === 'object' && priceOrCandle !== null) {
      // Modo nuevo: se pasa el candle completo
      candleHigh = priceOrCandle.high;
      candleLow = priceOrCandle.low;
      currentPrice = priceOrCandle.close;
    } else {
      // Modo legacy: solo precio (backwards compatible)
      currentPrice = priceOrCandle;
      candleHigh = priceOrCandle;
      candleLow = priceOrCandle;
    }

    let ordersToClose = [];
    let ordersToExecute = [];

    // Una orden solo responde a velas que empezaron después de crearla
    const candleStart = typeof priceOrCandle === 'object' && priceOrCandle !== null ? priceOrCandle.timestamp : null;
    const isActive = (order) => candleStart === null || candleStart === undefined || candleStart >= order.entryTime;

    // 🎯 FIX: Verificar órdenes pendientes usando high/low
    this.pendingOrders.forEach(order => {
      if (!isActive(order)) return;
      let shouldExecute = false;

      if (order.type === 'limit') {
        // Long: el mínimo de la vela debe pasar por debajo del límite; short: el máximo, por encima.
        // Con la regla anterior ('touch') basta con tocarlo
        shouldExecute = limitFilled(order.side, order.entryPrice, candleLow, candleHigh, this.limitFillRule);
      } else if (order.type === 'stop') {
        // Stop order se ejecuta cuando el precio SUPERA el precio stop
        // 🎯 FIX: Usar candleHigh para long, candleLow para short
        if (order.side === 'long' && candleHigh >= order.entryPrice) {
          // Long stop: comprar cuando el precio sube al stop (usar high)
          shouldExecute = true;
        } else if (order.side === 'short' && candleLow <= order.entryPrice) {
          // Short stop: vender cuando el precio baja al stop (usar low)
          shouldExecute = true;
        }
      }

      if (shouldExecute) {
        ordersToExecute.push(order);
      }
    });

    // Ejecutar órdenes pendientes al precio del límite/stop
    ordersToExecute.forEach(order => {
      this.executePendingOrder(order, order.entryPrice, currentTime);
    });

    // Recorrer órdenes abiertas
    this.openOrders.forEach(order => {
      if (!isActive(order)) return;
      // Una vela anterior al llenado no la cierra, aunque se repita al retroceder
      if (typeof currentTime === 'number' && order.executedAt !== null && currentTime < order.executedAt) return;
      // Calcular PnL no realizado - usar el precio ejecutado real
      const entryPriceForCalc = order.executedPrice || order.entryPrice;
      const pnlInfo = this.calculatePnL({...order, entryPrice: entryPriceForCalc}, currentPrice);
      order.currentPnl = pnlInfo.pnl;
      order.currentPnlPercent = pnlInfo.pnlPercent;

      // 🎯 FIX: Verificar Stop Loss usando candleLow (para long) y candleHigh (para short)
      // El SL se activa cuando el precio TOCA ese nivel durante la vela, no solo en el cierre
      if (order.stopLoss !== null) {
        if (order.side === 'long' && candleLow <= order.stopLoss) {
          // Long SL: se activa cuando el low de la vela toca el SL
          ordersToClose.push({ id: order.id, price: order.stopLoss, reason: 'stop_loss' });
        } else if (order.side === 'short' && candleHigh >= order.stopLoss) {
          // Short SL: se activa cuando el high de la vela toca el SL
          ordersToClose.push({ id: order.id, price: order.stopLoss, reason: 'stop_loss' });
        }
      }

      // 🎯 FIX: Verificar Take Profit usando candleHigh (para long) y candleLow (para short)
      // El TP se activa cuando el precio TOCA ese nivel durante la vela, no solo en el cierre
      if (order.takeProfit !== null) {
        if (order.side === 'long' && candleHigh >= order.takeProfit) {
          // Long TP: se activa cuando el high de la vela toca el TP
          ordersToClose.push({ id: order.id, price: order.takeProfit, reason: 'take_profit' });
        } else if (order.side === 'short' && candleLow <= order.takeProfit) {
          // Short TP: se activa cuando el low de la vela toca el TP
          ordersToClose.push({ id: order.id, price: order.takeProfit, reason: 'take_profit' });
        }
      }
    });

    // Cerrar órdenes que tocaron SL/TP
    ordersToClose.forEach(({ id, price, reason }) => {
      this.closeOrder(id, price, currentTime, reason);
    });

    // Calcular PnL no realizado total
    this.unrealizedPnL = this.openOrders.reduce(
      (sum, order) => sum + (order.currentPnl || 0),
      0
    );

    if ((ordersToClose.length > 0 || ordersToExecute.length > 0) && this.onBalanceUpdate) {
      this.onBalanceUpdate(this.getBalance());
    }
  }

  /**
   * 🎯 NUEVO: Ejecuta una orden pendiente
   */
  executePendingOrder(order, executionPrice, currentTime) {
    // Remover de pendientes
    const pendingIndex = this.pendingOrders.indexOf(order);
    if (pendingIndex !== -1) {
      this.pendingOrders.splice(pendingIndex, 1);
    }

    // Actualizar orden
    order.status = 'open';
    order.tradeNumber = this.nextTradeNumber++;
    order.executedAt = currentTime;
    order.executedPrice = executionPrice;
    order.commission = executionPrice * order.quantity * (order.type === 'limit' ? FEE_MAKER : FEE_TAKER);
    if (order.type === 'limit') order.fillRule = this.limitFillRule; // con qué regla se llenó, para compararlas

    // Agregar a órdenes abiertas
    this.openOrders.push(order);

    console.log('[OrderManager] ✅ Orden pendiente EJECUTADA:', {
      id: order.id,
      type: order.type,
      side: order.side,
      targetPrice: order.entryPrice,
      executedPrice: executionPrice,
      quantity: order.quantity
    });

    // Notificar callback
    if (this.onOrderExecuted) {
      this.onOrderExecuted(order);
    }

    this.emit('tradeOpened', {
      order,
      balance: this.getBalance(),
      timestamp: currentTime
    });
  }

  /**
   * 🎯 NUEVO: Cancela una orden pendiente
   */
  cancelPendingOrder(orderId) {
    const orderIndex = this.pendingOrders.findIndex(o => o.id === orderId);

    if (orderIndex === -1) {
      console.error('[OrderManager] Orden pendiente no encontrada:', orderId);
      return false;
    }

    const order = this.pendingOrders[orderIndex];

    // Remover de pendientes
    this.pendingOrders.splice(orderIndex, 1);

    // Marcar como cancelada
    order.status = 'cancelled';
    order.cancelledAt = Date.now();

    console.log('[OrderManager] ❌ Orden pendiente CANCELADA:', {
      id: order.id,
      type: order.type,
      side: order.side,
      entryPrice: order.entryPrice
    });

    this.emit('orderCancelled', { order });

    return true;
  }

  /**
   * Obtiene información del balance
   */
  getBalance() {
    return {
      initial: this.initialBalance,
      current: this.currentBalance,
      unrealizedPnL: this.unrealizedPnL,
      realizedPnL: this.realizedPnL,
      total: this.currentBalance + this.unrealizedPnL,
      totalPercent: ((this.currentBalance + this.unrealizedPnL - this.initialBalance) / this.initialBalance) * 100
    };
  }

  /**
   * Calcula el máximo crecimiento consecutivo (opuesto al drawdown)
   */
  calculateMaxGrowth() {
    let maxGrowth = 0;
    let maxGrowthUSD = 0;
    let currentGrowth = 0;
    let startBalance = this.initialBalance;
    let currentBalance = this.initialBalance;
    let inGrowthPeriod = false;

    this.closedOrders.forEach(order => {
      if (order.pnl > 0) {
        if (!inGrowthPeriod) {
          startBalance = currentBalance;
          inGrowthPeriod = true;
        }
        currentGrowth += order.pnl;
        currentBalance += order.pnl;
      } else {
        if (inGrowthPeriod) {
          const growthPercent = (currentGrowth / startBalance) * 100;
          if (growthPercent > maxGrowth) {
            maxGrowth = growthPercent;
            maxGrowthUSD = currentGrowth;
          }
          currentGrowth = 0;
          inGrowthPeriod = false;
        }
        currentBalance += order.pnl;
      }
    });

    // Verificar período final si terminó en crecimiento
    if (inGrowthPeriod && currentGrowth > 0) {
      const growthPercent = (currentGrowth / startBalance) * 100;
      if (growthPercent > maxGrowth) {
        maxGrowth = growthPercent;
        maxGrowthUSD = currentGrowth;
      }
    }

    return { maxGrowth, maxGrowthUSD };
  }

  /**
   * Obtiene métricas de rendimiento
   */
  getMetrics() {
    const totalTrades = this.closedOrders.length;
    const winningTrades = this.closedOrders.filter(o => o.pnl > 0);
    const losingTrades = this.closedOrders.filter(o => o.pnl <= 0);

    const winRate = totalTrades > 0
      ? (winningTrades.length / totalTrades) * 100
      : 0;

    const avgWin = winningTrades.length > 0
      ? winningTrades.reduce((sum, o) => sum + o.pnl, 0) / winningTrades.length
      : 0;

    const avgLoss = losingTrades.length > 0
      ? Math.abs(losingTrades.reduce((sum, o) => sum + o.pnl, 0) / losingTrades.length)
      : 0;

    // Profit factor: ganancia total entre pérdida total (02/12). Antes era ganancia promedio entre pérdida promedio, que
    // con pocos aciertos daba más de 1 aunque la cuenta perdiera (2.79 con −31.67 en las pruebas de la cocina)
    const grossWin = winningTrades.reduce((sum, o) => sum + o.pnl, 0);
    const grossLoss = Math.abs(losingTrades.reduce((sum, o) => sum + o.pnl, 0));
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : 0;

    // Calcular máximo drawdown (en % y $)
    let maxDrawdown = 0;
    let maxDrawdownUSD = 0;
    let peak = this.initialBalance;
    let peakUSD = this.initialBalance;
    let currentEquity = this.initialBalance;

    this.closedOrders.forEach(order => {
      currentEquity += order.pnl;
      if (currentEquity > peak) {
        peak = currentEquity;
        peakUSD = currentEquity;
      }
      const drawdown = ((peak - currentEquity) / peak) * 100;
      const drawdownUSD = peakUSD - currentEquity;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
        maxDrawdownUSD = drawdownUSD;
      }
    });

    // Calcular máximo crecimiento
    const growthData = this.calculateMaxGrowth();

    return {
      totalTrades,
      openTrades: this.openOrders.length,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate,
      avgWin,
      avgLoss,
      profitFactor,
      maxDrawdown,
      maxDrawdownUSD,
      maxGrowth: growthData.maxGrowth,
      maxGrowthUSD: growthData.maxGrowthUSD,
      largestWin: winningTrades.length > 0
        ? Math.max(...winningTrades.map(o => o.pnl))
        : 0,
      largestLoss: losingTrades.length > 0
        ? Math.min(...losingTrades.map(o => o.pnl))
        : 0
    };
  }

  /**
   * Obtiene todas las órdenes (abiertas y cerradas)
   */
  getAllOrders() {
    return this.orders;
  }

  /**
   * Obtiene solo órdenes abiertas
   */
  getOpenOrders() {
    return this.openOrders;
  }

  /**
   * Obtiene solo órdenes cerradas
   */
  getClosedOrders() {
    return this.closedOrders;
  }

  /**
   * 🎯 NUEVO: Obtiene solo órdenes pendientes
   */
  getPendingOrders() {
    return this.pendingOrders;
  }

  /**
   * Resetea el manager
   */
  reset(initialBalance = 10000) {
    this.orders = [];
    this.openOrders = [];
    this.closedOrders = [];
    this.pendingOrders = []; // 🎯 NUEVO
    this.initialBalance = initialBalance;
    this.currentBalance = initialBalance;
    this.unrealizedPnL = 0;
    this.realizedPnL = 0;
    this.nextOrderId = 1;
    this.nextTradeNumber = 1; // Número del trade: solo lo reciben las órdenes que se ejecutan

    console.log('[OrderManager] Reset completo');

    if (this.onBalanceUpdate) {
      this.onBalanceUpdate(this.getBalance());
    }
  }

  /**
   * Exporta datos a JSON
   */
  exportToJSON() {
    return {
      initialBalance: this.initialBalance,
      currentBalance: this.currentBalance,
      orders: this.orders,
      metrics: this.getMetrics(),
      balance: this.getBalance()
    };
  }

  /**
   * Importa datos desde JSON
   */
  importFromJSON(data) {
    this.initialBalance = data.initialBalance;
    this.currentBalance = data.currentBalance;
    this.orders = data.orders;
    this.openOrders = data.orders.filter(o => o.status === 'open');
    this.closedOrders = data.orders.filter(o => o.status === 'closed');
    this.pendingOrders = data.orders.filter(o => o.status === 'pending'); // 🎯 NUEVO
    this.nextOrderId = Math.max(...this.orders.map(o => o.id), 0) + 1;
    this.nextTradeNumber = numberTrades(this.orders);

    // Recalcular PnL
    this.realizedPnL = this.closedOrders.reduce((sum, o) => sum + o.pnl, 0);
    this.unrealizedPnL = this.openOrders.reduce((sum, o) => sum + (o.currentPnl || 0), 0);

    console.log('[OrderManager] Datos importados:', {
      open: this.openOrders.length,
      closed: this.closedOrders.length,
      pending: this.pendingOrders.length
    });
  }
}

export default OrderManager;

/**
 * Número de los trades de una sesión: los que se ejecutaron, en el orden en que se ejecutaron.
 * Una sesión guardada antes del 11/11/2026 no lo trae y se numera aquí. Devuelve el siguiente número.
 */
export function numberTrades(orders = []) {
  const filled = orders.filter(order => order.executedAt != null && order.status !== 'pending' && order.status !== 'cancelled');
  if (filled.some(order => order.tradeNumber == null)) {
    const taken = new Set(filled.map(order => order.tradeNumber).filter(number => number != null));
    let next = 1;
    [...filled]
      .filter(order => order.tradeNumber == null)
      .sort((a, b) => a.executedAt - b.executedAt || a.id - b.id)
      .forEach(order => {
        while (taken.has(next)) next += 1;
        order.tradeNumber = next;
        taken.add(next);
      });
  }
  return Math.max(0, ...filled.map(order => order.tradeNumber)) + 1;
}

/** Lo que se muestra como número de una orden: su número de trade, o el de la orden si nunca se ejecutó */
export const tradeLabel = (order) => order?.tradeNumber ?? order?.trade_number ?? order?.id ?? order?.order_number;

