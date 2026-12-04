// src/components/drawing/MeasurementTool.js
// Herramienta de medición activada con middle click (rueda del mouse)

import { pixelRatio } from '../chartPixels.js';

import { priceText, pricesHidden } from '../backtesting/blindClock.js';
class MeasurementTool {
  constructor() {
    this.startPoint = null;
    this.endPoint = null;
    this._isMeasuring = false;
    this.finishedAt = null; // Timestamp de cuando se completó
  }

  isMeasuring() {
    return this._isMeasuring;
  }

  handleMouseDown(x, y, scaleConverter) {
    if (!this._isMeasuring) {
      // Primer click: iniciar medición
      this._isMeasuring = true;
      this.startPoint = { x, y };
      this.endPoint = { x, y };
      this.finishedAt = null;
    } else {
      // Segundo click: finalizar medición
      this._isMeasuring = false;
      this.endPoint = { x, y };
      this.finishedAt = Date.now(); // Marcar cuando terminó
    }

    return true;
  }

  handleMouseMove(x, y) {
    // Actualizar endPoint siempre que haya una medición activa
    if (!this._isMeasuring || !this.startPoint) return false;

    this.endPoint = { x, y };
    return true;
  }

  handleMouseUp() {
    // No hacer nada en mouseUp - la medición se completa con segundo middle click
  }

  clear() {
    this.startPoint = null;
    this.endPoint = null;
    this._isMeasuring = false;
    this.finishedAt = null;
  }

  calculateMeasurements(scaleConverter) {
    if (!this.startPoint || !this.endPoint || !scaleConverter) return null;

    const price1 = scaleConverter.yToPrice(this.startPoint.y);
    const price2 = scaleConverter.yToPrice(this.endPoint.y);
    const time1 = scaleConverter.xToTime(this.startPoint.x);
    const time2 = scaleConverter.xToTime(this.endPoint.x);

    // Validar que tengamos datos válidos
    if (!time1 || !time2 || !price1 || !price2 || price1 === 0) {
      return null;
    }

    // Cálculos
    const priceDiff = price2 - price1;
    const pricePercent = (priceDiff / price1) * 100;
    const timeDiff = time2 - time1;

    // Distancia en píxeles
    const pixelDistance = Math.sqrt(
      Math.pow(this.endPoint.x - this.startPoint.x, 2) +
      Math.pow(this.endPoint.y - this.startPoint.y, 2)
    );

    // Número de velas (aproximado)
    const intervalMs = this.getIntervalMilliseconds(scaleConverter.interval);
    const candleCount = Math.abs(Math.round(timeDiff / intervalMs));

    return {
      price1: priceText(price1, 2),
      price2: priceText(price2, 2),
      priceDiff: priceText(Math.abs(priceDiff), 2),
      pricePercent: pricePercent.toFixed(2),
      pricePercentAbs: Math.abs(pricePercent).toFixed(2),
      timeDiff: this.formatTimeDiff(Math.abs(timeDiff)),
      candleCount: candleCount,
      pixelDistance: pixelDistance.toFixed(0),
      isPositive: priceDiff >= 0
    };
  }

  getIntervalMilliseconds(interval) {
    const map = {
      "1": 60000,
      "3": 180000,
      "5": 300000,
      "15": 900000,
      "30": 1800000,
      "60": 3600000,
      "120": 7200000,
      "240": 14400000,
      "D": 86400000,
      "W": 604800000,
      // 04/12: la suite usa los marcos con su letra ("5m", "1h"...): sin ellos contaba velas de 15 minutos
      "1m": 60000, "3m": 180000, "5m": 300000, "15m": 900000, "30m": 1800000,
      "1h": 3600000, "2h": 7200000, "4h": 14400000, "1d": 86400000, "1D": 86400000,
      "1w": 604800000, "1W": 604800000, "M": 2592000000, "1M": 2592000000
    };
    return map[interval] || 900000;
  }

  formatTimeDiff(milliseconds) {
    const seconds = milliseconds / 1000;
    const minutes = seconds / 60;
    const hours = minutes / 60;
    const days = hours / 24;

    if (days >= 1) return `${days.toFixed(1)} días`;
    if (hours >= 1) return `${hours.toFixed(1)} horas`;
    if (minutes >= 1) return `${Math.floor(minutes)} min`;
    return `${Math.floor(seconds)} seg`;
  }

