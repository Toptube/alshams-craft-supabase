const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('alshamsDesktop', {
  platform: process.platform,
  isDesktop: true,
});
