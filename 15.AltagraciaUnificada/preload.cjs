// Puente de la barra, la pagina de estado y el visor del registro con el proceso principal (solo esas paginas lo cargan)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('uni', {
  get: () => ipcRenderer.invoke('uni:get'),
  onState: (cb) => ipcRenderer.on('uni:state', (_e, s) => cb(s)),
  show: (name) => ipcRenderer.send('uni:show', name),
  retry: (name) => ipcRenderer.send('uni:retry', name),
  log: (name) => ipcRenderer.send('uni:log', name),
  menu: (name) => ipcRenderer.send('uni:menu', name),
  readLog: (name) => ipcRenderer.invoke('uni:readLog', name),
  openLogFile: (name) => ipcRenderer.send('uni:openLogFile', name),
  reload: (name) => ipcRenderer.send('uni:reload', name),
  extra: () => ipcRenderer.send('uni:extra'),
  appMenu: (label, x, y) => ipcRenderer.send('uni:appmenu', label, x, y),
  mainMenu: (x, y) => ipcRenderer.send('uni:mainmenu', x, y),
  quitTest: () => ipcRenderer.send('uni:quit-test'),
  actionTest: (name, action) => ipcRenderer.invoke('uni:action-test', name, action),
});
