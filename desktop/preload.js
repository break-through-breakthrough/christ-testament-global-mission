const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('ctgmDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
