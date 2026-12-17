/* === 30-hg-desktop-all-polish-controller-v8.js === */
try {

(function () {
  const LS = window.localStorage;
  const TAGS_KEY = 'hg_known_hashtags_v1';
  const FEED_FILTER_KEY = 'hg_feed_topic_tag_filter_v1';
  let isTopicTagBarOpen = false;

  /* === 1. TELEGRAM-STYLE BOTTOM-RIGHT POPUP + SYSTEM/ELECTRON NOTIFICATION === */
  function ensureBottomRightStack() {
    let stack = document.getElementById('hgBottomRightToastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'hgBottomRightToastStack';
      document.body.appendChild(stack);
    }
    return stack;
  }

  function jumpToNotificationChat(chatId) {
    if (!chatId) return;
    try { window.focus && window.focus(); } catch (e) {}
    try {
      if (window.hgDesktop && typeof window.hgDesktop.focusWindow === 'function') {
        window.hgDesktop.focusWindow();
      }
      if (window.electronAPI && typeof window.electronAPI.showWindow === 'function') {
        window.electronAPI.showWindow();
      }
    } catch (e) {}
    if (typeof window.selectChat === 'function') {
      window.selectChat(chatId);
    }
  }

  try {
    if (window.hgDesktop && typeof window.hgDesktop.onEvent === 'function') {
      window.hgDesktop.onEvent(async function (channel, payload) {
        if (!payload || !payload.chatId) return;
        if (channel === 'hg:notif-read') { window.hgMarkChatRead?.(payload.chatId); return; }
        if (channel === 'hg:notif-reply' && payload.replyText && String(payload.replyText).trim()) {
          const replyStr = String(payload.replyText).trim();
          if (typeof window.selectChat === 'function') window.selectChat(payload.chatId);
          const inp = document.getElementById('messageInput');
          if (inp && typeof window.sendMessage === 'function') {
            inp.value = replyStr;
            await window.sendMessage();
          }
          return;
        }
        if (channel === 'hg:open-chat' || channel === 'hg:notif-reply') {
          jumpToNotificationChat(payload.chatId);
        }
      });
    }
  } catch (e) {}

  window.triggerDesktopQuickReplyToast = function (payload) {
      if (payload && payload.timestamp && Date.now() - payload.timestamp > 120000) return;
    if (!payload || !payload.chatId) return;
    const chatId = String(payload.chatId);
    // Do not show popup if already viewing that exact chat while window is focused
    if (chatId === window.activeChatId && !document.hidden && document.hasFocus()) {
      return;
    }

    const senderName = String(payload.senderName || 'Пользователь');
    const msgText = String(payload.text || 'Новое сообщение');
    const apiObj = window.__hgExposeApi && window.__hgExposeApi();
    const chatObj = apiObj?.chatsMap?.[chatId];
    const senderObj = apiObj?.usersMap?.[payload.senderId];
    const chatTitle = chatObj?.title || (chatObj?.type === 'dm' ? senderName : 'Чат');
    const initials = (payload.initials || senderObj?.initials || senderName.slice(0, 2) || 'HG').toUpperCase();
    let avUrl = payload.avatarUrl || senderObj?.avatarUrl || '';
    if (avUrl && !/^(data:|https?:)/i.test(avUrl)) avUrl = '';
    const bc = document.body.classList;
    const [toastBg, toastFg] = bc.contains('dc-light') ? ['#ffffff', '#17181c']
      : bc.contains('dc-onyx') ? ['#0b0b0e', '#f2f3f5']
      : bc.contains('dc-ash') ? ['#323339', '#f2f3f5'] : ['#1e1f22', '#eeeeee'];

    // Trigger ONLY the native Windows OS notification (Telegram-style custom toast in main.js)
    const accentHex = getComputedStyle(document.documentElement).getPropertyValue('--hg-accent').trim() || '#4f46e5';
    const isDarkTheme = document.documentElement.classList.contains('dark');
    try {
      if (window.hgDesktop && typeof window.hgDesktop.showNativeNotification === 'function') {
        window.hgDesktop.showNativeNotification({
          chatId: chatId,
          senderId: payload.senderId || '',
          senderName: senderName,
          chatTitle: chatTitle,
          title: `${senderName} • ${chatTitle}`,
          body: msgText,
          avatarUrl: avUrl,
          initials: initials,
          accentHex: accentHex,
          isDark: isDarkTheme,
          bg: toastBg,
          fg: toastFg
        });
      } else if ('Notification' in window) {
        const fireNative = () => {
          const n = new Notification(`${senderName} • ${chatTitle}`, {
            body: msgText,
            tag: 'hg_msg_' + chatId
          });
          n.onclick = function () {
            jumpToNotificationChat(chatId);
            n.close();
          };
          setTimeout(() => { try { n.close(); } catch (e) {} }, 6000);
        };
        if (Notification.permission === 'granted') {
          fireNative();
        } else if (Notification.permission === 'default') {
          Notification.requestPermission().then(perm => {
            if (perm === 'granted') fireNative();
          }).catch(() => {});
        }
      }
    } catch (e) {}
  };

  /* === 2. BLOCK NATIVE / ELECTRON MENU BAR === */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Alt') {
      e.preventDefault();
    }
  }, true);

  function hideAnyMenuBars() {
    document.querySelectorAll('[role="menubar"], .menubar, .titlebar-menu, #menuBar').forEach(el => {
      el.style.setProperty('display', 'none', 'important');
    });
    try {
      if (window.electronAPI && typeof window.electronAPI.setMenuBarVisibility === 'function') {
        window.electronAPI.setMenuBarVisibility(false);
      }
      if (window.require) {
        const electron = window.require('electron');
        const win = electron?.remote?.getCurrentWindow ? electron.remote.getCurrentWindow() : null;
        if (win) {
          win.setMenuBarVisibility && win.setMenuBarVisibility(false);
          win.setAutoHideMenuBar && win.setAutoHideMenuBar(true);
        }
      }
    } catch (e) {}
  }
  hideAnyMenuBars();

  /* === 3. TAGS & TOPICS REGISTRY + SELECTIVE FEED VISIBILITY === */
  function loadKnownTags() {
    try {
      const arr = JSON.parse(LS.getItem(TAGS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveKnownTags(arr) {
    try { LS.setItem(TAGS_KEY, JSON.stringify(Array.from(new Set(arr)).slice(0, 200))); } catch (e) {}
  }
  function collectAllTagsFromPostsAndStorage() {
    const set = new Set(loadKnownTags());
    const posts = window.__hgPostsRef || [];
    posts.forEach(p => {
      if (Array.isArray(p.hashtags)) {
        p.hashtags.forEach(t => {
          const clean = String(t || '').trim().replace(/^#+/, '').toLowerCase();
          if (clean) set.add(clean);
        });
      }
      const txtMatches = String(p.text || '').match(/#[a-z0-9_а-яё]+/gi) || [];
      txtMatches.forEach(m => {
        const clean = m.replace(/^#+/, '').toLowerCase();
        if (clean) set.add(clean);
      });
    });
    const sorted = Array.from(set).sort();
    saveKnownTags(sorted);
    return sorted;
  }

  function getFeedVisibilityFilter() {
    try {
      return Object.assign({ mode: 'all', topics: [], tags: [] }, JSON.parse(LS.getItem(FEED_FILTER_KEY) || '{}'));
    } catch (e) { return { mode: 'all', topics: [], tags: [] }; }
  }
  function setFeedVisibilityFilter(next) {
    try { LS.setItem(FEED_FILTER_KEY, JSON.stringify(next)); } catch (e) {}
    updateFilterToggleBtnState();
    renderFeedTopicTagBar();
    if (typeof window.renderIfLoggedIn === 'function') window.renderIfLoggedIn();
  }

  function updateFilterToggleBtnState() {
    const vis = getFeedVisibilityFilter();
    const hasFilter = (vis.mode === 'topics' && vis.topics?.length > 0) || (vis.mode === 'tags' && vis.tags?.length > 0);
    const btn = document.getElementById('btnToggleFeedTopicTagBar');
    const dot = document.getElementById('feedFilterActiveDot');
    if (dot) dot.classList.toggle('hidden', !hasFilter);
    if (btn) {
      btn.classList.toggle('hg-accent-text', hasFilter || isTopicTagBarOpen);
      btn.classList.toggle('hg-accent-soft', hasFilter || isTopicTagBarOpen);
    }
  }

  window.toggleFeedTopicTagBar = function (force) {
    isTopicTagBarOpen = typeof force === 'boolean' ? force : !isTopicTagBarOpen;
    updateFilterToggleBtnState();
    renderFeedTopicTagBar();
  };

  const origPublishPost = window.publishFeedPost;
  if (typeof origPublishPost === 'function') {
    window.publishFeedPost = async function () {
      const rawTags = (document.getElementById('feedHashtagsInput')?.value || '');
      const bodyTxt = (document.getElementById('feedPostInput')?.value || '');
      const found = [
        ...rawTags.split(/[\s,;]+/),
        ...(bodyTxt.match(/#[a-z0-9_а-яё]+/gi) || [])
      ].map(s => s.trim().replace(/^#+/, '').toLowerCase()).filter(Boolean);
      if (found.length) {
        saveKnownTags([...loadKnownTags(), ...found]);
      }
      return await origPublishPost.apply(this, arguments);
    };
  }

  function renderFeedTopicTagBar() {
    const feedScroll = document.getElementById('feedScrollArea');
    const feedContainer = document.getElementById('feedContainer');
    if (!feedScroll || !feedContainer) return;

    let bar = document.getElementById('hgFeedTopicTagBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'hgFeedTopicTagBar';
      bar.className = 'hg-feed-filter-pills hidden';
      feedContainer.insertBefore(bar, feedScroll);
    }

    bar.classList.toggle('hidden', !isTopicTagBarOpen);
    if (!isTopicTagBarOpen) return;

    const vis = getFeedVisibilityFilter();
    const allTags = collectAllTagsFromPostsAndStorage();
    const topics = ['Общее', 'Технологии', 'Игры и RP', 'Жизнь и мысли', 'Новости', 'Юмор'];

    bar.innerHTML = `
      <button type="button" data-fmode="all" class="hg-pill-chip ${vis.mode === 'all' ? 'active' : ''}">Все темы и теги</button>
      ${topics.map(tp => {
        const active = vis.mode === 'topics' && Array.isArray(vis.topics) && vis.topics.includes(tp);
        return `<button type="button" data-ftopic="${tp}" class="hg-pill-chip ${active ? 'active' : ''}">${tp}</button>`;
      }).join('')}
      <button type="button" id="hgOpenTagFilterModalBtn" class="hg-pill-chip ${vis.mode === 'tags' ? 'active' : ''}"># Теги (${allTags.length})</button>
    `;

    bar.querySelector('[data-fmode="all"]').onclick = () => {
      setFeedVisibilityFilter({ mode: 'all', topics: [], tags: [] });
    };
    bar.querySelectorAll('[data-ftopic]').forEach(btn => {
      btn.onclick = () => {
        const tp = btn.dataset.ftopic;
        const cur = getFeedVisibilityFilter();
        let nextTopics = cur.mode === 'topics' && Array.isArray(cur.topics) ? [...cur.topics] : [];
        if (nextTopics.includes(tp)) nextTopics = nextTopics.filter(x => x !== tp);
        else nextTopics.push(tp);
        if (!nextTopics.length) {
          setFeedVisibilityFilter({ mode: 'all', topics: [], tags: [] });
        } else {
          setFeedVisibilityFilter({ mode: 'topics', topics: nextTopics, tags: [] });
        }
      };
    });
    bar.querySelector('#hgOpenTagFilterModalBtn').onclick = () => {
      openTagPickerModal();
    };
  }

  function openTagPickerModal() {
    let modal = document.getElementById('hgTagPickerModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'hgTagPickerModal';
      modal.className = 'fixed inset-0 z-[85] bg-black/70 flex items-center justify-center p-4';
      modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
      document.body.appendChild(modal);
    }

    const allTags = collectAllTagsFromPostsAndStorage();
    const vis = getFeedVisibilityFilter();
    const selected = new Set(vis.mode === 'tags' && Array.isArray(vis.tags) ? vis.tags : []);
    const isDark = document.documentElement.classList.contains('dark');

    modal.innerHTML = `
      <div class="w-full max-w-md rounded-3xl ${isDark ? 'bg-[#141318] border-[#49454f] text-white' : 'bg-white border-slate-200 text-slate-900'} border p-5 space-y-3.5 shadow-2xl" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between">
          <div class="font-display font-bold text-base">Фильтр по хэштегам</div>
          <button type="button" onclick="document.getElementById('hgTagPickerModal')?.remove()" class="p-1.5 rounded-lg text-slate-400 hover:text-current"></button>
        </div>
        <input id="hgTagSearchBox" type="search" placeholder="Поиск тега..." class="w-full px-3.5 py-2 rounded-xl ${isDark ? 'bg-[#262421] border-[#49454f] text-white' : 'bg-slate-100 border-slate-200 text-slate-900'} border text-xs focus:outline-none" />
        <div id="hgTagCheckList" class="max-h-56 overflow-y-auto custom-scroll space-y-1.5 pr-1"></div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t ${isDark ? 'border-[#2e2b28]' : 'border-slate-200'}">
          <button type="button" id="hgClearTagFilterBtn" class="px-3.5 py-2 rounded-xl ${isDark ? 'bg-white/10 hover:bg-white/15 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'} text-xs font-semibold">Показать все</button>
          <button type="button" id="hgApplyTagFilterBtn" class="px-4 py-2 rounded-xl hg-accent-bg text-white text-xs font-bold">Применить</button>
        </div>
      </div>
    `;

    function drawList(q = '') {
      const box = modal.querySelector('#hgTagCheckList');
      const ql = q.trim().toLowerCase().replace(/^#+/, '');
      const list = allTags.filter(t => !ql || t.includes(ql));
      box.innerHTML = list.length ? list.map(tag => {
        const checked = selected.has(tag);
        return `
          <div data-tag-row="${tag}" class="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition ${checked ? 'hg-accent-soft border hg-accent-border' : (isDark ? 'bg-[#262421] hover:bg-[#322f2b]' : 'bg-slate-100 hover:bg-slate-200')}">
            <span class="text-xs font-bold hg-accent-text">#${tag}</span>
            <span class="w-5 h-5 rounded flex items-center justify-center text-xs font-bold ${checked ? 'hg-accent-bg text-white' : 'border border-slate-400'}">${checked ? '' : ''}</span>
          </div>
        `;
      }).join('') : `<div class="text-xs text-slate-400 text-center py-4">Тегов пока нет</div>`;

      box.querySelectorAll('[data-tag-row]').forEach(row => {
        row.onclick = () => {
          const tg = row.dataset.tagRow;
          if (selected.has(tg)) selected.delete(tg);
          else selected.add(tg);
          drawList(modal.querySelector('#hgTagSearchBox')?.value || '');
        };
      });
    }

    drawList('');
    modal.querySelector('#hgTagSearchBox').oninput = (e) => drawList(e.target.value);
    modal.querySelector('#hgClearTagFilterBtn').onclick = () => {
      setFeedVisibilityFilter({ mode: 'all', topics: [], tags: [] });
      modal.remove();
    };
    modal.querySelector('#hgApplyTagFilterBtn').onclick = () => {
      const arr = Array.from(selected);
      if (!arr.length) {
        setFeedVisibilityFilter({ mode: 'all', topics: [], tags: [] });
      } else {
        setFeedVisibilityFilter({ mode: 'tags', topics: [], tags: arr });
      }
      modal.remove();
    };
  }

  /* === 4. GROUP CALL ROOM SUPPORT === */
  let groupCallState = null;
  let groupCallInterval = null;

  function openHgGroupCall(chat) {
    const modal = document.getElementById('hgGroupCallModal');
    if (!modal || !chat) return;
    groupCallState = {
      chatId: chat.id,
      title: chat.title || 'Групповой звонок',
      startedAt: Date.now(),
      muted: false,
      camOn: false,
      stream: null,
      camStream: null
    };

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(st => {
        if (groupCallState) groupCallState.stream = st;
      }).catch(() => {});
    }

    document.getElementById('hgGroupCallTitle').textContent = `Звонок в группе «${chat.title}»`;
    renderGroupCallParticipants(chat);
    modal.classList.remove('hidden');

    if (groupCallInterval) clearInterval(groupCallInterval);
    groupCallInterval = setInterval(() => {
      if (!groupCallState) return;
      const sec = Math.max(0, Math.floor((Date.now() - groupCallState.startedAt) / 1000));
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      const tEl = document.getElementById('hgGroupCallTimer');
      if (tEl) tEl.textContent = `${m}:${s}`;
    }, 500);
  }

  function renderGroupCallParticipants(chat) {
    const grid = document.getElementById('hgGroupCallParticipants');
    if (!grid) return;
    const apiObj = window.__hgExposeApi && window.__hgExposeApi();
    const uMap = apiObj?.usersMap || {};
    const curId = apiObj?.getCurrentUser?.()?.id || '';
    const memberIds = Array.isArray(chat.members) && chat.members.length ? chat.members : Object.keys(uMap);
    const participants = memberIds.slice(0, 9).map(id => uMap[id] || { id, displayName: id, initials: id.slice(0, 2).toUpperCase() });
    if (!participants.some(p => p.id === curId) && uMap[curId]) {
      participants.unshift(uMap[curId]);
    }

    grid.innerHTML = participants.map(p => {
      const isMe = p.id === curId;
      const micBadge = isMe && groupCallState?.muted ? ' Выкл' : ' В сети';
      return `
        <div class="p-3 rounded-2xl bg-[#262421] border border-white/10 flex flex-col items-center text-center gap-1.5">
          <div class="w-12 h-12 rounded-full hg-accent-bg text-white font-bold flex items-center justify-center text-sm">${(p.initials || p.displayName || 'HG').slice(0, 2).toUpperCase()}</div>
          <div class="text-xs font-bold text-white truncate max-w-full">${p.displayName || p.id}${isMe ? ' (Вы)' : ''}</div>
          <div class="text-[10px] text-emerald-400 font-semibold">${micBadge}</div>
        </div>
      `;
    }).join('');
  }

  window.toggleHgGroupMute = function () {
    if (!groupCallState) return;
    groupCallState.muted = !groupCallState.muted;
    if (groupCallState.stream) {
      groupCallState.stream.getAudioTracks().forEach(t => { t.enabled = !groupCallState.muted; });
    }
    const btn = document.getElementById('hgGrpMuteBtn');
    if (btn) btn.textContent = groupCallState.muted ? 'Микрофон выкл' : 'Микрофон вкл';
    const apiObj = window.__hgExposeApi && window.__hgExposeApi();
    const chat = apiObj?.chatsMap?.[groupCallState.chatId];
    if (chat) renderGroupCallParticipants(chat);
  };

  window.toggleHgGroupCam = async function () {
    if (!groupCallState) return;
    const btn = document.getElementById('hgGrpCamBtn');
    if (groupCallState.camOn) {
      groupCallState.camOn = false;
      if (groupCallState.camStream) {
        groupCallState.camStream.getTracks().forEach(t => t.stop());
        groupCallState.camStream = null;
      }
      if (btn) btn.textContent = 'Камера';
      return;
    }
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        groupCallState.camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      groupCallState.camOn = true;
      if (btn) btn.textContent = 'Камера вкл';
    } catch (e) {
      if (window.showToast) window.showToast('Камера недоступна', 'error');
    }
  };

  window.leaveHgGroupCall = function () {
    if (groupCallInterval) { clearInterval(groupCallInterval); groupCallInterval = null; }
    if (groupCallState?.stream) groupCallState.stream.getTracks().forEach(t => t.stop());
    if (groupCallState?.camStream) groupCallState.camStream.getTracks().forEach(t => t.stop());
    groupCallState = null;
    document.getElementById('hgGroupCallModal')?.classList.add('hidden');
  };

  const origCallActiveChat = window.callActiveChat;
  window.callActiveChat = function (withVideo = false, withScreen = false) {
    const apiObj = window.__hgExposeApi && window.__hgExposeApi();
    const chat = apiObj?.chatsMap?.[window.activeChatId];
    if (chat && chat.type === 'group') {
      openHgGroupCall(chat);
      return;
    }
    if (typeof origCallActiveChat === 'function') return origCallActiveChat(withVideo, withScreen);
  };

  /* === 5. FIX ADMIN SEARCH INPUT LOSING FOCUS ON RE-RENDER === */
  let adminSavedFocus = null;
  document.addEventListener('focusin', (e) => {
    const adminBody = document.getElementById('adminModalBody');
    if (adminBody && adminBody.contains(e.target) && e.target.id) {
      adminSavedFocus = {
        id: e.target.id,
        selStart: e.target.selectionStart,
        selEnd: e.target.selectionEnd
      };
    }
  }, true);

  const origRenderAdmin = window.renderAdminModal;
  if (typeof origRenderAdmin === 'function') {
    window.renderAdminModal = function () {
      const activeEl = document.activeElement;
      const wasInAdmin = activeEl && document.getElementById('adminModalBody')?.contains(activeEl);
      const savedId = wasInAdmin ? activeEl.id : (adminSavedFocus?.id || null);
      const sStart = wasInAdmin && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
      const sEnd = wasInAdmin && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

      origRenderAdmin.apply(this, arguments);

      if (savedId) {
        const target = document.getElementById(savedId);
        if (target && document.activeElement !== target) {
          target.focus({ preventScroll: true });
          if (sStart !== null && sEnd !== null && typeof target.setSelectionRange === 'function') {
            try { target.setSelectionRange(sStart, sEnd); } catch (e) {}
          }
        }
      }
    };
  }

  /* === 6. DISTINCT SLIDE + STAGGER ARCHIVE ANIMATION === */
  const origToggleArchive = window.toggleArchiveView;
  window.toggleArchiveView = function (force) {
    const entering = typeof force === 'boolean' ? force : !window.__hgViewingArchive;
    if (typeof origToggleArchive === 'function') origToggleArchive(force);
    const list = document.getElementById('chatList');
    if (list) {
      list.classList.remove('hg-anim-enter-archive', 'hg-anim-exit-archive');
      void list.offsetWidth;
      list.classList.add(entering ? 'hg-anim-enter-archive' : 'hg-anim-exit-archive');
    }
  };

  setTimeout(updateFilterToggleBtnState, 150);

  // Request Notification permission on first user gesture so OS notifications work reliably
  function reqNotifPermOnce() {
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    } catch (e) {}
    window.removeEventListener('click', reqNotifPermOnce);
    window.removeEventListener('keydown', reqNotifPermOnce);
  }
  window.addEventListener('click', reqNotifPermOnce, { once: true });
  window.addEventListener('keydown', reqNotifPermOnce, { once: true });
})();

;} catch (e) { console.error("30-hg-desktop-all-polish-controller-v8.js", e); }
/* === 31-hg-feed-tags.js === */
try {

(function () {
  const LS = window.localStorage;
  const KEY = 'hg_feed_filter_v2', OLD = 'hg_feed_topic_tag_filter_v1';
  const TOPICS = ['Общее', 'Технологии', 'Игры и RP', 'Жизнь и мысли', 'Новости', 'Юмор'];
  let open = false;
  const clean = t => String(t || '').trim().replace(/^#+/, '').toLowerCase();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function load() {
    try {
      const s = JSON.parse(LS.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        return { topics: Array.isArray(s.topics) ? s.topics.map(String) : [], tags: Array.isArray(s.tags) ? s.tags.map(clean).filter(Boolean) : [] };
      }
    } catch (e) {}
    try { /* миграция со старого формата */
      const o = JSON.parse(LS.getItem(OLD) || '{}');
      if (o.mode === 'topics') return { topics: (o.topics || []).map(String), tags: [] };
      if (o.mode === 'tags') return { topics: [], tags: (o.tags || []).map(clean).filter(Boolean) };
    } catch (e) {}
    return { topics: [], tags: [] };
  }
  let state = load();
  const save = () => { try { LS.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const posts = () => (Array.isArray(window.__hgPostsRef) ? window.__hgPostsRef : []);
  const topicOf = p => String((p && p.topic) || 'Общее').trim() || 'Общее';
  function tagsOf(p) {
    const set = new Set();
    (Array.isArray(p && p.hashtags) ? p.hashtags : []).forEach(t => { const c = clean(t); if (c) set.add(c); });
    (String((p && p.text) || '').match(/#[a-z0-9_а-яё]+/gi) || []).forEach(t => { const c = clean(t); if (c) set.add(c); });
    return set;
  }
  const isActive = () => state.topics.length + state.tags.length > 0;

  /* подходит ли пост под выбранные темы и теги (внутри группы — «или», между группами — «и») */
  function match(p) {
    if (state.topics.length && !state.topics.includes(topicOf(p))) return false;
    if (state.tags.length) {
      const ts = tagsOf(p);
      if (!state.tags.some(t => ts.has(t))) return false;
    }
    return true;
  }

  function counts() {
    const t = {}, g = {};
    posts().forEach(p => {
      const tp = topicOf(p); t[tp] = (t[tp] || 0) + 1;
      tagsOf(p).forEach(x => { g[x] = (g[x] || 0) + 1; });
    });
    return { t, g };
  }

  function updateBtn() {
    const btn = document.getElementById('btnToggleFeedTopicTagBar');
    const dot = document.getElementById('feedFilterActiveDot');
    const on = isActive();
    if (dot) dot.classList.toggle('hidden', !on);
    if (btn) {
      btn.classList.toggle('hg-accent-text', on || open);
      btn.classList.toggle('hg-accent-soft', on || open);
      btn.title = on ? 'Фильтры включены: ' + (state.topics.length + state.tags.length) : 'Фильтр по темам и тегам';
    }
  }

  function chip(attr, val, n, active) {
    return '<button type="button" ' + attr + '="' + esc(val) + '" class="hg-pill-chip' + (active ? ' active' : '') + '">'
      + (attr === 'data-tag' ? '#' : '') + esc(val) + '<span class="hg-ff-n">' + n + '</span></button>';
  }

  function ensureBar() {
    const box = document.getElementById('feedContainer'), scroll = document.getElementById('feedScrollArea');
    if (!box || !scroll) return null;
    let bar = document.getElementById('hgFeedTopicTagBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'hgFeedTopicTagBar';
      bar.className = 'hg-feed-filter-pills hidden';
      box.insertBefore(bar, scroll);
    }
    if (!bar.__hgFF) { bar.__hgFF = true; bar.addEventListener('click', onBarClick); }
    return bar;
  }

  function refreshBar() {
    updateBtn();
    const bar = ensureBar();
    if (!bar) return;
    bar.classList.toggle('hidden', !open);
    if (!open) return;
    const { t, g } = counts();
    const topicList = TOPICS.concat(Object.keys(t).filter(x => !TOPICS.includes(x)), state.topics.filter(x => !TOPICS.includes(x) && !(x in t)));
    const topicChips = topicList.map(tp => chip('data-topic', tp, t[tp] || 0, state.topics.includes(tp))).join('');
    const tagNames = Object.keys(g).sort((a, b) => g[b] - g[a] || a.localeCompare(b)).slice(0, 24);
    state.tags.forEach(x => { if (!tagNames.includes(x)) tagNames.push(x); });
    const tagChips = tagNames.length
      ? tagNames.map(tg => chip('data-tag', tg, g[tg] || 0, state.tags.includes(tg))).join('')
      : '<span class="hg-ff-hint">Тегов пока нет — добавляйте #хэштеги к постам</span>';
    const badge = document.getElementById('feedTotalBadge');
    const shown = badge ? badge.textContent : '';
    const q = String(window.__hgFeedSearchQuery || '').trim();
    bar.innerHTML =
      '<div class="hg-ff-row"><span class="hg-ff-label">Темы</span>' + topicChips + '</div>' +
      '<div class="hg-ff-row"><span class="hg-ff-label">Теги</span>' + tagChips + '</div>' +
      '<div class="hg-ff-status"><span>Показано ' + esc(shown) + ' из ' + posts().length + '</span>' +
      ((isActive() || q) ? '<button type="button" data-reset class="hg-ff-reset">Сбросить</button>' : '') + '</div>';
  }

  function apply() {
    updateBtn();
    if (typeof window.renderIfLoggedIn === 'function') window.renderIfLoggedIn();
    else refreshBar();
  }

  function toggle(kind, val) {
    const arr = state[kind], i = arr.indexOf(val);
    if (i > -1) arr.splice(i, 1); else arr.push(val);
    save(); apply();
  }

  function reset() {
    state = { topics: [], tags: [] };
    save();
    window.__hgFeedSearchQuery = '';
    const inp = document.getElementById('feedSearchInput');
    if (inp) inp.value = '';
    apply();
  }

  /* клик по теме/тегу прямо в посте: оставить только её (повторный клик — снять) */
  function pick(kind, val) {
    val = kind === 'tags' ? clean(val) : String(val);
    open = true;
    const arr = state[kind];
    const was = arr.length === 1 && arr[0] === val && state.topics.length + state.tags.length === 1;
    state = { topics: [], tags: [] };
    if (!was) state[kind] = [val];
    save();
    const sc = document.getElementById('feedScrollArea');
    if (sc && sc.scrollTo) sc.scrollTo({ top: 0, behavior: 'smooth' });
    apply();
  }

  function onBarClick(e) {
    const el = e.target.closest('[data-topic],[data-tag],[data-reset]');
    if (!el) return;
    if (el.hasAttribute('data-reset')) reset();
    else if (el.hasAttribute('data-topic')) toggle('topics', el.getAttribute('data-topic'));
    else toggle('tags', clean(el.getAttribute('data-tag')));
  }

  window.toggleFeedTopicTagBar = function (force) {
    open = typeof force === 'boolean' ? force : !open;
    refreshBar();
  };
  window.hgRememberTags = function () {};
  window.HGFeed = {
    match, isActive, reset, refreshBar,
    pickTopic: v => pick('topics', v),
    pickTag: v => pick('tags', v),
    _state: () => state
  };
  updateBtn();
})();

;} catch (e) { console.error("31-hg-feed-tags.js", e); }
