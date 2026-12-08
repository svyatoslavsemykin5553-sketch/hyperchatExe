const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, session, desktopCapturer, globalShortcut, powerMonitor, dialog, Notification, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let cachedPngIconPath = null;
let lastUpdateInfo = {
  state: 'idle',
  currentVersion: app.getVersion(),
  latestVersion: app.getVersion(),
  percent: 0,
  message: 'Нажмите «Проверить обновления», чтобы сверить версию с GitHub Releases.'
};

const REPO_OWNER = 'svyatoslavsemykin5553-sketch';
const REPO_NAME = 'hyperchatExe';

// Защита от запуска дубликатов программы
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

function getAppPngIconPath() {
  if (cachedPngIconPath && fs.existsSync(cachedPngIconPath)) return cachedPngIconPath;
  const repoPng = path.join(__dirname, 'icon.png');
  if (fs.existsSync(repoPng)) {
    cachedPngIconPath = repoPng;
    return repoPng;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect x="8" y="8" width="112" height="112" rx="32" fill="#4f46e5"/>
    <text x="64" y="86" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="68" fill="#ffffff">H</text>
  </svg>`;
  const img = nativeImage.createFromDataURL('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')).resize({ width: 128, height: 128 });
  const outPath = path.join(app.getPath('userData'), 'hyperchat-notif-icon.png');
  try {
    fs.writeFileSync(outPath, img.toPNG());
    cachedPngIconPath = outPath;
    return outPath;
  } catch (e) {
    return undefined;
  }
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

function emitUpdateState(patch) {
  lastUpdateInfo = {
    ...lastUpdateInfo,
    currentVersion: app.getVersion(),
    ...patch
  };
  sendToRenderer('hg:update-status', lastUpdateInfo);
}

function fetchLatestGitHubReleaseInfo() {
  return new Promise((resolve) => {
    try {
      const req = net.request({
        method: 'GET',
        url: `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`
      });
      req.setHeader('User-Agent', 'HYPERCHAT-Desktop-Updater');
      req.setHeader('Accept', 'application/vnd.github+json');
      let body = '';
      req.on('response', (res) => {
        res.on('data', (chunk) => { body += chunk.toString('utf8'); });
        res.on('end', () => {
          if (res.statusCode === 200) {
            try {
              const data = JSON.parse(body);
              resolve({ ok: true, release: data });
              return;
            } catch (e) {}
          }
          resolve({ ok: false, statusCode: res.statusCode });
        });
      });
      req.on('error', () => resolve({ ok: false }));
      req.end();
    } catch (e) {
      resolve({ ok: false });
    }
  });
}

async function checkForUpdatesNow() {
  emitUpdateState({
    state: 'checking',
    percent: 0,
    message: `Проверяем релизы в ${REPO_OWNER}/${REPO_NAME}...`
  });

  if (!app.isPackaged) {
    const gh = await fetchLatestGitHubReleaseInfo();
    if (gh.ok && gh.release) {
      const tagVer = String(gh.release.tag_name || gh.release.name || '').replace(/^v/i, '');
      emitUpdateState({
        state: 'dev-info',
        latestVersion: tagVer || app.getVersion(),
        releaseUrl: gh.release.html_url || `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`,
        releaseName: gh.release.name || gh.release.tag_name || 'Release',
        message: `Режим разработки (не упакован .exe). Последний релиз на GitHub: ${gh.release.tag_name || 'найден'}.`
      });
    } else {
      emitUpdateState({
        state: 'dev-info',
        latestVersion: app.getVersion(),
        releaseUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`,
        message: 'Вы запущены из исходников (не .exe). В собранном .exe автообновление работает через GitHub Releases.'
      });
    }
    return lastUpdateInfo;
  }

  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    const gh = await fetchLatestGitHubReleaseInfo();
    if (gh.ok && gh.release) {
      const tagVer = String(gh.release.tag_name || gh.release.name || '').replace(/^v/i, '');
      emitUpdateState({
        state: 'up-to-date',
        latestVersion: tagVer || app.getVersion(),
        releaseUrl: gh.release.html_url || `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`,
        message: `Установлена актуальная версия v${app.getVersion()} (релиз ${gh.release.tag_name || ''}).`
      });
    } else {
      emitUpdateState({
        state: 'error',
        releaseUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`,
        message: 'Не удалось проверить релизы на GitHub. Проверьте интернет или наличие опубликованного Release.'
      });
    }
  }
  return lastUpdateInfo;
}

function setupAutoUpdater() {
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: REPO_OWNER,
    repo: REPO_NAME
  });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    emitUpdateState({
      state: 'checking',
      message: 'Поиск новой версии на GitHub...'
    });
  });

  autoUpdater.on('update-available', (info) => {
    emitUpdateState({
      state: 'available',
      latestVersion: info.version || '',
      percent: 0,
      releaseName: info.releaseName || `HYPERCHAT v${info.version}`,
      message: `Найдена версия v${info.version}. Загружаем пакет...`
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    emitUpdateState({
      state: 'up-to-date',
      latestVersion: (info && info.version) || app.getVersion(),
      percent: 100,
      message: `У вас установлена последняя версия v${app.getVersion()}.`
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = Math.min(100, Math.max(0, Math.round(progress.percent || 0)));
    emitUpdateState({
      state: 'downloading',
      percent: pct,
      message: `Скачивание обновления: ${pct}%`
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitUpdateState({
      state: 'downloaded',
      latestVersion: (info && info.version) || '',
      percent: 100,
      message: `Версия v${(info && info.version) || ''} скачана и готова к установке.`
    });
  });

  autoUpdater.on('error', (err) => {
    emitUpdateState({
      state: 'error',
      message: (err && err.message) ? `Ошибка обновления: ${err.message}` : 'Ошибка при проверке обновлений.'
    });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      checkForUpdatesNow().catch(() => {});
    }, 4000);

    setInterval(() => {
      checkForUpdatesNow().catch(() => {});
    }, 2 * 60 * 60 * 1000);
  }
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
    icon: getAppPngIconPath() || createAppIcon(0),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true
    }
  });

  mainWindow.webContents.on('will-navigate', (event, navUrl) => {
    if (!navUrl.startsWith('file://')) {
      event.preventDefault();
      if (navUrl.startsWith('https://') || navUrl.startsWith('http://')) {
        shell.openExternal(navUrl);
      }
    }
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const isLocal = (webContents.getURL() || '').startsWith('file://');
    const allowed = ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'display-capture'];
    callback(isLocal && allowed.includes(permission));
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
    const safeFileName = path.basename(item.getFilename() || 'file');
    item.setSavePath(path.join(saveDir, safeFileName));
  });

  mainWindow.loadFile('index.html');

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) {
      mainWindow.show();
    }
  });

  mainWindow.on('focus', () => {
    mainWindow.flashFrame(false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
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
      label: 'Заблокировать PIN-кодом',
      click: () => sendToRenderer('hg:system-lock', {})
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
      label: 'Окно обновлений',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
        sendToRenderer('hg:open-update-modal', lastUpdateInfo);
        checkForUpdatesNow().catch(() => {});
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

ipcMain.on('hg:focus-window', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
});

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

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSenderAvatarPng(data) {
  try {
    const dir = path.join(app.getPath('userData'), 'notif-avatars');
    fs.mkdirSync(dir, { recursive: true });
    const safeKey = String(data.senderId || data.senderName || 'user').replace(/[^a-z0-9_-]/gi, '_').slice(0, 32);
    const outFile = path.join(dir, `av_${safeKey}.png`);

    if (data.avatarUrl && typeof data.avatarUrl === 'string' && data.avatarUrl.startsWith('data:image/')) {
      const img = nativeImage.createFromDataURL(data.avatarUrl);
      if (!img.isEmpty()) {
        fs.writeFileSync(outFile, img.resize({ width: 96, height: 96 }).toPNG());
        return outFile;
      }
    }

    const bgHex = /^#[0-9a-fA-F]{6}$/.test(data.accentHex || '') ? data.accentHex : '#4f46e5';
    const initials = escapeXml(String(data.initials || (data.senderName || 'H').slice(0, 2)).toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
      <rect x="0" y="0" width="96" height="96" rx="48" fill="${bgHex}"/>
      <text x="48" y="61" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="36" fill="#ffffff">${initials}</text>
    </svg>`;
    const img = nativeImage.createFromDataURL('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')).resize({ width: 96, height: 96 });
    fs.writeFileSync(outFile, img.toPNG());
    return outFile;
  } catch (e) {
    return getAppPngIconPath();
  }
}

