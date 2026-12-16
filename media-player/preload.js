const { contextBridge, ipcRenderer } = require('electron');

const api = {
  openFiles: () => ipcRenderer.invoke('dialog:openFiles'),
  openFolder: () => ipcRenderer.invoke('dialog:openFolder'),
  saveFile: (name, filters) => ipcRenderer.invoke('dialog:saveFile', name, filters),
  readDirRecursive: (dir) => ipcRenderer.invoke('fs:readDirRecursive', dir),
  readFileBase64: (p) => ipcRenderer.invoke('fs:readFileBase64', p),
  readFileText: (p) => ipcRenderer.invoke('fs:readFileText', p),
  writeFile: (p, content, enc) => ipcRenderer.invoke('fs:writeFile', p, content, enc),
  exists: (p) => ipcRenderer.invoke('fs:exists', p),
  stat: (p) => ipcRenderer.invoke('fs:stat', p),
  storeGet: (k) => ipcRenderer.invoke('store:get', k),
  storeSet: (k, v) => ipcRenderer.invoke('store:set', k, v),
  storeGetAll: () => ipcRenderer.invoke('store:getAll'),
  fullscreen: (v) => ipcRenderer.invoke('window:fullscreen', v),
  alwaysOnTop: (v) => ipcRenderer.invoke('window:alwaysOnTop', v),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  setBounds: (b) => ipcRenderer.invoke('window:setBounds', b),
  getBounds: () => ipcRenderer.invoke('window:getBounds'),
  setTitle: (t) => ipcRenderer.invoke('window:setTitle', t),
  openExternal: (u) => ipcRenderer.invoke('shell:openExternal', u),
  showItem: (p) => ipcRenderer.invoke('shell:showItem', p),
  screenshotSave: (dataUrl) => ipcRenderer.invoke('screenshot:save', dataUrl),
  recordSave: (b64, ext) => ipcRenderer.invoke('record:save', b64, ext),
  autostartGet: () => ipcRenderer.invoke('autostart:get'),
  autostartSet: (v) => ipcRenderer.invoke('autostart:set', v),
  onMediaKey: (cb) => ipcRenderer.on('media-key', (e, k) => cb(k)),
};

contextBridge.exposeInMainWorld('mp', api);