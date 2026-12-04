// Arma GUIA_AVISOS_TELEGRAM_CORREO.pdf desde guia.html con Electron (printToPDF, A4). Correr con el Electron de la suite:
//   <electron.exe> docs/guias/avisos-telegram-correo/pdf.cjs
const path = require('node:path'); const fs = require('node:fs');
const { app, BrowserWindow, session } = require('electron');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { session: session.fromPartition('guia-pdf') } });
  await win.loadFile(path.join(__dirname, 'guia.html'));
  await new Promise(r => setTimeout(r, 1500));
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#8A9099;font-family:Segoe UI">Avisos por Telegram y correo · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  const out = path.join(__dirname, '..', 'GUIA_AVISOS_TELEGRAM_CORREO.pdf');
  fs.writeFileSync(out, pdf);
  console.log('ok', out, pdf.length);
  app.quit();
});
