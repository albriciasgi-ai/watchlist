// Puente de la barra y la pagina de estado con el proceso principal (solo esas dos paginas lo cargan)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uni', {
  get: () => ipcRenderer.invoke('uni:get'),
  onState: (cb) => ipcRenderer.on('uni:state', (_e, s) => cb(s)),
  show: (name) => ipcRenderer.send('uni:show', name),
  retry: (name) => ipcRenderer.send('uni:retry', name),
  log: (name) => ipcRenderer.send('uni:log', name),
  reload: (name) => ipcRenderer.send('uni:reload', name),
  extra: () => ipcRenderer.send('uni:extra'),
  quitTest: () => ipcRenderer.send('uni:quit-test'),
});
