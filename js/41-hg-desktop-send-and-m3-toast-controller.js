
(function () {
  'use strict';

  // Заполнение аватарки и названия чата в Material You тосте быстрого ответа
  function enhanceQuickReplyToast() {
    const rawTrigger = window.triggerDesktopQuickReplyToast;
    if (typeof rawTrigger === 'function' && !rawTrigger.__hgM3Enhanced) {
      const wrapped = function (info) {
        rawTrigger.apply(this, arguments);
        if (!info || !info.chatId) return;
        const avEl = document.getElementById('hgWinQrAvatar');
        const chatEl = document.getElementById('hgWinQrChat');
        const users = (window.hgx && window.hgx.users) ? window.hgx.users() : {};
        const chats = (window.hgx && window.hgx.chats) ? window.hgx.chats() : [];
        const sender = info.senderId ? users[info.senderId] : null;
        const chatObj = chats.find(c => c.id === info.chatId);

        if (chatEl) {
          chatEl.textContent = (chatObj && chatObj.title && info.chatId !== info.senderId)
            ? chatObj.title
            : 'Чат';
        }
        if (avEl) {
          if (sender && sender.avatarUrl && /^(data:image\/|https?:\/\/)/i.test(sender.avatarUrl)) {
            avEl.innerHTML = '<img src="' + sender.avatarUrl.replace(/"/g, '&quot;') + '" alt="" class="w-full h-full object-cover" />';
          } else {
            const name = (sender && sender.displayName) || info.senderName || 'HG';
            const ini = (sender && sender.initials) || name.trim().slice(0, 2).toUpperCase();
            avEl.textContent = ini;
          }
        }
      };
      wrapped.__hgM3Enhanced = true;
      window.triggerDesktopQuickReplyToast = wrapped;
    }
  }

  // Перехват Enter в поле ввода без дублирования
  document.addEventListener('keydown', function (e) {
    const inp = document.getElementById('messageInput');
    if (!inp || document.activeElement !== inp || e.key !== 'Enter') return;

    const sendOnEnter = window.hgx?.settings ? window.hgx.settings().sendOnEnter !== false : true;
    if (sendOnEnter && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof window.sendMessage === 'function') window.sendMessage();
    } else if (!sendOnEnter && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof window.sendMessage === 'function') window.sendMessage();
    }
  }, true);

  // Стабильная отправка: удерживаем отправленное сообщение в sync-снимке до ответа сервера
  const pendingSentMsgs = new Map();
  const rawFetch = window.fetch;
  if (typeof rawFetch === 'function' && !rawFetch.__hgDesktopSyncGuard) {
    window.fetch = async function (url, opts) {
      if (opts && typeof opts.body === 'string' && String(url).includes('api.php')) {
        let parsed = null;
        try { parsed = JSON.parse(opts.body); } catch (e) {}
        if (parsed && parsed.action === 'set' && parsed.collection === 'hg_messages' && parsed.id && parsed.data) {
          pendingSentMsgs.set(parsed.id, { data: parsed.data, ts: Date.now() });
        }
        const resp = await rawFetch.apply(this, arguments);
        if (parsed && parsed.action === 'sync') {
          try {
            const clone = resp.clone();
            const json = await clone.json();
            if (json && json.ok && json.data) {
              const now = Date.now();
              json.data.hg_messages = json.data.hg_messages || {};
              pendingSentMsgs.forEach((entry, id) => {
                if (now - entry.ts < 20000 && !json.data.hg_messages[id]) {
                  json.data.hg_messages[id] = Object.assign({ pending: true }, entry.data);
                }
              });
              return new Response(JSON.stringify(json), {
                status: resp.status,
                statusText: resp.statusText,
                headers: resp.headers
              });
            }
          } catch (e) {}
        }
        return resp;
      }
      return rawFetch.apply(this, arguments);
    };
    window.fetch.__hgDesktopSyncGuard = true;
  }

  function loop() {
    enhanceQuickReplyToast();
    const now = Date.now();
    pendingSentMsgs.forEach((v, k) => {
      if (now - v.ts > 20000) pendingSentMsgs.delete(k);
    });
  }

  // Анимация сердечка и разлетающихся искр при нажатии лайка в ленте
  window.triggerFeedLikeAnim = function (btnEl, isLiked) {
    if (!btnEl) return;
    btnEl.classList.remove('anim-pop', 'anim-unpop');
    void btnEl.offsetWidth;
    btnEl.classList.add(isLiked ? 'anim-pop' : 'anim-unpop');

    if (isLiked) {
      const ring = document.createElement('span');
      ring.className = 'hg-like-ring';
      btnEl.appendChild(ring);
      setTimeout(() => ring.remove(), 520);

      const angles = [-75, -25, 25, 75, 145, -145];
      angles.forEach((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const dist = 16 + (idx % 2) * 5;
        const sp = document.createElement('span');
        sp.className = 'hg-like-spark';
        sp.style.setProperty('--dx', Math.round(Math.cos(rad) * dist) + 'px');
        sp.style.setProperty('--dy', Math.round(Math.sin(rad) * dist) + 'px');
        sp.style.background = idx % 2 === 0 ? '#f43f5e' : '#fbbf24';
        btnEl.appendChild(sp);
        setTimeout(() => sp.remove(), 520);
      });
    }
  };

  setInterval(loop, 500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loop);
  else loop();
})();