  render(ctx, scaleConverter) {
    if (!this.startPoint || !this.endPoint) return;

    // Auto-limpiar si pasaron 2 segundos desde que terminó
    if (this.finishedAt && !this._isMeasuring) {
      const elapsed = Date.now() - this.finishedAt;
      if (elapsed > 2000) {
        this.clear();
        return;
      }
    }

    const measurements = this.calculateMeasurements(scaleConverter);
    if (!measurements) return;

    ctx.save();

    // 1. LÍNEA PRINCIPAL (diagonal)
    ctx.strokeStyle = '#2196F3'; // Azul brillante
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(this.startPoint.x, this.startPoint.y);
    ctx.lineTo(this.endPoint.x, this.endPoint.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. LÍNEAS HORIZONTALES (niveles de precio)
    ctx.strokeStyle = 'rgba(33, 150, 243, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);

    // Línea en precio inicial
    ctx.beginPath();
    ctx.moveTo(scaleConverter.marginLeft, this.startPoint.y);
    ctx.lineTo(scaleConverter.marginLeft + scaleConverter.chartWidth, this.startPoint.y);
    ctx.stroke();

    // Línea en precio final
    ctx.beginPath();
    ctx.moveTo(scaleConverter.marginLeft, this.endPoint.y);
    ctx.lineTo(scaleConverter.marginLeft + scaleConverter.chartWidth, this.endPoint.y);
    ctx.stroke();

    ctx.setLineDash([]);

    // 3. CÍRCULOS EN LOS EXTREMOS
    ctx.fillStyle = '#2196F3';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(this.startPoint.x, this.startPoint.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(this.endPoint.x, this.endPoint.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. CAJA DE INFORMACIÓN
    this.renderInfoBox(ctx, measurements);

    ctx.restore();
  }

  renderInfoBox(ctx, m) {
    // Posición del info box (cerca del cursor final)
    let boxX = this.endPoint.x + 15;
    let boxY = this.endPoint.y - 90;

    const boxWidth = 220;
    const boxHeight = 85;

    // Ajustar si se sale de la pantalla
    // Ancho en píxeles CSS: el lienzo tiene los píxeles reales de la pantalla
    if (boxX + boxWidth > (ctx.canvas.clientWidth || ctx.canvas.width)) {
      boxX = this.endPoint.x - boxWidth - 15;
    }
    if (boxY < 0) {
      boxY = this.endPoint.y + 15;
    }

    // Fondo del box (semi-transparente con sombra). La sombra no sigue la escala del lienzo
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 10 * pixelRatio();
    ctx.shadowOffsetX = 2 * pixelRatio();
    ctx.shadowOffsetY = 2 * pixelRatio();

    ctx.fillStyle = 'rgba(33, 150, 243, 0.95)';
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Borde
    ctx.strokeStyle = '#1976D2';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    // Contenido del texto
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';

    const padding = 10;
    let lineY = boxY + padding + 14;

    // Línea 1: Diferencia de precio y porcentaje
    ctx.font = 'bold 13px Arial';
    const sign = m.isPositive ? '+' : '-';
    const percentColor = m.isPositive ? '#4ADE80' : '#F87171';
    ctx.fillText(`${sign}${pricesHidden() ? "" : "$"}${m.priceDiff} (${sign}${m.pricePercentAbs}%)`, boxX + padding, lineY);

    // Línea 2: Rango de precios
    lineY += 18;
    ctx.font = '12px Arial';
    ctx.fillText(`${m.price1} → ${m.price2}`, boxX + padding, lineY);

    // Línea 3: Tiempo
    lineY += 18;
    ctx.fillText(`Tiempo: ${m.timeDiff}`, boxX + padding, lineY);

    // Línea 4: Velas
    lineY += 18;
    ctx.fillText(`Velas: ${m.candleCount}`, boxX + padding, lineY);

    // Texto inferior: instrucción
    ctx.font = '10px Arial';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    const instruction = this._isMeasuring
      ? 'Click rueda nuevamente para finalizar'
      : 'Se auto-limpiará en 2 seg (Esc para cancelar)';
    ctx.fillText(instruction, boxX + padding, boxY + boxHeight - 6);
  }
}

export default MeasurementTool;
