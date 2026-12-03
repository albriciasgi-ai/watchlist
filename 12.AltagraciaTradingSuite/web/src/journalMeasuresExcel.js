// journalMeasuresExcel.js - «Medidas a Excel» del informe del Journal (fase 4 de «medir todo en cada trade»,
// 02/12/2026): una hoja «Medidas» con una fila por trade cerrado y una columna por medida y momento (al decidir, al
// abrirse y al cerrarse), con la trayectoria de cada trade; una hoja «Por estrategia» con cada grupo del informe, y una
// «Medidas (catálogo)» con el grupo de cada columna. Lee /api/journal/measures-table, que calcula hasta 8 medidas que
// falten por pedido: se pide otra vez hasta que no falte ninguna (o hasta MAX_ROUNDS).
import { getJson } from './api.js';
import { colombiaDate } from './journalExcel.js';
import { measuresSheet } from './journalMoments.js';

const MAX_ROUNDS = 40;
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2196F3' } };
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' } };

/** Las filas de todas las medidas, pidiendo otra vez mientras falten (cada vuelta calcula hasta 8) */
export async function measuresRows(days, group, onProgress = () => {}, window = '') {
  let data = null;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    data = await getJson(`/api/journal/measures-table?days=${days}&group=${encodeURIComponent(group || '')}${window}`);
    if (!data.pending) break;
    onProgress(`Calculando medidas… faltan ${data.pending}`);
  }
  return data;
}

/** Arma el libro con exceljs (lo recibe para probarlo en node) */
export function measuresWorkbook(ExcelJS, data, groups = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = measuresSheet(data.rows, data.catalog);
  const ws = workbook.addWorksheet('Medidas', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
  ws.addRow(sheet.header);
  ws.getRow(1).eachCell(cell => { cell.fill = HEADER_FILL; cell.font = HEADER_FONT; cell.alignment = { wrapText: true, vertical: 'top' }; });
  ws.getRow(1).height = 60;
  for (const row of sheet.rows) {
    ws.addRow(row.map((v, i) => (i === 6 || i === 7 ? colombiaDate(v) : v)));
  }
  ws.getColumn(7).numFmt = 'yyyy-mm-dd hh:mm';
  ws.getColumn(8).numFmt = 'yyyy-mm-dd hh:mm';
  ws.columns.forEach((col, i) => { col.width = i < sheet.fixed ? 14 : 12; });
  const by = workbook.addWorksheet('Por estrategia');
  by.addRow(['Estrategia', 'Trades', 'Ganadoras', 'Acierto', 'P&L neto', 'R por trade']);
  by.getRow(1).eachCell(cell => { cell.fill = HEADER_FILL; cell.font = HEADER_FONT; });
  for (const g of groups || []) by.addRow([g.label, g.n, g.wins, g.win_rate, g.pnl, g.avg_r]);
  by.getColumn(4).numFmt = '0.0%';
  by.getColumn(1).width = 34;
  const cat = workbook.addWorksheet('Medidas (catálogo)');
  cat.addRow(['Columna', 'Grupo']);
  cat.getRow(1).eachCell(cell => { cell.fill = HEADER_FILL; cell.font = HEADER_FONT; });
  sheet.header.slice(sheet.fixed).forEach((name, i) => cat.addRow([name, sheet.groups[i]]));
  cat.getColumn(1).width = 70;
  cat.getColumn(2).width = 28;
  return { workbook, trades: sheet.rows.length, columns: sheet.header.length };
}

/** Pide las medidas, arma el Excel y lo descarga. Devuelve el nombre del archivo */
export async function exportMeasures({ days, window = '', group, groups, label, onProgress = () => {} }) {
  const data = await measuresRows(days, group, onProgress, window);
  if (!data?.rows?.length) throw new Error('No hay trades cerrados con medidas en el periodo.');
  onProgress('Armando el Excel…');
  const ExcelJS = (await import('exceljs')).default;
  const { workbook } = measuresWorkbook(ExcelJS, data, groups);
  const buffer = await workbook.xlsx.writeBuffer();
  const name = `journal_medidas_${(group || 'todas').replace(/[^A-Za-z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return `${name} · ${data.rows.length} trade${data.rows.length === 1 ? '' : 's'}${data.pending ? ` (faltaron ${data.pending} por calcular)` : ''}${label ? ` · ${label.toLowerCase()}` : ''}`;
}
