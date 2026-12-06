const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, session, desktopCapturer, globalShortcut, powerMonitor, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

let mainWindow = null;
let tray = null;
let isQuitting = false;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createAppIcon(unreadCount = 0) {
  const badge = unreadCount > 0
    ? `<circle cx="50" cy="14" r="12" fill="#ef4444"/><text x="50" y="18.5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="12" fill="#ffffff">${unreadCount > 9 ? '9+' : unreadCount}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <rect x="4" y="4" width="56" height="56" rx="16" fill="#4f46e5"/>
    <text x="32" y="42" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="30" fill="#ffffff">H</text>
    ${badge}
  </svg>`;
  return nativeImage.createFromDataURL('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'));
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hg:event', { channel, payload });
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    sendToRenderer('hg:update-status', { state: 'available', version: info.version });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendToRenderer('hg:update-status', { state: 'progress', percent: progress.percent });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendToRenderer('hg:update-status', { state: 'downloaded', version: info.version });
  });

  autoUpdater.on('error', (err) => {
    console.warn('AutoUpdater error:', err && err.message ? err.message : err);
  });

  setTimeout(() => {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }, 4000);

  setInterval(() => {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }, 2 * 60 * 60 * 1000);
}

function toggleMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
}

function createWindow() {
  const startHidden = process.argv.includes('--hidden');

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 480,
    minHeight: 560,
    title: 'HYPERCHAT',
    backgroundColor: '#121110',
    icon: createAppIcon(0),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'display-capture'];
    callback(allowed.includes(permission));
  });

  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
      if (sources && sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    }).catch(() => callback({}));
  });

  session.defaultSession.on('will-download', (_event, item) => {
    const saveDir = path.join(app.getPath('downloads'), 'HYPERCHAT');
    try { fs.mkdirSync(saveDir, { recursive: true }); } catch (e) {}
    item.setSavePath(path.join(saveDir, item.getFilename()));
  });

  mainWindow.loadFile('index.html');

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  tray = new Tray(createAppIcon(0));
  tray.setToolTip('HYPERCHAT');

  const buildTrayMenu = () => Menu.buildFromTemplate([
    {
      label: 'Открыть HYPERCHAT (Ctrl+Alt+H)',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: 'Вкл/Выкл микрофон (Ctrl+Shift+M)',
      click: () => sendToRenderer('hg:toggle-mute', {})
    },
    {
      label: 'Открыть папку загрузок',
      click: () => {
        const saveDir = path.join(app.getPath('downloads'), 'HYPERCHAT');
        try { fs.mkdirSync(saveDir, { recursive: true }); } catch (e) {}
        shell.openPath(saveDir);
      }
    },
    { type: 'separator' },
    {
      label: 'Запускать свёрнутым при старте Windows',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (menuItem) => {
        app.setLoginItemSettings({
          openAtLogin: menuItem.checked,
          args: menuItem.checked ? ['--hidden'] : []
        });
      }
    },
    {
      label: 'Проверить обновления',
      click: () => {
        if (app.isPackaged) {
          autoUpdater.checkForUpdatesAndNotify().catch(() => {});
        } else {
          dialog.showMessageBox({ message: 'Проверка обновлений работает в собранном .exe приложении.' });
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Выйти из HYPERCHAT',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

ipcMain.on('hg:set-unread', (_event, count) => {
  const n = Number(count) || 0;
  if (tray) {
    tray.setImage(createAppIcon(n));
    tray.setToolTip(n > 0 ? `HYPERCHAT (${n} непрочитанных)` : 'HYPERCHAT');
  }
  if (mainWindow) {
    mainWindow.setTitle(n > 0 ? `(${n}) HYPERCHAT` : 'HYPERCHAT');
  }
});

ipcMain.on('hg:always-on-top', (_event, flag) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(!!flag);
  }
});

ipcMain.on('hg:notify', (_event, data) => {
  if (!data || !Notification.isSupported()) return;
  const notif = new Notification({
    title: data.title || 'HYPERCHAT',
    body: data.body || 'Новое сообщение',
    icon: createAppIcon(0),
    hasReply: true,
    replyPlaceholder: 'Быстрый ответ...'
  });
  notif.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    sendToRenderer('hg:notif-reply', { chatId: data.chatId, replyText: '' });
  });
  notif.on('reply', (_ev, replyText) => {
    sendToRenderer('hg:notif-reply', { chatId: data.chatId, replyText: replyText || '' });
  });
  notif.show();
});

ipcMain.on('hg:install-update', () => {
  if (app.isPackaged) {
    isQuitting = true;
    autoUpdater.quitAndInstall();
  }
});

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.hyperchat.desktop');
  }
  createWindow();
  createTray();
  setupAutoUpdater();

  globalShortcut.register('CommandOrControl+Alt+H', () => {
    toggleMainWindow();
  });
  globalShortcut.register('CommandOrControl+Shift+M', () => {
    sendToRenderer('hg:toggle-mute', {});
  });

  powerMonitor.on('lock-screen', () => {
    sendToRenderer('hg:system-lock', {});
  });
  powerMonitor.on('suspend', () => {
    sendToRenderer('hg:system-lock', {});
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
