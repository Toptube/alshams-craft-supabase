const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('updateChip', {
  onState: (cb) => ipcRenderer.on('update-state', (_e, s) => cb(s)),
  act: () => ipcRenderer.send('update-chip-action'),
});
