// Arma GUIA_REGLAS_CON_SONNET.pdf desde guia.html con Electron (printToPDF, A4). Correr con el Electron de la suite:
//   <electron.exe> docs/guias/reglas-con-sonnet/pdf.cjs
const path = require('node:path'); const fs = require('node:fs');
const { app, BrowserWindow, session } = require('electron');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { session: session.fromPartition('guia-pdf') } });
  await win.loadFile(path.join(__dirname, 'guia.html'));
  await new Promise(r => setTimeout(r, 1500));
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#8A9099;font-family:Segoe UI">Reglas nuevas para la cocina, con Sonnet · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  const out = path.join(__dirname, '..', 'GUIA_REGLAS_CON_SONNET.pdf');
  fs.writeFileSync(out, pdf);
  console.log('ok', out, pdf.length);
  app.quit();
});