ipcMain.on('hg:notify', (_event, data) => {
  if (!data) return;
  try {
    if (mainWindow && (!mainWindow.isVisible() || !mainWindow.isFocused())) {
      mainWindow.flashFrame(true);
    }
    if (!Notification.isSupported()) return;

    const senderName = String(data.senderName || data.title || 'HYPERCHAT').slice(0, 80);
    const chatTitle = String(data.chatTitle || '').slice(0, 80);
    const bodyText = String(data.body || 'Новое сообщение').slice(0, 240);
    const avatarPath = buildSenderAvatarPng(data);

    const notifOpts = {
      title: senderName,
      subtitle: chatTitle && chatTitle !== senderName ? chatTitle : '',
      body: bodyText,
      silent: false
    };
    if (avatarPath) notifOpts.icon = avatarPath;

    // Telegram-style Windows 10/11 custom Toast XML with circular avatar & inline quick-reply input
    if (process.platform === 'win32') {
      const imgTag = avatarPath
        ? `<image placement="appLogoOverride" hint-crop="circle" src="file:///${avatarPath.replace(/\\/g, '/')}"/>`
        : '';
      const attrTag = (chatTitle && chatTitle !== senderName)
        ? `<text placement="attribution">${escapeXml(chatTitle)}</text>`
        : `<text placement="attribution">HYPERCHAT</text>`;

      notifOpts.toastXml = `
        <toast launch="openChat:${escapeXml(data.chatId || '')}">
          <visual>
            <binding template="ToastGeneric">
              ${imgTag}
              <text>${escapeXml(senderName)}</text>
              <text>${escapeXml(bodyText)}</text>
              ${attrTag}
            </binding>
          </visual>
          <actions>
            <input id="replyInput" type="text" placeHolderContent="Написать ответ..."/>
            <action content="Отправить" activationType="foreground" arguments="reply:${escapeXml(data.chatId || '')}" hint-inputId="replyInput"/>
          </actions>
        </toast>
      `;
    }

    const notif = new Notification(notifOpts);

    notif.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      }
      sendToRenderer('hg:open-chat', { chatId: data.chatId });
    });

    notif.on('action', (_ev, index) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      }
      sendToRenderer('hg:open-chat', { chatId: data.chatId });
    });

    notif.on('reply', (_ev, replyText) => {
      sendToRenderer('hg:notif-reply', {
        chatId: data.chatId,
        replyText: String(replyText || '')
      });
    });

    notif.show();
  } catch (err) {
    console.warn('Windows Notification error:', err);
  }
});

ipcMain.handle('hg:check-update', async () => {
  return await checkForUpdatesNow();
});

ipcMain.handle('hg:get-update-state', async () => {
  return { ...lastUpdateInfo, currentVersion: app.getVersion() };
});

ipcMain.on('hg:open-external', (_event, targetUrl) => {
  if (typeof targetUrl === 'string' && (targetUrl.startsWith('https://') || targetUrl.startsWith('http://'))) {
    shell.openExternal(targetUrl);
  }
});

ipcMain.on('hg:install-update', () => {
  isQuitting = true;
  if (app.isPackaged) {
    autoUpdater.quitAndInstall(false, true);
  } else {
    app.exit(0);
  }
});

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.hyperchat.desktop');
  }
  getAppPngIconPath();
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
  setInterval(() => {
    try {
      if (powerMonitor.getSystemIdleTime() >= 300) {
        sendToRenderer('hg:system-lock', {});
      }
    } catch (e) {}
  }, 30000);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.exit(0);
  }
});
