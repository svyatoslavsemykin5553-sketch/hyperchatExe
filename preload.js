const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hgDesktop', {
  isDesktop: true,
  platform: process.platform,
  setUnreadCount: (count) => ipcRenderer.send('hg:set-unread', count),
  toggleAlwaysOnTop: (flag) => ipcRenderer.send('hg:always-on-top', flag),
  showNativeNotification: (data) => ipcRenderer.send('hg:notify', data),
  installUpdate: () => ipcRenderer.send('hg:install-update'),
  onEvent: (callback) => {
    ipcRenderer.on('hg:event', (_event, data) => {
      if (data && data.channel) callback(data.channel, data.payload);
    });
  }
});
