const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, session, desktopCapturer, globalShortcut, powerMonitor, dialog, Notification, net } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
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
  const outPath = path.join(app.getPath('userData'), 'hypermes-notif-icon.png');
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
      req.setHeader('User-Agent', 'HYPERMES-Desktop-Updater');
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
      releaseName: info.releaseName || `HYPERMES v${info.version}`,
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
    title: 'HYPERMES',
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
    const saveDir = path.join(app.getPath('downloads'), 'HYPERMES');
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
  tray.setToolTip('HYPERMES');

  const buildTrayMenu = () => Menu.buildFromTemplate([
    {
      label: 'Открыть HYPERMES (Ctrl+Alt+H)',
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
        const saveDir = path.join(app.getPath('downloads'), 'HYPERMES');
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
      label: 'Выйти из HYPERMES',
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
    tray.setToolTip(n > 0 ? `HYPERMES (${n} непрочитанных)` : 'HYPERMES');
  }
  if (mainWindow) {
    mainWindow.setTitle(n > 0 ? `(${n}) HYPERMES` : 'HYPERMES');
  }
});

ipcMain.on('hg:always-on-top', (_event, flag) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(!!flag);
  }
});

const { screen } = require('electron');
let activeToastWindows = [];

function repositionToastWindows() {
  try {
    const wa = screen.getPrimaryDisplay().workArea;
    const marginX = 16;
    const marginBottom = 14;
    const gap = 10;
    let curY = wa.y + wa.height - marginBottom;

    for (let i = activeToastWindows.length - 1; i >= 0; i--) {
      const win = activeToastWindows[i];
      if (!win || win.isDestroyed()) {
        activeToastWindows.splice(i, 1);
        continue;
      }
      const [, h] = win.getSize();
      curY -= h;
      win.setPosition(Math.round(wa.x + wa.width - 376 - marginX), Math.round(curY), false);
      curY -= gap;
    }
  } catch (e) {}
}

