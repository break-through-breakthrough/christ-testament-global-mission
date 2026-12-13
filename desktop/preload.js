const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ctgmDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  retryConnection: (url) => ipcRenderer.send('ctgm:retry', url),
  openInBrowser: () => ipcRenderer.send('ctgm:open-browser'),
});
