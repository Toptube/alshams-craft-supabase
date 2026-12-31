const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('alshamsDesktop', {
  platform: process.platform,
  isDesktop: true,
  onMainError: (cb) => {
    if (typeof cb !== 'function') return;
    ipcRenderer.on('main-process-error', (_e, payload) => cb(payload));
  },
});
