const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('alshamsDesktop', {
  platform: process.platform,
  isDesktop: true,
  onMainError: (cb) => {
    if (typeof cb !== 'function') return;
    ipcRenderer.on('main-process-error', (_e, payload) => cb(payload));
  },
  updater: {
    getState: () => ipcRenderer.invoke('desktop-update-get-state'),
    checkForUpdates: () => ipcRenderer.invoke('desktop-update-check'),
    installUpdate: () => ipcRenderer.invoke('desktop-update-install'),
    onStateChange: (cb) => {
      if (typeof cb !== 'function') return () => {};
      const handler = (_e, payload) => cb(payload);
      ipcRenderer.on('desktop-update-state', handler);
      return () => ipcRenderer.removeListener('desktop-update-state', handler);
    },
  },
});
