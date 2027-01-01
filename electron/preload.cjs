const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('alshamsDesktop', {
  platform: process.platform,
  isDesktop: true,
  onMainError: (cb) => {
    if (typeof cb !== 'function') return;
    ipcRenderer.on('main-process-error', (_e, payload) => cb(payload));
  },
  auth: {
    beginOAuthFlow: () => ipcRenderer.invoke('desktop-oauth-begin'),
    openExternalUrl: (url) => ipcRenderer.invoke('desktop-oauth-open-external', url),
    consumePendingCallback: () => ipcRenderer.invoke('desktop-oauth-consume'),
    onCallback: (cb) => {
      if (typeof cb !== 'function') return () => {};
      const handler = (_e, payload) => cb(payload);
      ipcRenderer.on('desktop-oauth-callback', handler);
      return () => ipcRenderer.removeListener('desktop-oauth-callback', handler);
    },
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
