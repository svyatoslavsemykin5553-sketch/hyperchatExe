const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hgDesktop', {
  isDesktop: true,
  apiRequest: (opts) => ipcRenderer.invoke('hg:api-request', opts),
  platform: process.platform,
  setUnreadCount: (count) => ipcRenderer.send('hg:set-unread', count),
  showNativeNotification: (data) => ipcRenderer.send('hg:notify', data),
  checkForUpdates: () => ipcRenderer.invoke('hg:check-update'),
  getUpdateState: () => ipcRenderer.invoke('hg:get-update-state'),
  openReleasesPage: (url) => ipcRenderer.send('hg:open-external', url || 'https://github.com/svyatoslavsemykin5553-sketch/hypermesExe/releases'),
  installUpdate: () => ipcRenderer.send('hg:install-update'),
  focusWindow: () => ipcRenderer.send('hg:focus-window'),
  onEvent: (callback) => {
    ipcRenderer.on('hg:event', (_event, data) => {
      if (data && data.channel) callback(data.channel, data.payload);
    });
  }
});
