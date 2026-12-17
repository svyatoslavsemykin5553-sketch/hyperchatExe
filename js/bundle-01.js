/* === 24-block.js === */
try {

    (function () {
      var C = window.Capacitor;
      if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
      var P = C.Plugins || {};
      try { if (P.StatusBar) { var cs = getComputedStyle(document.documentElement); P.StatusBar.setBackgroundColor({ color: (cs.getPropertyValue('--md-s') || '#141218').trim() }); } } catch (e) {}
      try {
        if (P.App) P.App.addListener('backButton', function () {
          var hidden = function (id) { var el = document.getElementById(id); return !el || el.classList.contains('hidden'); };
          if (!hidden('callOverlay')) return;
          if (!hidden('chatContextMenu')) { document.getElementById('chatContextMenu').classList.add('hidden'); return; }
          if (!hidden('msgContextMenu')) { document.getElementById('msgContextMenu').classList.add('hidden'); return; }
          if (!hidden('attachPlusPopover')) { document.getElementById('attachPlusPopover').classList.add('hidden'); return; }
          if (!hidden('pollModal') && window.closePollModal) return window.closePollModal();
          if (!hidden('forwardModal') && window.closeForwardModal) return window.closeForwardModal();
          if (!hidden('confirmChatModal') && window.closeConfirmChatModal) return window.closeConfirmChatModal();
          if (!hidden('createChatModal') && window.closeCreateChatModal) return window.closeCreateChatModal();
          if (!hidden('mediaLightbox') && window.closeMediaLightbox) return window.closeMediaLightbox();
          if (!hidden('rightInfoPanel') && window.closeInfoPanel) return window.closeInfoPanel();
          if (!hidden('settingsModal') && window.closeSettingsModal) return window.closeSettingsModal();
          if (!hidden('adminModal') && window.closeAdminModal) return window.closeAdminModal();
          if (!hidden('drawerOverlay') && window.closeDrawer) return window.closeDrawer();
          var side = document.getElementById('leftSidebar');
          var chatOpen = !hidden('chatArea') && side && side.classList.contains('hidden');
          if (chatOpen && window.mobileBackToList) return window.mobileBackToList();
          P.App.minimizeApp();
        });
      } catch (e) {}
      try {
        var PN = P.PushNotifications;
        if (PN) {
          PN.requestPermissions().then(function (perm) {
            if (perm && perm.receive === 'granted') {
              return PN.register();
            }
          }).catch(function (err) { console.warn('Push perm error:', err); });

          PN.addListener('registration', function (tokenObj) {
            if (tokenObj && tokenObj.value && window.saveAndroidFcmToken) {
              window.saveAndroidFcmToken(tokenObj.value);
            }
          });

          PN.addListener('registrationError', function (err) {
            console.warn('Push reg error:', err);
          });

          PN.addListener('pushNotificationReceived', function (notif) {
            var data = notif && notif.data ? notif.data : {};
            var pushedAt = Number(data.timestamp || data.createdAt || data.sentAt || 0);
            if (pushedAt && pushedAt < 1000000000000) pushedAt *= 1000;
            if (pushedAt && Date.now() - pushedAt > 120000) return;
            var incomingChatId = data.chatId || data.chat_id || '';
            if (incomingChatId && window.activeChatId === incomingChatId && !document.hidden) {
              return;
            }
            if (window.showToast && notif && (notif.title || notif.body)) {
              window.showToast((notif.title ? notif.title + ': ' : '') + (notif.body || ''), 'info');
            }
          });

          PN.addListener('pushNotificationActionPerformed', function (action) {
            var data = action && action.notification && action.notification.data ? action.notification.data : {};
            if (window.handlePushNotificationOpen) {
              window.handlePushNotificationOpen(data);
            }
          });
        }
      } catch (e) { console.warn('Push init error:', e); }
    })();
  
;} catch (e) { console.error("24-block.js", e); }
/* === 25-android-drawer-accounts.js === */
try {

(function () {
  function getList() {
    try { return JSON.parse(localStorage.getItem('dc_accounts') || '[]') || []; } catch (e) { return []; }
  }
  function getCurId() {
    try { return (JSON.parse(localStorage.getItem('hyperchat_session_v1') || 'null') || {}).userId || ''; } catch (e) { return ''; }
  }
  function switchAcc(targetId) {
    if (!targetId || targetId === getCurId()) return;
    if(typeof window.switchAccountInstant==='function'){window.switchAccountInstant(targetId);return;}
    const v = JSON.stringify({ userId: targetId, loginAt: Date.now(), lastSeen: Date.now() });
    localStorage.setItem('hyperchat_session_v1', v);
    try { sessionStorage.setItem('hyperchat_session_v1', v); } catch (e) {}
    localStorage.setItem('hyperchat_last_login_v1', targetId);
    location.reload();
  }
  function renderDrawerAccounts() {
    const box = document.getElementById('androidAccountSwitcher');
    if (!box) return;
    const cur = getCurId();
    const list = getList();
    if (!cur) return;
    box.innerHTML = `
      <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:currentColor;margin-bottom:4px">Аккаунты (${list.length}/3)</div>
      ${list.map(acc => {
        const active = acc.userId === cur;
        return `
          <button type="button" data-acc-id="${acc.userId}" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:8px;border:0;cursor:pointer;text-align:left;background:${active ? 'rgba(88,101,242,.24)' : 'rgba(255,255,255,.04)'};color:#dbdee1;font-size:12px;font-weight:${active ? '700' : '500'}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${String(acc.name || acc.userId).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";")} <span style="color:currentColor;font-size:11px">${String(acc.handle || '').replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";")}</span></span>
            <span style="font-size:10px;font-weight:800;color:${active ? '#a5b4fc' : 'currentColor'}">${active ? 'АКТИВЕН' : 'ВОЙТИ'}</span>
          </button>
        `;
      }).join('')}
      ${list.length < 3 ? `
        <button type="button" id="androidAddAccountBtn" style="width:100%;margin-top:2px;padding:7px 9px;border-radius:8px;border:1px dashed rgba(255,255,255,.16);background:transparent;color:currentColor;font-size:11px;font-weight:700;cursor:pointer">+ Добавить аккаунт</button>
      ` : ''}
    `;
    box.querySelectorAll('[data-acc-id]').forEach(btn => {
      btn.onclick = () => switchAcc(btn.dataset.accId);
    });
    const addBtn = box.querySelector('#androidAddAccountBtn');
    if (addBtn) {
      addBtn.onclick = () => {
        if (window.closeDrawer) window.closeDrawer();
        if (window.logout) window.logout();
      };
    }
  }
  setInterval(renderDrawerAccounts, 1200);
  document.addEventListener('DOMContentLoaded', renderDrawerAccounts);
})();

;} catch (e) { console.error("25-android-drawer-accounts.js", e); }