function escapeHtmlMain(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function spawnTelegramDesktopToast(data) {
  const senderName = escapeHtmlMain(String(data.senderName || data.title || 'HYPERMES').slice(0, 60));
  const chatTitle = escapeHtmlMain(String(data.chatTitle || '').slice(0, 60));
  const bodyText = escapeHtmlMain(String(data.body || 'Новое сообщение').slice(0, 260));
  const chatId = String(data.chatId || '');
  const isDark = data.isDark !== false;
  const accent = /^#[0-9a-fA-F]{6}$/.test(data.accentHex || '') ? data.accentHex : '#5865f2';
  const initials = escapeHtmlMain(String(data.initials || (data.senderName || 'H').slice(0, 2)).toUpperCase());
  const avatarUrl = (data.avatarUrl && /^(data:image\/|https?:\/\/)/i.test(data.avatarUrl)) ? data.avatarUrl : '';

  while (activeToastWindows.length >= 3) {
    const oldest = activeToastWindows.shift();
    if (oldest && !oldest.isDestroyed()) {
      try { oldest.close(); } catch (e) {}
    }
  }

  const toastWin = new BrowserWindow({
    width: 376,
    height: 126,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  toastWin.setAlwaysOnTop(true, 'screen-saver');

  const bgCard = isDark ? '#1c1d21' : '#ffffff';
  const borderCol = isDark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.12)';
  const textMain = isDark ? '#f3f4f6' : '#0f172a';
  const textBody = isDark ? '#d1d5db' : '#334155';
  const inputBg = isDark ? '#27292e' : '#f1f5f9';
  const inputBorder = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.10)';

  const avatarHtml = avatarUrl
    ? `<img src="${escapeHtmlMain(avatarUrl)}" alt="" />`
    : `<span>${initials}</span>`;

  const showSubtitle = chatTitle && chatTitle !== senderName;

  const toastHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
  html, body { width: 376px; height: 126px; background: transparent; overflow: hidden; }
  @keyframes slideIn {
    0% { opacity: 0; transform: translateX(28px) scale(0.97); }
    100% { opacity: 1; transform: translateX(0) scale(1); }
  }
  @keyframes slideOut {
    0% { opacity: 1; transform: translateX(0) scale(1); }
    100% { opacity: 0; transform: translateX(28px) scale(0.97); }
  }
  @keyframes shrinkBar {
    0% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
  }
  .card {
    position: relative;
    width: 368px;
    height: 118px;
    margin: 4px;
    border-radius: 16px;
    background: ${bgCard};
    border: 1px solid ${borderCol};
    color: ${textMain};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 11px 13px 10px 15px;
    cursor: pointer;
    overflow: hidden;
    animation: slideIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .card.closing {
    animation: slideOut 0.18s ease forwards;
  }
  .accent-strip {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: ${accent};
  }
  .top-row {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
  }
  .avatar {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: ${accent};
    color: #ffffff;
    font-weight: 700;
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    overflow: hidden;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .meta {
    flex: 1;
    min-width: 0;
  }
  .title-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .sender {
    font-size: 13.5px;
    font-weight: 700;
    color: ${textMain};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chat-pill {
    font-size: 10.5px;
    font-weight: 600;
    color: ${accent};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 1px;
  }
  .msg-text {
    font-size: 12.5px;
    color: ${textBody};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
  }
  .close-btn {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: none;
    background: transparent;
    color: ${textBody};
    font-size: 12px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    opacity: 0.7;
  }
  .close-btn:hover {
    opacity: 1;
    background: rgba(128,128,128,0.18);
  }
  .reply-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 7px;
  }
  .reply-input {
    flex: 1;
    height: 28px;
    border-radius: 9px;
    border: 1px solid ${inputBorder};
    background: ${inputBg};
    color: ${textMain};
    font-size: 12px;
    padding: 0 10px;
    outline: none;
    user-select: text;
  }
  .reply-input:focus {
    border-color: ${accent};
  }
  .send-btn {
    height: 28px;
    padding: 0 11px;
    border-radius: 9px;
    border: none;
    background: ${accent};
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }
  .send-btn:hover {
    filter: brightness(1.08);
  }
  .timer-bar {
    position: absolute;
    left: 4px;
    right: 0;
    bottom: 0;
    height: 2.5px;
    background: ${accent};
    transform-origin: left;
    animation: shrinkBar 6s linear forwards;
  }
</style>
</head>
<body>
  <div id="card" class="card">
    <div class="accent-strip"></div>
    <div class="top-row">
      <div class="avatar">${avatarHtml}</div>
      <div class="meta">
        <div class="title-line">
          <div class="sender">${senderName}</div>
          <button id="closeBtn" class="close-btn" title="Закрыть">✕</button>
        </div>
        ${showSubtitle ? `<div class="chat-pill">${chatTitle}</div>` : ''}
        <div class="msg-text">${bodyText}</div>
      </div>
    </div>
    <div class="reply-row" id="replyBox">
      <input id="replyInput" class="reply-input" type="text" placeholder="Быстрый ответ..." />
      <button id="sendBtn" class="send-btn">Отправить</button>
    </div>
    <div id="timerBar" class="timer-bar"></div>
  </div>
  <script>
    const { ipcRenderer } = require('electron');
    const chatId = ${JSON.stringify(chatId)};
    const card = document.getElementById('card');
    const input = document.getElementById('replyInput');
    const sendBtn = document.getElementById('sendBtn');
    const closeBtn = document.getElementById('closeBtn');
    const timerBar = document.getElementById('timerBar');
    let hovered = false;
    let closed = false;

    function dismiss() {
      if (closed) return;
      closed = true;
      card.classList.add('closing');
      setTimeout(() => ipcRenderer.send('hg:toast-close'), 180);
    }

    let autoTimer = setTimeout(() => { if (!hovered && document.activeElement !== input) dismiss(); }, 6000);

    card.addEventListener('mouseenter', () => {
      hovered = true;
      clearTimeout(autoTimer);
      timerBar.style.animationPlayState = 'paused';
    });
    card.addEventListener('mouseleave', () => {
      hovered = false;
      if (document.activeElement !== input) {
        autoTimer = setTimeout(dismiss, 3500);
      }
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss();
    });

    document.getElementById('replyBox').addEventListener('click', (e) => e.stopPropagation());

    function submitReply() {
      const val = (input.value || '').trim();
      if (!val) return;
      ipcRenderer.send('hg:toast-reply', { chatId, replyText: val });
      dismiss();
    }

    sendBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      submitReply();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitReply();
      } else if (e.key === 'Escape') {
        dismiss();
      }
    });

    card.addEventListener('click', () => {
      ipcRenderer.send('hg:toast-click', { chatId });
      dismiss();
    });
  </script>
</body>
</html>`;

  toastWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(toastHtml));

  toastWin.once('ready-to-show', () => {
    if (toastWin.isDestroyed()) return;
    activeToastWindows.push(toastWin);
    repositionToastWindows();
    toastWin.showInactive();
  });

  toastWin.on('closed', () => {
    activeToastWindows = activeToastWindows.filter(w => w !== toastWin);
    repositionToastWindows();
  });
}

ipcMain.on('hg:toast-close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) win.close();
});

ipcMain.on('hg:toast-click', (_event, data) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
  if (data && data.chatId) {
    sendToRenderer('hg:open-chat', { chatId: data.chatId });
  }
});

ipcMain.on('hg:toast-reply', (_event, data) => {
  if (data && data.chatId && data.replyText) {
    sendToRenderer('hg:notif-reply', {
      chatId: data.chatId,
      replyText: String(data.replyText)
    });
  }
});

ipcMain.on('hg:notify', (_event, data) => {
  if (!data) return;
  try {
    if (mainWindow && (!mainWindow.isVisible() || !mainWindow.isFocused())) {
      mainWindow.flashFrame(true);
    }
    spawnTelegramDesktopToast(data);
  } catch (err) {
    console.warn('Custom Desktop Toast error:', err);
  }
});

app.on('certificate-error', (event, _webContents, reqUrl, _error, _certificate, callback) => {
  if (typeof reqUrl === 'string' && reqUrl.includes('hypermes.space')) {
    event.preventDefault();
    callback(true);
  } else {
    callback(false);
  }
});

ipcMain.handle('hg:api-request', async (_event, opts) => {
  const targetUrl = String(opts?.url || '');
  const method = String(opts?.method || 'GET').toUpperCase();
  const bodyStr = opts?.body ? String(opts.body) : '';

  // family: 4 / 0 (auto); useSni=false отключает SNI (лечит ERR_SSL_UNRECOGNIZED_NAME_ALERT
  // когда домен на хостинге ещё не привязан к SSL-сертификату)
  const doNodeReq = (urlStr, family, useSni, redirects = 0) => new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === 'https:' ? https : http;
    const headers = {
      'Accept': 'application/json',
      'User-Agent': 'HYPERMES-Desktop/1.0'
    };
    if (bodyStr) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(bodyStr);
    }
    const reqOpts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method,
      headers,
      rejectUnauthorized: false
    };
    if (u.protocol === 'https:') reqOpts.servername = useSni ? u.hostname : '';
    if (family) reqOpts.family = family;

    const req = lib.request(reqOpts, (res) => {
      const code = res.statusCode || 0;
      if ([301, 302, 307, 308].includes(code) && res.headers.location && redirects < 4) {
        res.resume();
        const next = new URL(res.headers.location, urlStr).toString();
        doNodeReq(next, family, useSni, redirects + 1).then(resolve, reject);
        return;
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => resolve({ status: code || 200, text: raw }));
    });
    req.setTimeout(15000, () => {
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });

  const attempts = [[4, true], [0, true], [4, false], [0, false]];
  let lastErr = null;
  for (const [family, useSni] of attempts) {
    try {
      return await doNodeReq(targetUrl, family, useSni);
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('Network error: ' + (lastErr && (lastErr.code || lastErr.message) || 'unknown'));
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
    app.setAppUserModelId('com.hypermes.desktop');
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
