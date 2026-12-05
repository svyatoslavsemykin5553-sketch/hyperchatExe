const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hgDesktop', {
  isDesktop: true,
  platform: process.platform,
  setUnreadCount: (count) => ipcRenderer.send('hg:set-unread', count)
});
