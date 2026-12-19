
    // Адрес API. Можно переопределить: localStorage.setItem('hg_api_url','https://ВАШ-ДОМЕН/api.php')
    const API_CANDIDATES = [
      'https://hypermes.space/api.php',
      'https://www.hypermes.space/api.php'
    ];
    let API_URL = (function () {
      try { return localStorage.getItem('hg_api_url') || API_CANDIDATES[0]; } catch (e) { return API_CANDIDATES[0]; }
    })();
    let apiPollTimer = null;

    const AVATAR_GRADIENTS = [
      'bg-[#4f46e5]',
      'bg-[#0d9488]',
      'bg-[#9333ea]',
      'bg-[#d97706]',
      'bg-[#e11d48]',
      'bg-[#0284c7]',
      'bg-[#16a34a]',
      'bg-[#c026d3]'
    ];
    const SOLID_AVATAR_HEX = ['#4f46e5','#0d9488','#9333ea','#d97706','#e11d48','#0284c7','#16a34a','#c026d3'];
    function pickSolidAvatarBg(entity) {
      const c = entity?.avatarColor || '';
      if (c && !c.includes('gradient') && !c.includes('from-')) return c;
      const key = String(entity?.id || entity?.username || entity?.title || entity?.displayName || entity?.initials || 'hg');
      let h = 2166136261;
      for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
      return AVATAR_GRADIENTS[Math.abs(h) % AVATAR_GRADIENTS.length];
    }
    function avatarToneIdx(entity) {
      const key = String(entity?.id || entity?.username || entity?.title || entity?.displayName || entity?.initials || 'hg');
      let h = 2166136261;
      for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
      return Math.abs(h) % 9;
    }
    const HG_TW_AVATAR = { 'bg-indigo-500':'#6366f1', 'bg-sky-500':'#0ea5e9', 'bg-teal-600':'#0d9488', 'bg-purple-600':'#9333ea', 'bg-amber-600':'#d97706', 'bg-rose-600':'#e11d48', 'bg-green-600':'#16a34a', 'bg-fuchsia-600':'#c026d3' };
    function hgOwnAvatarHex(entity) {
      const c = String(entity?.avatarColor || '').trim();
      let m = c.match(/^bg-\[(#[0-9a-fA-F]{6})\]$/);
      if (m) return m[1];
      if (/^#[0-9a-fA-F]{6}$/.test(c)) return c;
      return HG_TW_AVATAR[c] || '';
    }
    function pickSolidAvatarHex(entity) {
      if (String(entity?.initials || '') === '\u2605') return 'var(--md-pc,#4f378b)';
      const own = hgOwnAvatarHex(entity);
      if (own) return own;
      return 'var(--hg-av-' + avatarToneIdx(entity) + '-c)';
    }
    function pickAvatarFg(entity) {
      if (String(entity?.initials || '') === '\u2605') return 'var(--md-opc,#eaddff)';
      if (hgOwnAvatarHex(entity)) return '#ffffff';
      return 'var(--hg-av-' + avatarToneIdx(entity) + '-o)';
    }

    const ACCENT_PRESETS = [
      { id: 'terracotta', name: 'Терракота', main: '#7965e8', hover: '#6750a4', soft: 'rgba(121,101,232, 0.14)' },
      { id: 'indigo',     name: 'Индиго',    main: '#4a55a8', hover: '#3d4690', soft: 'rgba(74, 85, 168, 0.16)' },
      { id: 'emerald',    name: 'Изумруд',   main: '#3f7d5c', hover: '#336a4d', soft: 'rgba(63, 125, 92, 0.16)' },
      { id: 'amber',      name: 'Янтарь',    main: '#b8801f', hover: '#9c6a17', soft: 'rgba(184, 128, 31, 0.16)' },
      { id: 'cyan',       name: 'Бирюза',    main: '#3a7a8c', hover: '#2d6170', soft: 'rgba(58, 122, 140, 0.16)' },
      { id: 'plum',       name: 'Слива',     main: '#8a4f7d', hover: '#734168', soft: 'rgba(138, 79, 125, 0.16)' }
    ];

    const WALLPAPER_PRESETS = [
      { id: 'lines', name: 'Блокнот' },
      { id: 'grid',  name: 'Клетка' },
      { id: 'dots',  name: 'Точки' },
      { id: 'solid', name: 'Чистый' }
    ];

    const STATUS_META = {
      online:    { label: 'В сети',          dot: 'bg-emerald-500' },
      dnd:       { label: 'Не беспокоить',   dot: 'bg-rose-500' },
      away:      { label: 'Отошёл',          dot: 'bg-amber-500' },
      invisible: { label: 'Невидимка',       dot: 'bg-slate-400' }
    };
    const OFFLINE_STATUS = { key: 'offline', label: 'Не в сети', dot: 'bg-slate-500' };
    const PRESENCE_TTL_MS = 45000;
    const PRESENCE_PING_MS = 10000;
    const presenceSeenMap = {};
    let presenceSnapInitialized = false;
    let lastPresenceSentAt = 0;

    function syncPresenceSeen(nextUsers) {
      const now = Date.now();
      Object.values(nextUsers).forEach(u => {
        if (!u || !u.id) return;
        const prev = presenceSeenMap[u.id];
        const rawLastSeen = Number(u.lastSeenAt || 0);
        const explicitlyOffline = u.isOnline === false;
        if (explicitlyOffline) {
          presenceSeenMap[u.id] = { lastSeenAt: rawLastSeen, isOnline: false, localSeenAt: 0 };
          return;
        }
        if (!presenceSnapInitialized) {
          if (u.isOnline === true || (rawLastSeen > 0 && Math.abs(now - rawLastSeen) < PRESENCE_TTL_MS * 2)) {
            presenceSeenMap[u.id] = { lastSeenAt: rawLastSeen, isOnline: true, localSeenAt: now };
          } else {
            presenceSeenMap[u.id] = { lastSeenAt: rawLastSeen, isOnline: false, localSeenAt: 0 };
          }
        } else if (!prev || prev.lastSeenAt !== rawLastSeen || prev.isOnline !== (u.isOnline !== false)) {
          presenceSeenMap[u.id] = {
            lastSeenAt: rawLastSeen,
            isOnline: u.isOnline !== false,
            localSeenAt: u.isOnline === false ? 0 : now
          };
        }
      });
      presenceSnapInitialized = true;
    }

    function isUserActuallyOnline(u) {
      if (!u || !u.id) return false;
      if (u.id === currentUserId) return !document.hidden;
      // флаг isOnline может «зависнуть», поэтому нужен ещё свежий сигнал от устройства (шлётся каждые 20 с)
      return u.isOnline === true && Math.abs(Date.now() + (window.hgSkew || 0) - Number(u.lastSeenAt || 0)) < 30000;
    }

    function getUserDisplayStatus(u) {
      if (!u) return OFFLINE_STATUS;
      const chosen = u.status || 'online';
      if (u.id === currentUserId) {
        return STATUS_META[chosen] || STATUS_META.online;
      }
      if (!isUserActuallyOnline(u) || chosen === 'invisible') {
        return OFFLINE_STATUS;
      }
      return STATUS_META[chosen] || STATUS_META.online;
    }

    function updateMyPresence(online, force = false) {
      if (!currentUserId || !usersMap[currentUserId]) return;
      const now = Date.now();
      if (!force && online && (now - lastPresenceSentAt) < (PRESENCE_PING_MS - 2000)) return;
      lastPresenceSentAt = online ? now : 0;
      dbUpdate('hg_users', currentUserId, {
        isOnline: !!online,
        lastSeenAt: now
      }).catch(() => {});
    }

    const EMOJIS = ['😀','😂','😍','🔥','⚡','❤️','👍','🎉','🚀','💎','👑','🛡️','😎','🤝','🤔','😢','🙏','💯','✨','✅','📢'];
    const QUICK_REACTIONS = ['❤️','🔥','👍','😂','⚡','💯'];

    const DEFAULT_SETTINGS = {
      theme: 'dark',
      accent: 'indigo',
      customAccentHex: '',
      customOutBubbleHex: '',
      customInBubbleHex: '',
      customChatBgHex: '',
      customSidebarBgHex: '',
      customWallpaperUrl: '',
      customTextHex: '',
      fontFamily: 'Inter',
      messageSpacing: 'normal',
      avatarShape: 'round',
      glassHeader: true,
      wallpaper: 'lines',
      fontSize: 14,
      bubbleRadius: 10,
      compactMode: false,
      reduceMotion: false,
      sendOnEnter: true,
      showTimestamps: true,
      showReadReceipts: true,
      showGroupAvatars: true,
      autoEmoticons: true,
      autoFocusInput: true,
      quickReaction: '❤️',
      soundEnabled: true,
      soundVolume: 60,
      toastEnabled: true,
      dndMode: false,
      hidePreviews: false,
      pinCode: '',
      pinTimeoutSec: 0,
      blockedUsers: [],
      hiddenChats: [],
      mutedChats: [],
      customStatusText: ''
    };

    let db = null;
    let auth = null;
    let appId = 'hypermes-jino';

    const ADMIN_IDS = ['hypermes', 'danya', 'hyperchat', 'hypergram'];
    const AUTO_ADMIN_TITLES = {
      hypermes: 'Главный администратор',
      danya: 'Администратор'
    };
    const HASH_ROUNDS = 5000;
    const MESSAGES_LIMIT = 300;
    const textEnc = new TextEncoder();

    function sha256Js(data) {
      const K = [], H = [];
      for (let c = 2, n = 0; n < 64; c++) {
        let prime = true;
        for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
        if (!prime) continue;
        if (n < 8) H[n] = (Math.pow(c, 1 / 2) % 1) * 4294967296 | 0;
        K[n++] = (Math.pow(c, 1 / 3) % 1) * 4294967296 | 0;
      }
      const len = data.length, total = (((len + 9 + 63) >> 6) << 6);
      const buf = new Uint8Array(total);
      buf.set(data); buf[len] = 0x80;
      const dv = new DataView(buf.buffer);
      dv.setUint32(total - 8, Math.floor(len * 8 / 4294967296));
      dv.setUint32(total - 4, (len * 8) >>> 0);
      const w = new Array(64), rr = (x, n) => (x >>> n) | (x << (32 - n));
      for (let off = 0; off < total; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
        for (let i = 16; i < 64; i++) {
          const s0 = rr(w[i-15], 7) ^ rr(w[i-15], 18) ^ (w[i-15] >>> 3);
          const s1 = rr(w[i-2], 17) ^ rr(w[i-2], 19) ^ (w[i-2] >>> 10);
          w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, h] = H;
        for (let i = 0; i < 64; i++) {
          const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
          const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
          h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        const v = [a, b, c, d, e, f, g, h];
        for (let i = 0; i < 8; i++) H[i] = (H[i] + v[i]) | 0;
      }
      const out = new Uint8Array(32), odv = new DataView(out.buffer);
      H.forEach((x, i) => odv.setUint32(i * 4, x >>> 0));
      return out;
    }
    async function sha256(bytes) {
      if (window.crypto && window.crypto.subtle) {
        return new Uint8Array(await window.crypto.subtle.digest('SHA-256', bytes));
      }
      if (typeof showToast === 'function') {
        showToast('Web Crypto недоступен вне HTTPS/localhost — используется резервный хеш', 'info');
      }
      return sha256Js(bytes);
    }
    async function hashPassword(pw, salt) {
      const s = textEnc.encode(salt);
      let h = await sha256(textEnc.encode(salt + ':' + pw));
      for (let i = 0; i < HASH_ROUNDS; i++) {
        const m = new Uint8Array(h.length + s.length);
        m.set(h); m.set(s, h.length);
        h = await sha256(m);
      }
      return Array.from(h, x => x.toString(16).padStart(2, '0')).join('');
    }
    function newSalt() {
      const a = new Uint8Array(12);
      (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(a) : a.forEach((_, i) => a[i] = Math.random() * 256);
      return Array.from(a, x => x.toString(16).padStart(2, '0')).join('');
    }

    let useCloud = false;
    const hgReactiveStore = window.HGReactiveStore?.create(['hg_users', 'hg_chats', 'hg_messages', 'hg_posts']) || null;
    let usersMap = hgReactiveStore ? hgReactiveStore.collection('hg_users') : {};
    let chatsMap = hgReactiveStore ? hgReactiveStore.collection('hg_chats') : {};
    let messagesList = [];
    let rawMessagesList = [];
    let postsList = [];
    let isFeedOpen = false;
    let feedFilter = 'all';
    let feedPendingImage = '';
    const openCommentsPosts = new Set();
    let activePostCommentsId = null;

    let currentUserId = null;
    let activeChatId = 'global_chat';
    let authMode = 'login';
    let replyToMsgId = null;
    let ctxMsgId = null;
    let infoTarget = null;
    let adminTab = 'users';
    let adminSearch = '';
    let settingsTab = 'profile';
    window.__hgx = { get chats() { return chatsMap; }, get uid() { return currentUserId; }, get tab() { return settingsTab; } };
    let pinBuffer = '';
    let lastKnownMsgCount = 0;
    let typingStopTimer = null;
    let lastTypingSentAt = 0;
    let lastTypingSentChat = '';
    const TYPING_TTL = 6000;
    const typingSeenMap = {};
    let usersSnapInitialized = false;

    function syncTypingSeen(nextUsers) {
      const now = Date.now();
      Object.values(nextUsers).forEach(u => {
        if (!u || !u.id) return;
        const prev = typingSeenMap[u.id];
        if (!u.typingChatId) {
          delete typingSeenMap[u.id];
          return;
        }
        if (!usersSnapInitialized) {
          if (Math.abs(now - (u.typingAt || 0)) < 15000) {
            typingSeenMap[u.id] = { chatId: u.typingChatId, typingAt: u.typingAt || 0, localSeenAt: now };
          }
        } else if (!prev || prev.chatId !== u.typingChatId || prev.typingAt !== (u.typingAt || 0)) {
          typingSeenMap[u.id] = { chatId: u.typingChatId, typingAt: u.typingAt || 0, localSeenAt: now };
        }
      });
      usersSnapInitialized = true;
    }

    function getTypingUsers(chatId) {
      if (!chatId) return [];
      const now = Date.now();
      return Object.values(usersMap).filter(u => {
        if (u.id === currentUserId || u.typingChatId !== chatId) return false;
        if (settings.blockedUsers.includes(u.id)) return false;
        const seen = typingSeenMap[u.id];
        if (seen && seen.chatId === chatId && (now - seen.localSeenAt) < TYPING_TTL) return true;
        return false;
      });
    }

    function getTypingLabel(chat) {
      if (!chat || chat.type === 'channel') return '';
      const typers = getTypingUsers(chat.id);
      if (!typers.length) return '';
      if (chat.type === 'dm') return 'печатает';
      if (typers.length === 1) return `${typers[0].displayName} печатает`;
      return `${typers[0].displayName} и ещё ${typers.length - 1} печатают`;
    }

    function renderTypingDotsHtml(label) {
      return `${escapeHtml(label)}<span class="hg-typing-dots"><span>.</span><span>.</span><span>.</span></span>`;
    }

    function notifyTyping(isTyping) {
      if (!currentUserId || !usersMap[currentUserId]) return;
      if (window.hgGhostOn && window.hgGhostOn()) return;
      clearTimeout(typingStopTimer);

      if (!isTyping) {
        if (lastTypingSentChat) {
          lastTypingSentChat = '';
          lastTypingSentAt = 0;
          dbUpdate('hg_users', currentUserId, { typingChatId: '', typingAt: 0 }).catch(() => {});
        }
        return;
      }

      const chat = chatsMap[activeChatId];
      if (!chat || (chat.type === 'channel' && !isAdmin()) || getCurrentUser()?.banned) return;

      const now = Date.now();
      if (lastTypingSentChat !== activeChatId || (now - lastTypingSentAt) > 2000) {
        lastTypingSentChat = activeChatId;
        lastTypingSentAt = now;
        dbUpdate('hg_users', currentUserId, { typingChatId: activeChatId, typingAt: now }).catch(e => console.warn('Typing update error:', e));
      }

      typingStopTimer = setTimeout(() => {
        notifyTyping(false);
      }, 3200);
    }

    function updateActiveChatHeaderStatus() {
      const statusEl = document.getElementById('chatHeaderStatus');
      const chat = chatsMap[activeChatId];
      if (!statusEl || !chat) return;
      const typingLabel = getTypingLabel(chat);
      if (typingLabel) {
        statusEl.className = 'text-xs hg-accent-text font-semibold truncate';
        statusEl.innerHTML = renderTypingDotsHtml(typingLabel);
      } else {
        const meta = getChatMeta(chat);
        statusEl.className = 'text-xs text-slate-500 dark:text-[#8d887c] truncate';
        statusEl.textContent = meta.subtitle;
      }
    }

    const lastSentReadCursor = {};

    function resetReadCursorsCache() {
      Object.keys(lastSentReadCursor).forEach(k => delete lastSentReadCursor[k]);
    }

    function isMessageRead(msg, chat) {
      if (!chat || !msg) return false;
      const msgTs = Number(msg.timestamp) || 0;
      const readers = Array.isArray(msg.readBy) ? msg.readBy : [];

      if (chat.type === 'dm') {
        const peerId = (chat.participants || []).find(id => id !== msg.senderId);
        if (!peerId) return true;
        const peer = usersMap[peerId];
        const peerCursor = Number(peer?.readChats?.[chat.id] || 0);
        if (msgTs > 0 && peerCursor >= msgTs) return true;
        return readers.includes(peerId);
      }

      const anyCursorRead = Object.values(usersMap).some(u =>
        u && u.id !== msg.senderId && msgTs > 0 && Number(u.readChats?.[chat.id] || 0) >= msgTs
      );
      if (anyCursorRead) return true;
      return readers.some(id => id && id !== msg.senderId);
    }

    window.hgMarkChatRead = function (chatId) {
      const me = usersMap[currentUserId];
      if (!me) return;
      const ts = messagesList.reduce((t, m) => m.chatId === chatId ? Math.max(t, Number(m.timestamp) || 0) : t, 0);
      if (ts <= Number(me.readChats?.[chatId] || 0)) return;
      dbUpdate('hg_users', currentUserId, { readChats: { ...(me.readChats || {}), [chatId]: ts } }).catch(e => console.warn('Read cursor update error:', e));
    };

    function markActiveChatAsRead() {
      if (!currentUserId || !activeChatId || !chatsMap[activeChatId] || !usersMap[currentUserId]) return;
      if (document.hidden) return;

      const pinScreen = document.getElementById('pinLockScreen');
      if (pinScreen && !pinScreen.classList.contains('hidden')) return;

      const chatArea = document.getElementById('chatArea');
      const activeContainer = document.getElementById('activeChatContainer');
      if (!chatArea || !activeContainer) return;
      if (window.getComputedStyle(chatArea).display === 'none') return;
      if (window.getComputedStyle(activeContainer).display === 'none') return;

      let maxIncomingTs = 0;
      for (let i = 0; i < messagesList.length; i++) {
        const m = messagesList[i];
        if (m.chatId === activeChatId && m.senderId !== currentUserId) {
          const ts = Number(m.timestamp) || 0;
          if (ts > maxIncomingTs) maxIncomingTs = ts;
        }
      }
      if (!maxIncomingTs) return;

      const curUser = usersMap[currentUserId];
      const savedTs = Number(curUser?.readChats?.[activeChatId] || 0);
      const sentTs = Number(lastSentReadCursor[activeChatId] || 0);
      if (maxIncomingTs <= savedTs || maxIncomingTs <= sentTs) return;

      lastSentReadCursor[activeChatId] = maxIncomingTs;
      const nextReadChats = { ...(curUser.readChats || {}), [activeChatId]: maxIncomingTs };
      dbUpdate('hg_users', currentUserId, { readChats: nextReadChats }).catch(e => {
        console.warn('Read cursor update error:', e);
        delete lastSentReadCursor[activeChatId];
      });
    }

    let pendingMedia = null;
    let mediaUploading = false;
    const MAX_INLINE_VIDEO_BYTES = 650 * 1024;
    const MAX_STORAGE_VIDEO_BYTES = 25 * 1024 * 1024;

    function formatFileSize(bytes) {
      if (!bytes) return '';
      if (bytes < 1024) return bytes + ' Б';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
      return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
    }

    function getMessagePreviewText(msg) {
      if (!msg) return '';
      if (msg.poll?.question) return `Опрос: ${msg.poll.question}`;
      if (msg.voice) return `Голосовое (${msg.voice.durationSec || 1} сек)`;
      const prefix = msg.media?.type === 'image' ? 'Фото' : (msg.media?.type === 'video' ? 'Видео' : '');
      const txt = (msg.text || '').trim();
      if (prefix && txt) return `${prefix}: ${txt}`;
      return prefix || txt;
    }

    function formatMessageBodyHtml(rawText) {
      const escaped = escapeHtml(rawText || '');
      return escaped.replace(/(^|\s)(@[a-z0-9_а-яё]{2,24})/gi, (m, sp, tag) => {
        const uid = normalizeId(tag);
        if (usersMap[uid]) {
          return `${sp}<span onclick="event.stopPropagation(); openUserProfile('${uid}')" class="underline font-semibold cursor-pointer">${tag}</span>`;
        }
        return m;
      });
    }

    function compressChatImage(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => {
          const img = new Image();
          img.onload = () => {
            try {
              const maxSide = 1280;
              let w = img.width, h = img.height;
              if (w > maxSide || h > maxSide) {
                if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
                else { w = Math.round(w * maxSide / h); h = maxSide; }
              }
              const canvas = document.createElement('canvas');
              canvas.width = w; canvas.height = h;
              canvas.getContext('2d').drawImage(img, 0, 0, w, h);
              let dataUrl = canvas.toDataURL('image/jpeg', 0.80);
              if (dataUrl.length > 750000) dataUrl = canvas.toDataURL('image/jpeg', 0.62);
              resolve(dataUrl);
            } catch (err) { reject(err); }
          };
          img.onerror = () => reject(new Error('Image load error'));
          img.src = ev.target.result;
        };
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });
    }

    function readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = e => resolve(e.target.result);
        r.onerror = () => reject(new Error('Read error'));
        r.readAsDataURL(file);
      });
    }

    async function uploadVideoToCloudStorage(file) {
      throw new Error('NO_STORAGE');
    }

    window.triggerChatMediaSelect = function() {
      const inp = document.getElementById('mediaFileInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.handleChatMediaSelect = async function(e) {
      const file = e.target?.files?.[0];
      if (!file) return;
      await attachMediaFile(file);
    };

    async function attachMediaFile(file) {
      const isImg = file.type && file.type.startsWith('image/');
      const isVid = file.type && file.type.startsWith('video/');
      if (!isImg && !isVid) {
        showToast('Поддерживаются только фото и видео', 'error');
        return;
      }

      clearPendingMedia();

      if (isImg) {
        if (file.size > 20 * 1024 * 1024) { showToast('Фото слишком большое (макс. 20 МБ)', 'error'); return; }
        try {
          const dataUrl = await compressChatImage(file);
          pendingMedia = { type: 'image', dataUrl, file: null, name: file.name || 'Фото.jpg', size: file.size, previewUrl: dataUrl };
          renderPendingMediaBar();
          document.getElementById('messageInput')?.focus();
        } catch (err) {
          showToast('Не удалось обработать фото', 'error');
        }
      } else {
        if (file.size > MAX_STORAGE_VIDEO_BYTES) { showToast('Видео слишком большое (макс. 25 МБ)', 'error'); return; }
        const previewUrl = URL.createObjectURL(file);
        pendingMedia = { type: 'video', dataUrl: '', file, name: file.name || 'Видео.mp4', size: file.size, previewUrl };
        renderPendingMediaBar();
        document.getElementById('messageInput')?.focus();
      }
    }

    function renderPendingMediaBar() {
      const bar = document.getElementById('mediaPreviewBar');
      const thumb = document.getElementById('mediaPreviewThumb');
      const title = document.getElementById('mediaPreviewTitle');
      const sub = document.getElementById('mediaPreviewSub');
      if (!bar || !pendingMedia) {
        if (bar) bar.classList.add('hidden');
        return;
      }
      if (pendingMedia.type === 'image') {
        thumb.innerHTML = `<img src="${escapeHtml(pendingMedia.previewUrl)}" alt="" class="w-full h-full object-cover" />`;
      } else {
        thumb.innerHTML = `<video src="${escapeHtml(pendingMedia.previewUrl)}" muted class="w-full h-full object-cover"></video>`;
      }
      title.textContent = pendingMedia.name;
      sub.textContent = `${pendingMedia.type === 'image' ? 'Фото' : 'Видео'} • ${formatFileSize(pendingMedia.size)} • Можно добавить подпись`;
      bar.classList.remove('hidden');
    }

    window.clearPendingMedia = function() {
      if (pendingMedia?.previewUrl && pendingMedia.previewUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(pendingMedia.previewUrl); } catch (e) {}
      }
      pendingMedia = null;
      const bar = document.getElementById('mediaPreviewBar');
      if (bar) bar.classList.add('hidden');
    };

    window.openMsgMediaById = function(msgId) {
      const entry = window.__hgMediaMap && window.__hgMediaMap[msgId];
      if (!entry || !entry.url) return;
      window.openMediaLightbox(entry.url, entry.caption || '', entry.type || 'image', entry.name || 'file');
    };

    window.downloadMsgMediaById = function(msgId) {
      const entry = window.__hgMediaMap && window.__hgMediaMap[msgId];
      if (!entry || !entry.url) return;
      window.downloadAnyFile(entry.url, entry.name || 'file');
    };

    window.openFeedPostMedia = function(postId) {
      const post = postsList.find(p => p.id === postId);
      if (!post || !post.imageUrl) return;
      window.openMediaLightbox(post.imageUrl, post.text || '', 'image', 'feed-photo.jpg');
    };

    window.downloadAnyFile = async function(url, filename = 'file') {
      if (!url) { showToast('Файл недоступен для скачивания', 'error'); return; }
      const safeName = String(filename || 'hypermes-file').replace(/[\\/:*?"<>|]/g, '_');
      try {
        if (url.startsWith('data:')) {
          const res = await fetch(url);
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
          showToast('Скачано: ' + safeName, 'success');
          return;
        }
        if (url.startsWith('blob:')) {
          const a = document.createElement('a');
          a.href = url;
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('Скачано: ' + safeName, 'success');
          return;
        }
        showToast('Скачивание файла...', 'info');
        const resp = await fetch(url);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
        showToast('Скачано: ' + safeName, 'success');
      } catch (e) {
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName;
        a.target = '_blank';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    };

    window.toggleLightboxFullscreen = function() {
      const box = document.getElementById('mediaLightbox');
      if (!box) return;
      if (!document.fullscreenElement) {
        (box.requestFullscreen || box.webkitRequestFullscreen || (() => {})).call(box);
      } else {
        (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document);
      }
    };

    function decodeDataUrlUtf8(dataUrl) {
      try {
        const comma = dataUrl.indexOf(',');
        if (comma === -1) return '';
        const meta = dataUrl.slice(0, comma);
        const body = dataUrl.slice(comma + 1);
        if (meta.includes(';base64')) {
          const bin = atob(body);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        }
        return decodeURIComponent(body);
      } catch (e) {
        return 'Не удалось декодировать содержимое файла.';
      }
    }

    window.openMediaLightbox = async function(url, caption = '', mediaType = 'image', fileName = '') {
      if (!url) return;
      const lowerName = String(fileName || '').toLowerCase();
      const isVid = mediaType === 'video' || /^data:video\//i.test(url) || /\.(mp4|webm|mov|mkv)(\?|$)/i.test(lowerName) || /\.(mp4|webm|mov|mkv)(\?|$)/i.test(url);
      const isPdf = mediaType === 'pdf' || /^data:application\/pdf/i.test(url) || lowerName.endsWith('.pdf') || /\.pdf(\?|$)/i.test(url);
      const codeExts = ['.js','.ts','.jsx','.tsx','.py','.html','.css','.json','.yml','.yaml','.xml','.sql','.sh','.bat','.ps1','.md','.txt','.log','.java','.cpp','.c','.h','.cs','.go','.rs','.php','.rb','.kt','.swift','.ini','.env','.csv'];
      const isCode = mediaType === 'code' || /^data:text\//i.test(url) || /^data:application\/(json|javascript|xml)/i.test(url) || codeExts.some(ext => lowerName.endsWith(ext));

      const imgEl = document.getElementById('mediaLightboxImg');
      const vidEl = document.getElementById('mediaLightboxVideo');
      const pdfEl = document.getElementById('mediaLightboxPdf');
      const codeWrap = document.getElementById('mediaLightboxCodeWrap');
      const codePre = document.getElementById('mediaLightboxCodePre');
      const codeLang = document.getElementById('mediaLightboxCodeLang');
      const codeCopy = document.getElementById('mediaLightboxCodeCopy');
      const dlBtn = document.getElementById('mediaLightboxDownload');
      const titleEl = document.getElementById('mediaLightboxTitle');
      const defaultName = fileName || (isVid ? 'hypermes-video.mp4' : (isPdf ? 'document.pdf' : 'hypermes-photo.jpg'));

      imgEl.classList.add('hidden'); imgEl.src = '';
      vidEl.pause(); vidEl.classList.add('hidden'); vidEl.src = '';
      if (pdfEl) { pdfEl.classList.add('hidden'); pdfEl.src = ''; }
      if (codeWrap) { codeWrap.classList.add('hidden'); }

      if (isVid) {
        vidEl.src = url;
        vidEl.classList.remove('hidden');
        vidEl.play().catch(() => {});
      } else if (isPdf && pdfEl) {
        let pdfSrc = url;
        if (url.startsWith('data:')) {
          try {
            const resp = await fetch(url);
            const blob = await resp.blob();
            pdfSrc = URL.createObjectURL(blob);
            pdfEl.dataset.blobUrl = pdfSrc;
          } catch (e) {}
        }
        pdfEl.src = pdfSrc;
        pdfEl.classList.remove('hidden');
      } else if (isCode && codeWrap && codePre) {
        let codeText = '';
        if (url.startsWith('data:')) {
          codeText = decodeDataUrlUtf8(url);
        } else {
          try {
            const r = await fetch(url);
            codeText = await r.text();
          } catch (e) {
            codeText = 'Предпросмотр недоступен. Нажмите «Скачать».';
          }
        }
        const extLabel = (lowerName.split('.').pop() || 'TEXT').toUpperCase();
        if (codeLang) codeLang.textContent = extLabel;
        codePre.textContent = codeText;
        if (codeCopy) {
          codeCopy.onclick = () => {
            navigator.clipboard?.writeText(codeText).then(() => showToast('Код скопирован в буфер!', 'success'));
          };
        }
        codeWrap.classList.remove('hidden');
      } else {
        imgEl.src = url;
        imgEl.classList.remove('hidden');
      }

      if (titleEl) titleEl.textContent = defaultName;
      if (dlBtn) dlBtn.onclick = () => window.downloadAnyFile(url, defaultName);
      document.getElementById('mediaLightboxCaption').textContent = caption || '';
      const lb = document.getElementById('mediaLightbox'); lb.classList.remove('hidden'); lb.style.display = 'flex';
    };

    window.closeMediaLightbox = function() {
      if (document.fullscreenElement) {
        try { document.exitFullscreen(); } catch (e) {}
      }
      const lb = document.getElementById('mediaLightbox'); lb.classList.add('hidden'); lb.style.display = 'none';
      document.getElementById('mediaLightboxImg').src = '';
      const vidEl = document.getElementById('mediaLightboxVideo');
      if (vidEl) { vidEl.pause(); vidEl.src = ''; }
      const pdfEl = document.getElementById('mediaLightboxPdf');
      if (pdfEl) {
        if (pdfEl.dataset.blobUrl) { try { URL.revokeObjectURL(pdfEl.dataset.blobUrl); } catch (e) {} delete pdfEl.dataset.blobUrl; }
        pdfEl.src = '';
        pdfEl.classList.add('hidden');
      }
      document.getElementById('mediaLightboxCodeWrap')?.classList.add('hidden');
    };

    const SYSTEM_CHAT_IDS = ['global_chat', 'news_channel'];
    const hgPresetIcon = ic => String.fromCharCode(57344 + ({'💬':6,'📢':3,'🚀':49,'⚡':50,'🔥':51,'🎮':52,'🎵':53,'💻':54,'🌍':37,'🎨':55,'📚':56,'🛡️':32}[ic] ?? 6));
    const CHAT_ICON_PRESETS = ['💬','📢','🚀','⚡','🔥','🎮','🎵','💻','🌍','🎨','📚','🛡️'];
    const SLOW_MODE_OPTIONS = [
      { sec: 0,  label: 'Выкл' },
      { sec: 5,  label: '5 сек' },
      { sec: 15, label: '15 сек' },
      { sec: 30, label: '30 сек' },
      { sec: 60, label: '1 мин' }
    ];

    let chatFilter = 'all';
    let createChatTab = 'group';
    let createChatDraft = {
      title: '', handle: '', description: '', isPublic: true,
      avatarColor: 'bg-indigo-500', initials: '💬', avatarUrl: '',
      signPosts: true, slowModeSec: 0, selectedMembers: [], memberSearch: ''
    };
    let infoPanelMode = 'overview';
    let inChatSearchOpen = false;
    let inChatSearchQuery = '';
    let inChatSearchMatches = [];
    let inChatSearchIdx = 0;
    const slowModeLastSent = {};
    const viewedPostIds = new Set();

    function generateInviteCode() {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = 'HG-';
      for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
      return code;
    }

    function normalizeHandle(raw) {
      return String(raw || '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
    }

    function isSystemChat(chat) {
      return !!(chat && SYSTEM_CHAT_IDS.includes(chat.id));
    }

    function isChatMember(chat, uid = currentUserId) {
      if (!chat || !uid) return false;
      if (isSystemChat(chat)) return true;
      if (chat.type === 'dm') return (chat.participants || []).includes(uid);
      if (chat.ownerId === uid) return true;
      if (Array.isArray(chat.admins) && chat.admins.includes(uid)) return true;
      if (Array.isArray(chat.members)) return chat.members.includes(uid);
      return true;
    }

    function isChatOwner(chat, uid = currentUserId) {
      return !!(chat && uid && chat.ownerId === uid);
    }

    function isChatAdmin(chat, uid = currentUserId) {
      if (!chat || !uid) return false;
      if (isAdmin() && uid === currentUserId) return true;
      if (chat.ownerId === uid) return true;
      if (Array.isArray(chat.admins) && chat.admins.includes(uid)) return true;
      return false;
    }

    function canWriteToChat(chat, uid = currentUserId) {
      if (!chat || !uid) return { ok: false, reason: '' };
      const u = usersMap[uid];
      if (u?.banned) return { ok: false, reason: ' Ваш аккаунт заблокирован администратором @Hypermes.' };
      if (chat.type === 'dm') {
        const peerId = (chat.participants || []).find(id => id !== uid);
        if (peerId && settings.blockedUsers.includes(peerId)) {
          return { ok: false, reason: 'Вы добавили этого пользователя в чёрный список. Разблокируйте его в профиле или настройках, чтобы писать.' };
        }
        return { ok: true, reason: '' };
      }
      if (!isChatMember(chat, uid)) {
        return { ok: false, reason: 'NOT_MEMBER' };
      }
      if (chat.type === 'channel') {
        if (chat.id === 'news_channel') {
          return isAdmin() ? { ok: true, reason: '' } : { ok: false, reason: ' Писать в канал «Новости HYPERMES» может только администратор Hypermes.' };
        }
        return isChatAdmin(chat, uid)
          ? { ok: true, reason: '' }
          : { ok: false, reason: ' Публиковать посты в этом канале могут только его администраторы.' };
      }
      if (Array.isArray(chat.muted) && chat.muted.includes(uid) && !isChatAdmin(chat, uid)) {
        return { ok: false, reason: ' Администратор ограничил вам отправку сообщений в этой группе.' };
      }
      if (chat.adminsOnly && !isChatAdmin(chat, uid)) {
        return { ok: false, reason: ' Включён режим «Только администраторы могут писать».' };
      }
      return { ok: true, reason: '' };
    }

    function getChatMemberCount(chat) {
      if (!chat) return 0;
      if (isSystemChat(chat)) return Object.keys(usersMap).length;
      if (Array.isArray(chat.members)) return chat.members.length;
      return Object.keys(usersMap).length;
    }

    function markChannelPostsViewed(chat, msgs) {
      if (!chat || chat.type !== 'channel' || !currentUserId || document.hidden) return;
      msgs.slice(-20).forEach(m => {
        if (viewedPostIds.has(m.id)) return;
        const views = Array.isArray(m.views) ? m.views : [];
        if (views.includes(currentUserId)) { viewedPostIds.add(m.id); return; }
        viewedPostIds.add(m.id);
        dbUpdate('hg_messages', m.id, { views: Array.from(new Set([...views, currentUserId])) }).catch(() => viewedPostIds.delete(m.id));
      });
    }

    window.openCreateChatModal = function(tab = 'group') {
      createChatTab = tab;
      createChatDraft = {
        title: '', handle: '', description: '', isPublic: true,
        avatarColor: tab === 'channel' ? AVATAR_GRADIENTS[5] : AVATAR_GRADIENTS[0],
        initials: tab === 'channel' ? '📢' : '💬',
        avatarUrl: '', signPosts: true, slowModeSec: 0, selectedMembers: [], memberSearch: ''
      };
      document.getElementById('createChatModal').classList.remove('hidden');
      renderCreateChatModal();
    };

    window.closeCreateChatModal = function() {
      document.getElementById('createChatModal').classList.add('hidden');
    };

    window.setCreateChatTab = function(tab) {
      createChatTab = tab;
      if (tab === 'channel' && createChatDraft.initials === '💬') createChatDraft.initials = '📢';
      if (tab === 'group' && createChatDraft.initials === '📢') createChatDraft.initials = '💬';
      renderCreateChatModal();
    };

    window.ccUpdateDraft = function(key, val) {
      createChatDraft[key] = val;
    };

    window.ccToggleDraft = function(key) {
      createChatDraft[key] = !createChatDraft[key];
      renderCreateChatModal();
    };

    window.ccToggleMember = function(uid) {
      const idx = createChatDraft.selectedMembers.indexOf(uid);
      if (idx > -1) createChatDraft.selectedMembers.splice(idx, 1);
      else createChatDraft.selectedMembers.push(uid);
      renderCreateChatModal();
    };

    window.ccTriggerAvatar = function() {
      const inp = document.getElementById('ccAvatarInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.ccHandleAvatarUpload = function(e) {
      const file = e.target?.files?.[0];
      if (!file || !file.type?.startsWith('image/')) { showToast('Выберите изображение', 'error'); return; }
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 256; canvas.height = 256;
          const ctx = canvas.getContext('2d');
          const s = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
          createChatDraft.avatarUrl = canvas.toDataURL('image/jpeg', 0.84);
          renderCreateChatModal();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };

    window.renderCreateChatModal = renderCreateChatModal;
    function renderCreateChatModal() {
      const tabs = [
        ['ccTabGroup', 'group'],
        ['ccTabChannel', 'channel'],
        ['ccTabJoin', 'join']
      ];
      tabs.forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = createChatTab === key
          ? 'px-3.5 py-2 rounded-xl text-xs font-semibold hg-accent-bg text-white transition'
          : 'px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 dark:text-[#8d887c] hover:bg-slate-100 dark:hover:bg-[#2b2930] transition';
      });

      const body = document.getElementById('createChatBody');
      if (createChatTab === 'join') {
        const publicDiscover = Object.values(chatsMap).filter(c =>
          (c.type === 'group' || c.type === 'channel') && c.isPublic && !isChatMember(c)
        );
        body.innerHTML = `
          <div class="space-y-4">
            <div class="p-4 rounded-2xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="text-sm font-semibold">Вход по инвайт-коду или @тегу</div>
              <div class="text-xs text-slate-500 dark:text-[#8d887c]">Введите код приглашения (например, <code>HG-7K9P2Q</code>) или публичный <code>@тег</code> чата/канала.</div>
              <div class="flex gap-2">
                <input id="joinCodeInput" type="text" placeholder="HG-XXXXXX или @channel" class="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
                <button onclick="joinByCodeOrHandle()" class="px-4 py-2.5 rounded-xl hg-accent-bg text-white text-xs font-bold transition">Войти</button>
              </div>
            </div>

            ${publicDiscover.length ? `
              <div class="space-y-2">
                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Открытые чаты и каналы (${publicDiscover.length})</div>
                ${publicDiscover.map(c => `
                  <div class="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      ${avatarBoxHtml(c, 'w-10 h-10 rounded-xl text-sm')}
                      <div class="min-w-0">
                        <div class="text-sm font-semibold truncate flex items-center gap-1">${escapeHtml(c.title)}${renderBadges(c.badges, true)}</div>
                        <div class="text-[11px] text-slate-500 dark:text-[#8d887c] truncate">${c.type === 'channel' ? 'Канал' : 'Группа'}${c.handle ? ' • @' + escapeHtml(c.handle) : ''} • ${getChatMemberCount(c)} уч.</div>
                      </div>
                    </div>
                    <button onclick="joinChatById('${c.id}'); closeCreateChatModal();" class="px-3.5 py-2 rounded-xl hg-accent-bg text-white text-xs font-bold flex-shrink-0 transition">${c.type === 'channel' ? 'Подписаться' : 'Вступить'}</button>
                  </div>
                `).join('')}
              </div>
            ` : `<div class="text-center py-6 text-xs text-slate-500 dark:text-[#8d887c]">Вы уже состоите во всех публичных чатах и каналах, либо новых пока нет.</div>`}
          </div>
        `;
        return;
      }

      const isChannel = createChatTab === 'channel';
      const d = createChatDraft;
      const mq = (d.memberSearch || '').toLowerCase();
      const otherUsers = Object.values(usersMap).filter(u =>
        u.id !== currentUserId && (!window.HGF || window.HGF.isFriend(u.id)) &&
        (!mq || u.displayName.toLowerCase().includes(mq) || u.username.toLowerCase().includes(mq))
      );

      body.innerHTML = `
        <div class="space-y-4">
          <div class="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
            <div class="flex items-center gap-3.5">
              <div onclick="ccTriggerAvatar()" title="Загрузить фото" class="relative group cursor-pointer flex-shrink-0">
                ${avatarBoxHtml(d, 'w-14 h-14 rounded-2xl text-xl')}
                <div class="absolute inset-0 rounded-2xl bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[9px] font-bold uppercase">Фото</div>
              </div>
              <div class="min-w-0 flex-1 space-y-1.5">
                <input id="ccAvatarInput" type="file" accept="image/*" class="hidden" onchange="ccHandleAvatarUpload(event)" />
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" onclick="ccTriggerAvatar()" class="px-3 py-1.5 rounded-xl hg-accent-bg text-white text-[11px] font-bold transition">Загрузить фото</button>
                  ${d.avatarUrl ? `<button type="button" onclick="ccUpdateDraft('avatarUrl',''); renderCreateChatModal();" class="px-3 py-1.5 rounded-xl bg-red-500/10 text-red-500 text-[11px] font-semibold">Убрать</button>` : ''}
                </div>
                <div class="flex flex-wrap gap-1">
                  ${CHAT_ICON_PRESETS.map(ic => `<button type="button" onclick="ccUpdateDraft('initials','${ic}'); ccUpdateDraft('avatarUrl',''); renderCreateChatModal();" class="w-7 h-7 rounded-lg text-sm flex items-center justify-center border ${!d.avatarUrl && d.initials === ic ? 'hg-accent-border hg-accent-soft' : 'border-transparent hover:bg-slate-200 dark:hover:bg-[#322f2b]'}">${hgPresetIcon(ic)}</button>`).join('')}
                </div>
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-[#49454f]">
              ${AVATAR_GRADIENTS.map(g => `<button type="button" onclick="ccUpdateDraft('avatarColor','${g}'); renderCreateChatModal();" class="w-8 h-8 rounded-lg ${g} flex items-center justify-center text-white text-sm ${d.avatarColor === g ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#262421] ring-slate-900 dark:ring-white' : 'opacity-80'}">${d.avatarColor === g ? '' : ''}</button>`).join('')}
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">${isChannel ? 'Название канала' : 'Название группы'} *</label>
              <input type="text" maxlength="48" value="${escapeHtml(d.title)}" oninput="ccUpdateDraft('title', this.value)" placeholder="${isChannel ? 'Например: Технологии дня' : 'Например: Команда проекта'}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">Публичный @тег (необязательно)</label>
              <input type="text" maxlength="25" value="${escapeHtml(d.handle)}" oninput="ccUpdateDraft('handle', this.value)" placeholder="@my_channel" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">Описание</label>
            <textarea rows="2" maxlength="200" oninput="ccUpdateDraft('description', this.value)" placeholder="О чём этот ${isChannel ? 'канал' : 'чат'}..." class="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm resize-none focus:outline-none">${escapeHtml(d.description)}</textarea>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="ccUpdateDraft('isPublic', true); renderCreateChatModal();" class="p-3 rounded-xl border text-left transition ${d.isPublic ? 'hg-accent-border hg-accent-soft' : 'border-slate-200 dark:border-[#49454f]'}">
              <div class="text-xs font-bold">Публичный</div>
              <div class="text-[11px] text-slate-500 dark:text-[#8d887c] mt-0.5">Виден в поиске всем</div>
            </button>
            <button type="button" onclick="ccUpdateDraft('isPublic', false); renderCreateChatModal();" class="p-3 rounded-xl border text-left transition ${!d.isPublic ? 'hg-accent-border hg-accent-soft' : 'border-slate-200 dark:border-[#49454f]'}">
              <div class="text-xs font-bold">Приватный</div>
              <div class="text-[11px] text-slate-500 dark:text-[#8d887c] mt-0.5">Только по коду / приглашению</div>
            </button>
          </div>

          ${isChannel ? `
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f]">
              <div>
                <div class="text-xs font-semibold">Подписывать посты именем автора</div>
                <div class="text-[11px] text-slate-500 dark:text-[#8d887c]">Показывать, кто из админов опубликовал запись</div>
              </div>
              <button type="button" role="switch" aria-checked="${!!d.signPosts}" onclick="ccToggleDraft('signPosts')" class="hg-switch"></button>
            </div>
          ` : `
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-2">
              <div class="text-xs font-semibold">Медленный режим (Slow Mode)</div>
              <div class="flex flex-wrap gap-1.5">
                ${SLOW_MODE_OPTIONS.map(o => `<button type="button" onclick="ccUpdateDraft('slowModeSec', ${o.sec}); renderCreateChatModal();" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${d.slowModeSec === o.sec ? 'hg-accent-border hg-accent-soft hg-accent-text' : 'border-slate-300 dark:border-[#49454f]'}">${o.label}</button>`).join('')}
              </div>
            </div>
          `}

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Пригласить друзей (${d.selectedMembers.length})</span>
            </div>
            <input type="text" value="${escapeHtml(d.memberSearch)}" oninput="ccUpdateDraft('memberSearch', this.value); renderCreateChatModal();" placeholder="Поиск пользователей..." class="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-xs focus:outline-none" />
            <div class="max-h-36 overflow-y-auto custom-scroll space-y-1 pr-1">
              ${otherUsers.map(u => {
                const sel = d.selectedMembers.includes(u.id);
                return `
                  <div onclick="ccToggleMember('${u.id}')" class="flex items-center justify-between gap-2 p-2 rounded-xl cursor-pointer border transition ${sel ? 'hg-accent-border hg-accent-soft' : 'border-transparent hover:bg-slate-100 dark:hover:bg-[#2b2930]'}">
                    <div class="flex items-center gap-2.5 min-w-0">
                      ${avatarBoxHtml(u, 'w-8 h-8 rounded-lg text-xs')}
                      <div class="min-w-0">
                        <div class="text-xs font-semibold truncate">${escapeHtml(u.displayName)}</div>
                        <div class="text-[11px] text-slate-500 dark:text-[#8d887c]">${escapeHtml(u.username)}</div>
                      </div>
                    </div>
                    <span class="w-5 h-5 rounded flex items-center justify-center text-xs font-bold ${sel ? 'hg-accent-bg text-white' : 'border border-slate-400 dark:border-[#5a564b]'}">${sel ? '' : ''}</span>
                  </div>
                `;
              }).join('') || `<div class="text-xs text-slate-400 text-center py-2">Здесь появятся ваши друзья. Добавьте их кнопкой «Друзья» в шапке списка чатов</div>`}
            </div>
          </div>

          <button onclick="submitCreateChat()" class="w-full py-3 rounded-xl hg-accent-bg text-white font-bold text-sm transition">${isChannel ? 'Создать канал' : 'Создать группу'}</button>
        </div>
      `;
    }

    window.submitCreateChat = async function() {
      const d = createChatDraft;
      const title = (d.title || '').trim();
      if (title.length < 2) { showToast('Введите название (от 2 символов)', 'error'); return; }

      const handle = normalizeHandle(d.handle);
      if (handle) {
        const dup = Object.values(chatsMap).some(c => c.handle && c.handle.toLowerCase() === handle);
        if (dup) { showToast('Этот @тег уже занят другим чатом/каналом', 'error'); return; }
      }

      const type = createChatTab === 'channel' ? 'channel' : 'group';
      const id = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const members = Array.from(new Set([currentUserId, ...d.selectedMembers.filter(id => !window.HGF || window.HGF.isFriend(id) || isAdmin())]));
      const inviteCode = generateInviteCode();

      const chatObj = {
        id,
        type,
        title,
        handle,
        description: (d.description || '').trim(),
        isPublic: !!d.isPublic,
        inviteCode,
        ownerId: currentUserId,
        admins: [currentUserId],
        members,
        muted: [],
        adminsOnly: false,
        signPosts: type === 'channel' ? !!d.signPosts : true,
        slowModeSec: type === 'group' ? (Number(d.slowModeSec) || 0) : 0,
        pinnedMessageId: '',
        avatarColor: d.avatarColor || 'bg-indigo-500',
        avatarUrl: d.avatarUrl || '',
        initials: d.initials || title.slice(0, 2).toUpperCase(),
        badges: { verified: false, premium: false, staff: false, scam: false },
        createdAt: Date.now()
      };

      await dbSet('hg_chats', id, chatObj);
      closeCreateChatModal();
      selectChat(id);
      showToast(type === 'channel' ? `Канал «${title}» создан!` : `Группа «${title}» создана!`, 'success');
    };

    window.joinChatById = async function(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || !currentUserId) return;
      if ((settings.hiddenChats || []).includes(chatId)) {
        await persistHiddenChats((settings.hiddenChats || []).filter(id => id !== chatId));
      }
      if (isChatMember(chat)) { selectChat(chatId); return; }
      const members = Array.from(new Set([...(chat.members || []), currentUserId]));
      await dbUpdate('hg_chats', chatId, { members });
      selectChat(chatId);
      showToast(chat.type === 'channel' ? `Вы подписались на «${chat.title}»` : `Вы вступили в «${chat.title}»`, 'success');
    };

    window.joinActiveChat = function() {
      if (activeChatId) joinChatById(activeChatId);
    };

    window.joinByCodeOrHandle = async function() {
      const raw = (document.getElementById('joinCodeInput')?.value || '').trim();
      if (!raw) { showToast('Введите код или @тег', 'error'); return; }
      const upper = raw.toUpperCase();
      const handle = normalizeHandle(raw);
      try { await apiRequest({ action: 'join_by_code', code: upper }); await syncFromApi(true); } catch (e) {}
      const found = Object.values(chatsMap).find(c =>
        (c.type === 'group' || c.type === 'channel') &&
        ((c.inviteCode && c.inviteCode.toUpperCase() === upper) || (handle && c.handle && c.handle.toLowerCase() === handle))
      );
      if (!found) { showToast('Чат или канал с таким кодом/@тегом не найден', 'error'); return; }
      await joinChatById(found.id);
      closeCreateChatModal();
    };

    window.leaveChat = async function(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || isSystemChat(chat)) return;
      if (isChatOwner(chat)) { showToast('Владелец не может выйти — сначала удалите чат или передайте права', 'error'); return; }
      const members = (chat.members || []).filter(id => id !== currentUserId);
      const admins = (chat.admins || []).filter(id => id !== currentUserId);
      await dbUpdate('hg_chats', chatId, { members, admins });
      closeInfoPanel();
      if (activeChatId === chatId) activeChatId = 'global_chat';
      renderIfLoggedIn();
      showToast(chat.type === 'channel' ? 'Вы отписались от канала' : 'Вы вышли из группы');
    };

    window.deleteCustomChat = async function(chatId, skipConfirm = false) {
      const chat = chatsMap[chatId];
      if (!chat || isSystemChat(chat)) { showToast('Системный чат нельзя удалить', 'error'); return; }
      if (!isChatOwner(chat) && !isAdmin()) return;
      if (!skipConfirm) {
        document.getElementById('confirmChatTitle').textContent = `Удалить «${chat.title}»?`;
        document.getElementById('confirmChatDesc').textContent = 'Чат будет безвозвратно удалён для всех участников.';
        document.getElementById('confirmChatActions').innerHTML = `
          <button type="button" onclick="confirmActionDeleteForAll('${chatId}')" class="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition">Удалить для всех</button>
          <button type="button" onclick="closeConfirmChatModal()" class="w-full py-2 px-4 rounded-xl border border-slate-200 dark:border-[#49454f] hover:bg-slate-100 dark:hover:bg-[#2b2930] text-xs font-semibold text-slate-500 dark:text-[#8d887c] transition">Отмена</button>
        `;
        document.getElementById('confirmChatModal').classList.remove('hidden');
        return;
      }
      await dbDelete('hg_chats', chatId);
      closeInfoPanel();
      if (activeChatId === chatId) activeChatId = 'global_chat';
      renderIfLoggedIn();
      showToast('Чат удалён');
    };

    window.setInfoPanelMode = function(mode) {
      infoPanelMode = mode;
      renderInfoPanel();
    };

    window.copyInviteCode = function(code) {
      navigator.clipboard?.writeText(code).then(() => showToast(`Код ${code} скопирован`, 'success')).catch(() => showToast(code));
    };

    window.regenerateInviteCode = async function(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat)) return;
      const inviteCode = generateInviteCode();
      await dbUpdate('hg_chats', chatId, { inviteCode });
      showToast(`Новый код: ${inviteCode}`, 'success');
    };

    window.addMemberByUsername = async function(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat)) return;
      const raw = document.getElementById('addMemberInput')?.value || '';
      const uid = normalizeId(raw);
      if (!uid || !usersMap[uid]) { showToast('Пользователь не найден', 'error'); return; }
      if (window.HGF && !window.HGF.isFriend(uid) && !isAdmin()) { showToast('Приглашать можно только друзей', 'error'); return; }
      const members = Array.from(new Set([...(chat.members || []), uid]));
      try { await dbUpdate('hg_chats', chatId, { members }); } catch (e) { showToast(e && e.message || 'Не удалось добавить', 'error'); return; }
      showToast(`${usersMap[uid].displayName} добавлен`, 'success');
    };

    window.chatToggleAdmin = async function(chatId, uid) {
      const chat = chatsMap[chatId];
      if (!chat || (!isChatOwner(chat) && !isAdmin()) || uid === chat.ownerId) return;
      const admins = new Set(chat.admins || []);
      if (admins.has(uid)) admins.delete(uid); else admins.add(uid);
      await dbUpdate('hg_chats', chatId, { admins: Array.from(admins) });
      showToast(admins.has(uid) ? 'Назначен администратором' : 'Снят с админов', 'success');
    };

    window.chatToggleMute = async function(chatId, uid) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat) || uid === chat.ownerId || ADMIN_IDS.includes(uid)) return;
      const muted = new Set(chat.muted || []);
      if (muted.has(uid)) muted.delete(uid); else muted.add(uid);
      await dbUpdate('hg_chats', chatId, { muted: Array.from(muted) });
      const targetName = usersMap[uid]?.displayName || uid;
      showToast(muted.has(uid) ? `${targetName} получил мут ` : `С ${targetName} снят мут`, 'info');
    };

    window.chatKickMember = async function(chatId, uid) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat) || uid === chat.ownerId) return;
      const members = (chat.members || []).filter(id => id !== uid);
      const admins = (chat.admins || []).filter(id => id !== uid);
      const muted = (chat.muted || []).filter(id => id !== uid);
      await dbUpdate('hg_chats', chatId, { members, admins, muted });
      showToast('Участник исключён');
    };

    window.chatTriggerEditAvatar = function() {
      const inp = document.getElementById('editChatAvatarInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.chatHandleEditAvatar = function(e, chatId) {
      const file = e.target?.files?.[0];
      if (!file || !file.type?.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 256; canvas.height = 256;
          const ctx = canvas.getContext('2d');
          const s = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
          await dbUpdate('hg_chats', chatId, { avatarUrl: canvas.toDataURL('image/jpeg', 0.84) });
          showToast('Фото обновлено', 'success');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };

    window.saveChatSettings = async function(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat)) return;
      const title = (document.getElementById('editChatTitle')?.value || '').trim();
      if (title.length < 2) { showToast('Название слишком короткое', 'error'); return; }
      const description = (document.getElementById('editChatDesc')?.value || '').trim();
      const handle = normalizeHandle(document.getElementById('editChatHandle')?.value || '');
      if (handle) {
        const dup = Object.values(chatsMap).some(c => c.id !== chatId && c.handle && c.handle.toLowerCase() === handle);
        if (dup) { showToast('Этот @тег уже занят', 'error'); return; }
      }
      await dbUpdate('hg_chats', chatId, { title, description, handle });
      showToast('Настройки чата сохранены', 'success');
      setInfoPanelMode('overview');
    };

    window.chatToggleField = async function(chatId, field) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat)) return;
      await dbUpdate('hg_chats', chatId, { [field]: !chat[field] });
    };

    window.chatSetSlowMode = async function(chatId, sec) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat)) return;
      await dbUpdate('hg_chats', chatId, { slowModeSec: Number(sec) || 0 });
      showToast(sec ? `Медленный режим: ${sec} сек` : 'Медленный режим выключен', 'success');
    };

    let activePinSlotIdx = 0;

    function getChatPinnedIds(chat) {
      if (!chat) return [];
      const arr = Array.isArray(chat.pinnedMessageIds) ? [...chat.pinnedMessageIds] : [];
      if (chat.pinnedMessageId && !arr.includes(chat.pinnedMessageId)) {
        arr.unshift(chat.pinnedMessageId);
      }
      return arr.filter(Boolean);
    }

    window.ctxTogglePin = async function() {
      const id = ctxMsgId;
      document.getElementById('msgContextMenu').classList.add('hidden');
      const chat = chatsMap[activeChatId];
      if (!chat || !id || !isChatAdmin(chat)) return;
      const pins = getChatPinnedIds(chat);
      const existsIdx = pins.indexOf(id);
      let added = false;
      if (existsIdx > -1) {
        pins.splice(existsIdx, 1);
      } else {
        if (pins.length >= 5) {
          pins.pop();
        }
        pins.unshift(id);
        added = true;
      }
      activePinSlotIdx = 0;
      await dbUpdate('hg_chats', chat.id, {
        pinnedMessageIds: pins,
        pinnedMessageId: pins[0] || ''
      });
      showToast(added ? `Закреплено (слотов: ${pins.length}/5)` : 'Сообщение откреплено', 'success');
    };

    window.unpinSpecificMessage = async function(msgId) {
      const chat = chatsMap[activeChatId];
      if (!chat || !isChatAdmin(chat)) return;
      const pins = getChatPinnedIds(chat).filter(x => x !== msgId);
      activePinSlotIdx = 0;
      await dbUpdate('hg_chats', chat.id, {
        pinnedMessageIds: pins,
        pinnedMessageId: pins[0] || ''
      });
      document.getElementById('allPinsDropdown')?.classList.add('hidden');
      showToast('Сообщение откреплено');
    };

    window.unpinCurrentChatMessage = async function() {
      const chat = chatsMap[activeChatId];
      if (!chat || !isChatAdmin(chat)) return;
      const allChatMsgs = messagesList.filter(m => m.chatId === chat.id);
      const chatLimit = Math.max(40, Number(window.__hgChatN) || 40);
      const msgs = allChatMsgs.slice(-chatLimit);
      const validPins = getChatPinnedIds(chat).filter(pid => msgs.some(m => m.id === pid));
      const curId = validPins[activePinSlotIdx % Math.max(1, validPins.length)] || validPins[0];
      if (curId) await window.unpinSpecificMessage(curId);
    };

    window.cyclePinnedSlot = function() {
      const chat = chatsMap[activeChatId];
      if (!chat) return;
      const msgs = messagesList.filter(m => m.chatId === chat.id);
      const validPins = getChatPinnedIds(chat).filter(pid => msgs.some(m => m.id === pid));
      if (validPins.length <= 1) return;
      activePinSlotIdx = (activePinSlotIdx + 1) % validPins.length;
      renderPinnedBanner(chat, msgs);
      scrollToMsg(validPins[activePinSlotIdx]);
    };

    window.toggleAllPinsDropdown = function() {
      const dd = document.getElementById('allPinsDropdown');
      if (!dd) return;
      dd.classList.toggle('hidden');
    };

    window.jumpToPinned = function() {
      const chat = chatsMap[activeChatId];
      if (!chat) return;
      const msgs = messagesList.filter(m => m.chatId === chat.id);
      const validPins = getChatPinnedIds(chat).filter(pid => msgs.some(m => m.id === pid));
      const targetId = validPins[activePinSlotIdx % Math.max(1, validPins.length)] || validPins[0];
      if (targetId) scrollToMsg(targetId);
    };

    function renderPinnedBanner(chat, msgs) {
      const banner = document.getElementById('pinnedBanner');
      const textEl = document.getElementById('pinnedBannerText');
      const unpinBtn = document.getElementById('btnUnpinBanner');
      const badgeEl = document.getElementById('pinnedSlotsBadge');
      const cycleBtn = document.getElementById('btnCyclePin');
      const allBtn = document.getElementById('btnAllPinsList');
      const ddEl = document.getElementById('allPinsDropdown');

      if (!banner || !chat) {
        if (banner) banner.classList.add('hidden');
        return;
      }
      const validPins = getChatPinnedIds(chat)
        .map(pid => msgs.find(m => m.id === pid))
        .filter(Boolean);

      if (!validPins.length) {
        banner.classList.add('hidden');
        if (ddEl) ddEl.classList.add('hidden');
        return;
      }
      if (activePinSlotIdx >= validPins.length) activePinSlotIdx = 0;
      const pinned = validPins[activePinSlotIdx];
      textEl.textContent = getMessagePreviewText(pinned);

      const multi = validPins.length > 1;
      if (badgeEl) {
        badgeEl.textContent = `${activePinSlotIdx + 1}/${validPins.length}`;
        badgeEl.classList.toggle('hidden', !multi);
      }
      if (cycleBtn) cycleBtn.classList.toggle('hidden', !multi);
      if (allBtn) allBtn.classList.toggle('hidden', !multi);
      if (unpinBtn) unpinBtn.classList.toggle('hidden', !isChatAdmin(chat));

      if (ddEl) {
        const canAdm = isChatAdmin(chat);
        ddEl.innerHTML = validPins.map((pm, idx) => `
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-white/10 text-xs">
            <div onclick="activePinSlotIdx=${idx}; scrollToMsg('${pm.id}'); document.getElementById('allPinsDropdown').classList.add('hidden');" class="min-w-0 flex-1 cursor-pointer">
              <span class="font-bold hg-accent-text mr-1.5">#${idx + 1}</span>
              <span class="text-slate-200 truncate">${escapeHtml(getMessagePreviewText(pm))}</span>
            </div>
            ${canAdm ? `<button type="button" onclick="event.stopPropagation(); window.unpinSpecificMessage('${pm.id}')" class="text-red-400 hover:text-red-300 px-1.5"></button>` : ''}
          </div>
        `).join('');
      }

      banner.classList.remove('hidden');
    }

    window.toggleChatSearch = function(force) {
      inChatSearchOpen = typeof force === 'boolean' ? force : !inChatSearchOpen;
      const bar = document.getElementById('inChatSearchBar');
      bar.classList.toggle('hidden', !inChatSearchOpen);
      if (inChatSearchOpen) {
        const inp = document.getElementById('inChatSearchInput');
        inp.focus();
        updateInChatSearch(inp.value);
      } else {
        inChatSearchQuery = '';
        inChatSearchMatches = [];
        document.getElementById('inChatSearchInput').value = '';
        document.getElementById('inChatSearchCount').textContent = '';
      }
    };

    window.updateInChatSearch = function(val) {
      inChatSearchQuery = (val || '').trim().toLowerCase();
      const countEl = document.getElementById('inChatSearchCount');
      if (!inChatSearchQuery) {
        inChatSearchMatches = [];
        countEl.textContent = '';
        return;
      }
      inChatSearchMatches = messagesList
        .filter(m => m.chatId === activeChatId && (m.text || '').toLowerCase().includes(inChatSearchQuery))
        .map(m => m.id);
      inChatSearchIdx = inChatSearchMatches.length - 1;
      if (inChatSearchMatches.length) {
        countEl.textContent = `${inChatSearchIdx + 1} / ${inChatSearchMatches.length}`;
        scrollToMsg(inChatSearchMatches[inChatSearchIdx]);
      } else {
        countEl.textContent = '0 / 0';
      }
    };

    window.stepInChatSearch = function(delta) {
      if (!inChatSearchMatches.length) return;
      inChatSearchIdx = (inChatSearchIdx + delta + inChatSearchMatches.length) % inChatSearchMatches.length;
      document.getElementById('inChatSearchCount').textContent = `${inChatSearchIdx + 1} / ${inChatSearchMatches.length}`;
      scrollToMsg(inChatSearchMatches[inChatSearchIdx]);
    };

    window.setChatFilter = function(f) {
      if (f === 'new') return window.hgNewFolder();
      if (f === 'edit') return window.hgEditFolders();
      chatFilter = f;
      renderChatList();
    };

    const WN_PREFIX = 'HGSTORE:';
    function wnRead() {
      try {
        if (window.name && window.name.startsWith(WN_PREFIX)) return JSON.parse(window.name.slice(WN_PREFIX.length)) || {};
      } catch (e) {}
      return {};
    }
    function wnWrite(obj) {
      try { window.name = WN_PREFIX + JSON.stringify(obj); } catch (e) {}
    }

    let persistentStorageOk = true;

    function probeStorage() {
      let ok = false;
      try {
        window.localStorage.setItem('__hg_probe', '1');
        ok = window.localStorage.getItem('__hg_probe') === '1';
        window.localStorage.removeItem('__hg_probe');
      } catch (e) { ok = false; }
      persistentStorageOk = ok;
      const w = document.getElementById('storageWarning');
      if (w) w.classList.toggle('hidden', ok);
      return ok;
    }

    const store = {
      get(key) {
        try { const v = window.localStorage.getItem(key); if (v !== null && v !== undefined) return v; } catch (e) {}
        try { const v = window.sessionStorage.getItem(key); if (v !== null && v !== undefined) return v; } catch (e) {}
        const wn = wnRead();
        return Object.prototype.hasOwnProperty.call(wn, key) ? wn[key] : null;
      },
      set(key, value) {
        value = String(value);
        let ok = false;
        try { window.localStorage.setItem(key, value); ok = true; } catch (e) {}
        try { window.sessionStorage.setItem(key, value); ok = true; } catch (e) {}
        if (!ok) persistentStorageOk = false;
        if (key !== FALLBACK_KEY) {
          const wn = wnRead(); wn[key] = value; wnWrite(wn);
        }
      },
      remove(key) {
        try { window.localStorage.removeItem(key); } catch (e) {}
        try { window.sessionStorage.removeItem(key); } catch (e) {}
        const wn = wnRead(); delete wn[key]; wnWrite(wn);
      }
    };

    const FALLBACK_KEY = 'hyperchat_fallback_db_v2';
    const SESSION_KEY = 'hyperchat_session_v1';
    const LAST_LOGIN_KEY = 'hyperchat_last_login_v1';
    const LAST_CHAT_KEY = 'hyperchat_last_chat_v1';
    const SETTINGS_KEY = 'hyperchat_settings_v1';
    const PIN_UNLOCKED_KEY = 'hyperchat_pin_unlocked_v1';

    let sessionRestoreDone = false;
    let cloudSession = null;
    let cloudUid = null;

    function readJson(key, fallback) {
      try {
        const raw = store.get(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    }
    function writeJson(key, value) {
      try { store.set(key, JSON.stringify(value)); } catch (e) {}
    }
    function removeKey(key) {
      try { store.remove(key); } catch (e) {}
    }

    let settings = { ...DEFAULT_SETTINGS, ...readJson(SETTINGS_KEY, {}) };
    if (!Array.isArray(settings.blockedUsers)) settings.blockedUsers = [];
    if (!Array.isArray(settings.hiddenChats)) settings.hiddenChats = [];
    if (!Array.isArray(settings.mutedChats)) settings.mutedChats = [];

    let settingsSyncTimer = null;
    function saveSettings() {
      writeJson(SETTINGS_KEY, settings);
      applySettings();
      if (currentUserId && usersMap[currentUserId]) {
        clearTimeout(settingsSyncTimer);
        settingsSyncTimer = setTimeout(() => {
          if (currentUserId && usersMap[currentUserId]) {
            dbUpdate('hg_users', currentUserId, { hgSettings: { ...settings } }).catch(() => {});
          }
        }, 700);
      }
    }

    function hexToRgba(hex, alpha) {
      const clean = String(hex || '').replace('#', '').trim();
      if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(88, 101, 242, ${alpha})`;
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    window.resetCustomColorsOnly = function() {
      settings.customAccentHex = '';
      settings.customOutBubbleHex = '';
      settings.customInBubbleHex = '';
      settings.customChatBgHex = '';
      settings.customSidebarBgHex = '';
      settings.customTextHex = '';
      saveSettings();
      renderSettingsModal();
      showToast('Свои цвета сброшены', 'success');
    };

    window.handleCustomWallpaperUpload = function(e) {
      const file = e.target?.files?.[0];
      if (!file || !file.type?.startsWith('image/')) return;
      compressChatImage(file).then(url => {
        setSetting('customWallpaperUrl', url);
        showToast('Свои обои установлены!', 'success');
      }).catch(() => showToast('Ошибка загрузки обоев', 'error'));
    };

    function applySettings() {
      const isDark = settings.theme === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      document.body.classList.toggle('dc-light', !isDark);

      const acc = ACCENT_PRESETS.find(a => a.id === settings.accent) || ACCENT_PRESETS[0];
      const mainHex = /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex || '') ? settings.customAccentHex : acc.main;
      const hoverHex = /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex || '') ? settings.customAccentHex + 'dd' : acc.hover;
      const softRgba = /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex || '') ? hexToRgba(settings.customAccentHex, 0.16) : acc.soft;

      document.documentElement.style.setProperty('--hg-accent', mainHex);
      document.documentElement.style.setProperty('--hg-accent-hover', hoverHex);
      document.documentElement.style.setProperty('--hg-accent-soft', softRgba);

      document.documentElement.style.setProperty('--hg-msg-font', `${settings.fontSize}px`);
      document.documentElement.style.setProperty('--hg-bubble-radius', `${settings.bubbleRadius}px`);

      let customStyleTag = document.getElementById('hcCustomVars');
      if (!customStyleTag) {
        customStyleTag = document.createElement('style');
        customStyleTag.id = 'hcCustomVars';
        document.head.appendChild(customStyleTag);
      }
      const fontMap = {
        'Inter': "'Inter', system-ui, sans-serif",
        'Mono': "'JetBrains Mono', 'Fira Code', monospace",
        'Serif': "'Georgia', 'Times New Roman', serif",
        'Rounded': "'Bricolage Grotesque', 'Instrument Sans', sans-serif"
      };
      const chosenFont = fontMap[settings.fontFamily] || fontMap['Inter'];
      const outBubbleCss = settings.customOutBubbleHex ? `background-color: ${settings.customOutBubbleHex} !important; color: #ffffff !important; padding: 8px 13px !important;` : '';
      const inBubbleCss = settings.customInBubbleHex ? `background-color: ${settings.customInBubbleHex} !important; padding: 8px 13px !important;` : '';
      const chatBgCss = settings.customWallpaperUrl ? `background-image: url('${settings.customWallpaperUrl}') !important; background-size: cover !important; background-position: center !important;`
        : (settings.customChatBgHex ? `background: ${settings.customChatBgHex} !important; background-image: none !important;` : '');
      const sidebarBgCss = settings.customSidebarBgHex ? `background: ${settings.customSidebarBgHex} !important;` : '';
      const textColCss = settings.customTextHex ? `color: ${settings.customTextHex} !important;` : '';
      const spacingGap = settings.messageSpacing === 'spacious' ? '0.35rem' : (settings.messageSpacing === 'tight' ? '0px' : '0.1rem');
      const avRadius = settings.avatarShape === 'square' ? '8px' : (settings.avatarShape === 'squircle' ? '14px' : '9999px');

      customStyleTag.textContent = `
        html, body, #app { font-family: ${chosenFont} !important; ${textColCss} }
        #leftSidebar { ${sidebarBgCss} }
        #messagesContainer, #emptyChatState, #feedScrollArea { ${chatBgCss} }
        #messagesContainer { gap: ${spacingGap} !important; }
        .hg-bubble-out { ${outBubbleCss} }
        .hg-bubble:not(.hg-bubble-out) { ${inBubbleCss} }
        .dc-msg-row img, #feedPostsList img, #feedImagePreviewWrap img { border-radius: 4px !important; }
        #chatHeaderAvatar, #bottomUserAvatar, #feedComposerAvatar { border-radius: ${avRadius} !important; }
      `;

      const wpClass = 'wp-' + (settings.wallpaper || 'lines');
      const addTheme = isDark ? 'chat-wallpaper-dark' : 'chat-wallpaper-light';
      const remTheme = isDark ? 'chat-wallpaper-light' : 'chat-wallpaper-dark';
      ['messagesContainer', 'emptyChatState', 'authScreen', 'pinLockScreen'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove(remTheme, 'wp-lines', 'wp-grid', 'wp-dots', 'wp-solid');
        el.classList.add(addTheme, wpClass);
      });

      document.body.classList.toggle('hg-compact', !!settings.compactMode);
      document.body.classList.toggle('hg-no-anim', !!settings.reduceMotion);

      const input = document.getElementById('messageInput');
      if (input) {
        input.placeholder = settings.sendOnEnter
          ? 'Сообщение'
          : 'Сообщение (Ctrl+Enter — отправить)';
      }

      const lockBtn = document.getElementById('drawerBtnLock');
      if (lockBtn) lockBtn.classList.toggle('hidden', !settings.pinCode);

      if (currentUserId) {
        // Theme/appearance changes are CSS-only: never rebuild the active chat DOM.
        // Refresh only the sidebar list so visibility-related preferences still apply.
        try { renderChatList(); } catch (e) { console.warn('chat list refresh after settings:', e); }
      }
    }

    let audioCtx = null;
    function playSound(kind = 'send') {
      if (!settings.soundEnabled || settings.dndMode || settings.soundVolume <= 0) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const vol = (settings.soundVolume / 100) * 0.12;
        const now = audioCtx.currentTime;

        osc.type = 'sine';
        if (kind === 'send') {
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
        } else {
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);
        }

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } catch (e) {}
    }

    function hideSessionLoader(showAuth) {
      const l = document.getElementById('sessionLoader');
      if (l) {
        l.classList.add('hidden');
        l.style.display = 'none';
      }
      if (showAuth && !currentUserId) {
        const authEl = document.getElementById('authScreen');
        if (authEl) {
          authEl.classList.remove('hidden');
          authEl.style.setProperty('display', 'flex', 'important');
        }
      }
    }

    function saveSession(uid) {
      const prev = readJson(SESSION_KEY, null);
      const data = {
        userId: uid,
        loginAt: (prev && prev.userId === uid && prev.loginAt) || Date.now(),
        lastSeen: Date.now()
      };
      writeJson(SESSION_KEY, data);
      store.set(LAST_LOGIN_KEY, uid);
    }
    function clearSession() {
      removeKey(SESSION_KEY);
      cloudSession = null;
    }
    function saveLastChat() {
      if (!currentUserId || !activeChatId) return;
      const map = readJson(LAST_CHAT_KEY, {});
      map[currentUserId] = activeChatId;
      writeJson(LAST_CHAT_KEY, map);
    }
    function getLastChat(uid) {
      const id = readJson(LAST_CHAT_KEY, {})[uid];
      return id && chatsMap[id] ? id : 'global_chat';
    }
    function prefillLastLogin() { /* вход только по QR — подставлять нечего */ }

    async function tryRestoreSession(authoritative = true) {
      if (sessionRestoreDone || currentUserId) return;
      const session = readJson(SESSION_KEY, null) || cloudSession;
      if (!session || !session.userId) {
        if (authoritative) { sessionRestoreDone = true; hideSessionLoader(true); }
        return;
      }
      const sid = normalizeId(session.userId) || session.userId;
      let matchedUser = usersMap[sid] || usersMap[session.userId];
      if (!matchedUser) {
        matchedUser = Object.values(usersMap).find(u =>
          u && (u.id === sid || u.id === session.userId || normalizeId(u.username || '') === sid)
        );
      }
      if (matchedUser) {
        sessionRestoreDone = true;
        loginSuccess(matchedUser.id, true);
        return;
      }

      if (authoritative) {
        if (useCloud) sessionRestoreDone = true;
        hideSessionLoader(true);
      }
    }

    function saveFallback() {
      if (useCloud) return;
      try {
        store.set(FALLBACK_KEY, JSON.stringify({ usersMap, chatsMap, messagesList, postsList }));
      } catch (e) {}
    }

    function loadFallback() {
      try {
        const raw = store.get(FALLBACK_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          usersMap = parsed.usersMap || {};
          chatsMap = parsed.chatsMap || {};
          messagesList = parsed.messagesList || [];
          postsList = parsed.postsList || []; window.__hgPostsRef = postsList;
        }
      } catch (e) {}
    }

    const HG_DB_ENDPOINT_KEY = 'hyperchat_db_endpoint_v1';
    const AUTH_TOKEN_KEY = 'hyperchat_auth_token_v1';
    let hgExternalDb = { url: API_URL };
        localStorage.setItem('hg_ok_api', API_URL);
    let apiPending = 0;

    function getAuthToken() {
      return store.get(AUTH_TOKEN_KEY) || '';
    }

    async function ensureSessionToken(uid) {
      const t = getAuthToken();
      if (!t || !uid) return;
      let r;
      try { r = await apiRequest({ action: 'whoami', token: t }); } catch (e) { return; }
      if (getAuthToken() !== t || currentUserId !== uid || typeof r.me !== 'string') return;
      const m = JSON.parse(localStorage.getItem('hg_tokens') || '{}');
      if (r.me === uid) { m[uid] = t; localStorage.setItem('hg_tokens', JSON.stringify(m)); return; }
      // токен чужого аккаунта: берём сохранённый свой, иначе просим войти заново
      const own = m[uid] && m[uid] !== t ? m[uid] : '';
      if (!own) { delete m[uid]; store.remove(SESSION_KEY); }
      localStorage.setItem('hg_tokens', JSON.stringify(m));
      store.set(AUTH_TOKEN_KEY, own);
      location.reload();
    }

    function hgHttpError(status, text) {
      let msg = '';
      try { msg = JSON.parse(text).error || ''; } catch (e) {}
      return new Error('HTTP ' + status + (msg ? ': ' + msg : ''));
    }

    function hgIsTransient(e) {
      const m = String((e && e.message) || e || '');
      if (/HTTP 4\d\d/.test(m) && !/HTTP 429/.test(m)) return false;
      return /timeout|Failed to fetch|NetworkError|Load failed|network|HTTP 5\d\d|HTTP 429|перегружен|DB connection|offline|abort/i.test(m);
    }
    function hgFriendlyErr(e) {
      const m = String((e && e.message) || e || '');
      if (hgIsTransient(e)) return 'Нет связи с сервером — изменение не сохранено';
      return 'Ошибка: ' + m.replace(/^HTTP \d+:?\s*/, '').slice(0, 120);
    }
    const HG_RETRY_ACTIONS = ['sync', 'set', 'update', 'delete', 'ping'];
    // сессия на сервере умерла: выходим на экран входа, а не висим
    function hgDropDeadSession(e, used) {
      if (!used || used !== getAuthToken() || !/Войдите в аккаунт заново/.test(String(e && e.message))) return;
      try { const m = JSON.parse(localStorage.getItem('hg_tokens') || '{}'); Object.keys(m).forEach(k => { if (m[k] === used) delete m[k]; }); localStorage.setItem('hg_tokens', JSON.stringify(m)); } catch (_) {}
      store.remove(SESSION_KEY); store.remove(AUTH_TOKEN_KEY);
      location.reload();
    }
    async function apiRequest(payload) {
      const safe = !payload || !payload.action || HG_RETRY_ACTIONS.includes(payload.action);
      const tries = (safe && !(payload && payload.wait > 0)) ? 3 : 1;
      let lastErr;
      const used = getAuthToken();
      for (let i = 0; i < tries; i++) {
        try { return await apiRequestOnce(payload); }
        catch (e) {
          lastErr = e;
          if (i === tries - 1 || !hgIsTransient(e)) break;
          await new Promise(r => setTimeout(r, 700 * (i + 1)));
        }
      }
      hgDropDeadSession(lastErr, used);
      throw lastErr;
    }
    async function apiRequestOnce(payload) {
      const bodyObj = {
        ...payload,
        uid: payload.uid || currentUserId || '',
        token: payload.token || getAuthToken()
      };
      const bodyStr = JSON.stringify(bodyObj);
      const headers = {
        'Content-Type': 'application/json',
        'X-HG-User': bodyObj.uid,
        'X-HG-Token': bodyObj.token
      };
      if (window.hgDesktop && typeof window.hgDesktop.apiRequest === 'function') {
        try {
          const res = await window.hgDesktop.apiRequest({ url: API_URL, method: 'POST', headers, body: bodyStr });
          if (!res || res.status >= 400) throw hgHttpError(res ? res.status : 0, res && res.text);
          let json;
          try { json = JSON.parse(res.text); } catch (e) { throw new Error('api.php вернул не JSON'); }
          if (!json.ok) throw new Error(json.error || 'API error');
          return json;
        } catch (ipcErr) {
          console.warn('hgDesktop.apiRequest fallback to fetch:', ipcErr);
        }
      }
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), payload && payload.wait > 0 ? 35000 : 20000);
      let resp;
      try {
        resp = await fetch(API_URL, { method: 'POST', headers, body: bodyStr, cache: 'no-store', signal: ctl.signal });
      } catch (e) {
        throw new Error(e && e.name === 'AbortError' ? 'timeout: сервер не ответил' : String((e && e.message) || e));
      } finally { clearTimeout(tm); }
      if (!resp.ok) throw hgHttpError(resp.status, await resp.text());
      const json = await resp.json();
      if (!json.ok) throw new Error(json.error || 'API error');
      return json;
    }

    function hgUpsertSorted(list, row, descending = false) {
      if (!row || row.id == null) return;
      const id = String(row.id);
      const oldIndex = list.findIndex(item => String(item.id) === id);
      if (oldIndex >= 0) list.splice(oldIndex, 1);
      const stamp = Number(row.timestamp || 0);
      let low = 0, high = list.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        const other = Number(list[mid]?.timestamp || 0);
        const before = descending ? other > stamp : other < stamp;
        if (before) low = mid + 1; else high = mid;
      }
      list.splice(low, 0, row);
    }

    function hgRemoveById(list, id) {
      const key = String(id);
      const index = list.findIndex(item => String(item.id) === key);
      if (index >= 0) list.splice(index, 1);
    }

    function hgReplaceArray(target, rows) {
      target.length = 0;
      for (const row of rows) target.push(row);
    }

    function applyServerSnapshot(data, isInitial = false, changeSet = null) {
      if (!data) return;
      let storeChangeSet = changeSet;
      if (hgReactiveStore && data.hg_messages) {
        const pendingIds = Object.entries(data.hg_messages)
          .filter(([id, row]) => row?.pending && !hgReactiveStore.has('hg_messages', id))
          .map(([id]) => String(id));
        if (pendingIds.length) {
          storeChangeSet = {
            ...(changeSet || {}),
            collections: Array.from(new Set([...(changeSet?.collections || []), 'hg_messages'])),
            ids: { ...(changeSet?.ids || {}), hg_messages: Array.from(new Set([...(changeSet?.ids?.hg_messages || []), ...pendingIds])) }
          };
        }
      }
      const storeResult = hgReactiveStore
        ? hgReactiveStore.applySnapshot(data, storeChangeSet, isInitial)
        : null;
      const full = !storeResult || storeResult.full;
      const changedIds = storeResult?.changed || {};
      const removedIds = storeResult?.removed || {};

      const nextUsers = storeResult ? usersMap : (data.hg_users || {});
      const userIds = full ? Object.keys(nextUsers) : (changedIds.hg_users || []);
      for (const id of userIds) {
        const row = nextUsers[id];
        if (!row) continue;
        if (!row.premiumStyle && id === currentUserId) {
          try {
            const cachedSt = JSON.parse(localStorage.getItem('hg_prem_style_' + id) || 'null');
            if (cachedSt) row.premiumStyle = cachedSt;
          } catch (e) {}
        }
      }
      usersMap = nextUsers;
      syncPresenceSeen(nextUsers);
      syncTypingSeen(nextUsers);

      const incomingChats = storeResult ? chatsMap : (data.hg_chats || {});
      // Validate only changed chats during delta sync; never scan the full chat map per event.
      const chatIdsToValidate = full ? Object.keys(incomingChats) : (changedIds.hg_chats || []);
      chatIdsToValidate.forEach(cid => {
        const c = incomingChats[cid];
        if (c && (c.isSavedChat || c.privateSaved || String(cid).startsWith('saved_only_')) && !isSavedChatForUser(c, currentUserId)) {
          delete incomingChats[cid];
        }
      });
      chatsMap = incomingChats;
      if (currentUserId) ensureSavedMessagesChat();

      const nextMessages = storeResult ? hgReactiveStore.collection('hg_messages') : (data.hg_messages || {});
      const messageIds = full
        ? Object.keys(nextMessages)
        : Array.from(new Set([...(changedIds.hg_messages || []), ...(removedIds.hg_messages || [])]));
      for (const id of messageIds) {
        const message = nextMessages[id];
        if (message) window.hgCallText(message, currentUserId, settings.blockedUsers);
      }

      const previousCount = lastKnownMsgCount;
      const nextCount = storeResult?.sizes?.hg_messages ?? Object.keys(nextMessages).length;
      const hadMore = !isInitial && nextCount > previousCount;
      const latest = messageIds.map(id => nextMessages[id]).filter(Boolean)
        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)).at(-1) || null;

      const mySavedId = currentUserId ? getSavedChatId(currentUserId) : '';
      const eligibleMessage = m => !!m && !(m.deliverAt && m.deliverAt > Date.now() && m.senderId !== currentUserId)
        && !(String(m.chatId || '').startsWith('saved_only_') && String(m.chatId) !== mySavedId);

      if (full) {
        const allRaw = Object.values(nextMessages);
        allRaw.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        hgReplaceArray(rawMessagesList, allRaw);
        const visible = allRaw.filter(eligibleMessage);
        hgReplaceArray(messagesList, visible);
      } else {
        for (const id of messageIds) {
          hgRemoveById(rawMessagesList, id);
          hgRemoveById(messagesList, id);
          const row = nextMessages[id];
          if (row) hgUpsertSorted(rawMessagesList, row, false);
          if (eligibleMessage(row)) hgUpsertSorted(messagesList, row, false);
        }
      }
      lastKnownMsgCount = nextCount;
      if (full || messageIds.length) window.__rawMsgs = rawMessagesList;

      if (hadMore && latest && latest.chatId && (settings.hiddenChats || []).includes(latest.chatId)) {
        persistHiddenChats((settings.hiddenChats || []).filter(id => id !== latest.chatId));
      }
      if (hadMore && latest && !latest.quiet && !(latest.deliverAt && latest.deliverAt > Date.now()) && latest.senderId !== currentUserId && !settings.blockedUsers.includes(latest.senderId) && !isChatMutedByUser(latest.chatId)) {
        playSound('receive');
        if ((latest.chatId !== activeChatId || document.hidden) && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) {
          const sName = usersMap[latest.senderId]?.displayName || latest.senderId;
          showToast(`${sName}: ${getMessagePreviewText(latest) || 'Новое сообщение'}`, 'info');
        }
      }

      const nextPosts = storeResult ? hgReactiveStore.collection('hg_posts') : (data.hg_posts || {});
      const postIds = full
        ? Object.keys(nextPosts)
        : Array.from(new Set([...(changedIds.hg_posts || []), ...(removedIds.hg_posts || [])]));
      if (full) {
        const allPosts = Object.values(nextPosts);
        allPosts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        hgReplaceArray(postsList, allPosts);
      } else {
        for (const id of postIds) {
          hgRemoveById(postsList, id);
          const row = nextPosts[id];
          if (row) hgUpsertSorted(postsList, row, true);
        }
      }
    }

    var hgOutbox, hgSync;
    function hgCore() {
      if (hgSync) return;
      hgOutbox = HG.createOutbox({ request: apiRequest, uid: () => currentUserId,
        onReject: e => console.warn('Outbox:', e) });
      hgSync = HG.createSync({ request: apiRequest, token: getAuthToken, apply: applyServerSnapshot,
        render: () => renderIfLoggedIn(), writing: () => apiPending > 0, ready: () => useCloud, outbox: hgOutbox });
    }
    function syncFromApi(isInitial = false) { hgCore(); return hgSync(isInitial); }

    window.setHypergramDatabase = function(url) {
      if (url) {
        hgExternalDb = { url: String(url).trim() };
        showToast('База данных Hypermes (MySQL) подключена', 'success');
      }
    };

    window.hgDb = {
      set: dbSet,
      update: dbUpdate,
      delete: dbDelete,
      exists: docExists,
      getStatus: () => ({
        mode: useCloud ? 'mysql-api' : 'local',
        endpoint: API_URL,
        counts: {
          users: Object.keys(usersMap).length,
          chats: Object.keys(chatsMap).length,
          messages: messagesList.length,
          posts: postsList.length
        }
      })
    };

    function applyLocalMutation(op, colName, docId, payload) {
      if (op === 'set') {
        if (colName === 'hg_users') usersMap[docId] = payload;
        if (colName === 'hg_chats') chatsMap[docId] = payload;
        if (colName === 'hg_messages') {
          const idx = messagesList.findIndex(m => m.id === docId);
          if (idx > -1) messagesList[idx] = payload;
          else messagesList.push(payload);
        }
        if (colName === 'hg_posts') {
          const idx = postsList.findIndex(p => p.id === docId);
          if (idx > -1) postsList[idx] = payload;
          else postsList.unshift(payload);
          window.__hgPostsRef = postsList;
        }
      } else if (op === 'update') {
        if (colName === 'hg_users' && usersMap[docId]) Object.assign(usersMap[docId], payload);
        if (colName === 'hg_chats' && chatsMap[docId]) Object.assign(chatsMap[docId], payload);
        if (colName === 'hg_messages') {
          const m = messagesList.find(x => x.id === docId);
          if (m) Object.assign(m, payload);
        }
        if (colName === 'hg_posts') {
          const p = postsList.find(x => x.id === docId);
          if (p) Object.assign(p, payload);
        }
      } else if (op === 'delete') {
        if (colName === 'hg_messages') messagesList = messagesList.filter(m => m.id !== docId);
        if (colName === 'hg_chats') delete chatsMap[docId];
        if (colName === 'hg_posts') {
          postsList = postsList.filter(p => p.id !== docId);
          window.__hgPostsRef = postsList;
        }
      }
    }

    window.__hgPendingMsgs = window.__hgPendingMsgs || new Map();

    async function dbSet(colName, docId, data) {
      const isMsg = colName === 'hg_messages';
      const localCopy = isMsg ? { ...data, pending: true } : data;
      if (isMsg) {
        window.__hgPendingMsgs.set(docId, { data: { ...data }, ts: Date.now() });
      }
      applyLocalMutation('set', colName, docId, localCopy);
      renderIfLoggedIn();
      if (useCloud) {
        const payload = { action: 'set', collection: colName, id: docId, data };
        try {
          if (isMsg) { hgCore(); await hgOutbox.send(payload); } // очередь: без сети сообщение не теряется
            else await apiRequest(payload);
          if (isMsg) {
            const existing = messagesList.find(m => m.id === docId);
            if (existing) delete existing.pending;
            setTimeout(() => { window.__hgPendingMsgs.delete(docId); }, 6000);
          }
        } catch (err) {
          if (isMsg) window.__hgPendingMsgs.delete(docId);
          throw err;
        }
      } else {
        if (isMsg) {
          const existing = messagesList.find(m => m.id === docId);
          if (existing) delete existing.pending;
          window.__hgPendingMsgs.delete(docId);
        }
        saveFallback();
      }
      renderIfLoggedIn();
    }

    let __hgProfileRefreshRaf = null;
    function refreshOpenProfileSettings() {
      const modal = document.getElementById('settingsModal');
      if (settingsTab !== 'profile' || !modal || modal.classList.contains('hidden') || __hgProfileRefreshRaf) return;
      __hgProfileRefreshRaf = requestAnimationFrame(() => {
        __hgProfileRefreshRaf = null;
        const current = document.getElementById('settingsModal');
        if (settingsTab === 'profile' && current && !current.classList.contains('hidden')) renderSettingsModal();
      });
    }

    window.dbUpdate = dbUpdate;
    async function dbUpdate(colName, docId, patch) {
      applyLocalMutation('update', colName, docId, patch);
      const profileUiFields = ['displayName', 'initials', 'bio', 'customStatusText', 'status', 'avatarColor', 'avatarUrl', 'bannerUrl', 'bannerColor', 'premiumStyle', 'badges'];
      const refreshProfileTab = colName === 'hg_users' && String(docId) === String(currentUserId) && Object.keys(patch || {}).some(key => profileUiFields.includes(key));
      if (refreshProfileTab) refreshOpenProfileSettings();
      if (useCloud) {
        renderIfLoggedIn();
        try { await apiRequest({ action: 'update', collection: colName, id: docId, patch }); }
        catch (e) { syncFromApi(true).then(renderIfLoggedIn).catch(() => {}); throw e; } // откат к данным сервера
      } else {
        saveFallback();
      }
      renderIfLoggedIn();
    }

    async function dbDelete(colName, docId) {
      applyLocalMutation('delete', colName, docId, null);
      if (useCloud) {
        renderIfLoggedIn();
        try { await apiRequest({ action: 'delete', collection: colName, id: docId }); }
        catch (e) { syncFromApi(true).then(renderIfLoggedIn).catch(() => {}); throw e; } // откат к данным сервера
      } else {
        saveFallback();
      }
      renderIfLoggedIn();
    }

    async function docExists(col, id) {
      if (col === 'hg_users') return !!usersMap[id];
      if (col === 'hg_chats') return !!chatsMap[id];
      if (col === 'hg_posts') return postsList.some(p => p.id === id);
      return messagesList.some(m => m.id === id);
    }

    async function createIfMissing(col, id, data) {
      if (await docExists(col, id)) return false;
      await dbSet(col, id, data);
      return true;
    }

    let seedPromise = null;
    function ensureSeedData() {
      if (useCloud && !getAuthToken()) return Promise.resolve();
      if (!seedPromise) seedPromise = runSeed().catch(e => { console.warn('Seed error:', e); seedPromise = null; });
      return seedPromise;
    }

    async function runSeed() {
      await createIfMissing('hg_chats', 'global_chat', {
        id: 'global_chat',
        type: 'group',
        title: 'HYPERMES Общий чат',
        description: 'Главный глобальный чат всех пользователей HYPERMES',
        avatarColor: 'bg-indigo-500',
        initials: '🌐',
        badges: { verified: true, premium: false, staff: false, scam: false },
        createdAt: Date.now()
      });

      const newsCreated = await createIfMissing('hg_chats', 'news_channel', {
        id: 'news_channel',
        type: 'channel',
        title: 'Новости HYPERMES',
        description: 'Официальный канал обновлений. Писать может только @Hypermes.',
        avatarColor: 'bg-sky-500',
        initials: '📢',
        badges: { verified: true, scam: false },
        createdAt: Date.now()
      });

      if (newsCreated) {
        await createIfMissing('hg_messages', 'welcome_news_1', {
          id: 'welcome_news_1',
          chatId: 'news_channel',
          senderId: 'hypermes',
          text: 'Добро пожаловать в HYPERMES! Общайтесь в реальном времени, находите друзей по @username и настраивайте мессенджер под себя.',
          replyToId: null,
          reactions: { '🔥': ['hypermes'] },
          timestamp: Date.now(),
          readBy: ['hypermes']
        });
      }

      await createIfMissing('hg_posts', 'welcome_post_1', {
        id: 'welcome_post_1',
        authorId: 'hypermes',
        text: 'Добро пожаловать в обновлённую ленту HYPERMES! Публикуйте посты, прикрепляйте фото, ставьте лайки и общайтесь в комментариях.',
        imageUrl: '',
        likes: ['hypermes'],
        comments: [],
        timestamp: Date.now()
      });
    }

    async function initBackend() {
      const statusEl = document.getElementById('syncStatusBadge');
      try {
        const lastOk = localStorage.getItem('hg_ok_api');
        const tryList = [...new Set([lastOk, API_URL, ...API_CANDIDATES].filter(Boolean))];
        let lastErr = null, okUrl = null;
        for (let pass = 0; pass < 3 && !okUrl; pass++) {
          for (const candidate of tryList) {
            API_URL = candidate;
            try { await syncFromApi(true); okUrl = candidate; break; } catch (e) { lastErr = e; console.warn('API недоступен по', candidate, e); }
          }
          if (!okUrl && pass < 2) await new Promise(r => setTimeout(r, 1500 * (pass + 1)));
        }
        if (!okUrl) throw lastErr || new Error('API недоступен');
        hgExternalDb = { url: API_URL };
        useCloud = true;
        if (statusEl) statusEl.textContent = ' Подключено к MySQL базе HYPERMES (Джино)';
        await ensureSeedData();
        tryRestoreSession(true);

        if (apiPollTimer) clearInterval(apiPollTimer);
        /* опрос заменён на hgLive */
        return;
      } catch (err) {
        console.warn('api.php недоступен, включен локальный режим:', err);
      }

      useCloud = false;
      loadFallback();
      await ensureSeedData();
      lastKnownMsgCount = messagesList.length;
      if (statusEl) statusEl.textContent = ' Нет связи с сервером — локальный режим, переподключаемся…';
      tryRestoreSession(true);
      hgStartReconnect(statusEl);
    }

    function hgStartReconnect(statusEl, onUp) {
      if (window.__hgReconnectNow) return;
      let delay = 4000, busy = false, timer = null;
      const attempt = async () => {
        if (useCloud || busy) return;
        busy = true; clearTimeout(timer);
        try {
          await Promise.race([
            syncFromApi(true),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 25000))
          ]);
          useCloud = true;
          tryRestoreSession(true);
          window.__hgReconnectNow = null;
          if (statusEl) statusEl.textContent = ' Подключено к базе HYPERMES (MySQL)';
          try { onUp && onUp(); } catch (_) {}
          try { renderIfLoggedIn(); } catch (_) {}
          try { showToast('Связь с сервером восстановлена', 'info'); } catch (_) {}
        } catch (e) {
          delay = Math.min(Math.round(delay * 1.6), 30000);
          timer = setTimeout(attempt, delay);
        } finally { busy = false; }
      };
      window.__hgReconnectNow = () => { delay = 4000; attempt(); };
      window.addEventListener('online', () => { if (window.__hgReconnectNow) window.__hgReconnectNow(); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && window.__hgReconnectNow) window.__hgReconnectNow(); });
      timer = setTimeout(attempt, delay);
    }

    function escapeHtml(str) {
      return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    function avatarContent(avatarUrl, initials) {
      if (avatarUrl && /^(data:image\/|https?:\/\/)/i.test(avatarUrl)) {
        return `<img src="${escapeHtml(avatarUrl)}" alt="" class="w-full h-full object-cover" />`;
      }
      const t = String(initials || '').trim();
      if (!t || !/[\p{L}\p{N}\p{S}\p{Extended_Pictographic}]/u.test(t)) return '<svg viewBox="0 0 24 24" width="55%" height="55%" fill="currentColor" aria-hidden="true"><path d="M12 12.2a4.2 4.2 0 100-8.4 4.2 4.2 0 000 8.4zM4 20.2c0-3.6 3.6-5.7 8-5.7s8 2.1 8 5.7v.3H4z"/></svg>';
      return escapeHtml(t);
    }


    const __domHtmlCache = new WeakMap();
    function setHtmlIfChanged(el, nextHtml) {
      if (!el) return false;
      if (__domHtmlCache.get(el) === nextHtml) return false;
      __domHtmlCache.set(el, nextHtml);
      HG.morph(el, nextHtml);
      return true;
    }

    // Keyed child reconciliation: keep message DOM nodes mounted across theme,
    // receipt and call-state updates. Only changed message rows are morphed.
    function hgParseSingleElement(rawHtml) {
      const tpl = document.createElement('template');
      tpl.innerHTML = String(rawHtml || '').trim();
      return tpl.content.firstElementChild;
    }
    function hgReconcileKeyedList(container, entries, opts = {}) {
      if (!container) return false;
      const unique = new Map();
      for (const entry of (entries || [])) {
        const key = String(entry?.key ?? '');
        if (key) unique.set(key, entry);
      }
      entries = Array.from(unique.values());
      if (!entries.length) {
        const emptyHtml = opts.emptyHtml || '';
        if (container.__hgEmptyStateHtml === emptyHtml && container.children.length === (emptyHtml ? 1 : 0)) return false;
        container.__hgEmptyStateHtml = emptyHtml;
        container.innerHTML = emptyHtml;
        return true;
      }
      if (container.__hgEmptyStateHtml !== undefined) {
        container.__hgEmptyStateHtml = undefined;
        container.innerHTML = '';
      }
      const existing = new Map();
      Array.from(container.children).forEach(node => {
        const key = node.getAttribute('data-hg-key');
        if (key) existing.set(key, node); else node.remove();
      });
      const nextKeys = new Set(entries.map(entry => entry.key));
      let changed = false;
      for (const [key, node] of existing) if (!nextKeys.has(key)) { node.remove(); existing.delete(key); changed = true; }
      let cursor = container.firstElementChild;
      for (const entry of entries) {
        let node = existing.get(entry.key);
        if (node) {
          if (node.__hgItemHtml !== entry.html) {
            const parsed = hgParseSingleElement(entry.html);
            if (parsed) {
              Array.from(parsed.attributes).forEach(attr => { if (node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value); });
              Array.from(node.attributes).forEach(attr => { if (attr.name !== 'data-hg-key' && !parsed.hasAttribute(attr.name)) node.removeAttribute(attr.name); });
              if (window.HG?.morph) window.HG.morph(node, parsed.innerHTML);
              else if (window.HGDom?.morph) window.HGDom.morph(node, parsed.innerHTML);
              else node.innerHTML = parsed.innerHTML;
              node.__hgItemHtml = entry.html;
              changed = true;
            }
          }
          if (node !== cursor) { container.insertBefore(node, cursor); changed = true; }
          else cursor = cursor ? cursor.nextElementSibling : null;
        } else {
          node = hgParseSingleElement(entry.html);
          if (!node) continue;
          node.setAttribute('data-hg-key', entry.key);
          node.__hgItemHtml = entry.html;
          if (entry.isNew && !document.body.classList.contains('hg-no-anim')) node.classList.add('msg-animate');
          container.insertBefore(node, cursor);
          changed = true;
        }
      }
      return changed;
    }
    const __domAttrCache = new WeakMap();
    function applyAvatarElStable(el, entity, baseClasses) {
      if (!el) return;
      const hasImg = !!(entity?.avatarUrl && /^(data:image\/|https?:\/\/)/i.test(entity.avatarUrl));
      const bg = hasImg ? 'bg-slate-800' : pickSolidAvatarBg(entity);
      const cls = `${baseClasses} overflow-hidden ${bg}`;
      const inner = avatarContent(entity?.avatarUrl, entity?.initials);
      const prem = hgIsPremium(entity?.badges) ? '1' : '';
      const hex = hasImg ? '' : pickSolidAvatarHex(entity);
      const fg = hasImg ? '' : pickAvatarFg(entity);
      const sig = cls + '||' + inner + '||' + prem + '||' + hex + '||' + fg;
      if (__domAttrCache.get(el) === sig) return;
      __domAttrCache.set(el, sig);
      el.className = cls;
      el.dataset.prem = prem;
      if (hex) { el.style.backgroundColor = hex; el.style.color = fg; }
      else { el.style.removeProperty('background-color'); el.style.removeProperty('color'); }
      const ringKey = hgIsPremium(entity?.badges) ? (entity?.premiumStyle?.avatarRing || 'none') : 'none';
      const ringCss = (PREMIUM_AVATAR_RINGS[ringKey] || PREMIUM_AVATAR_RINGS.none).css;
      if (ringCss) el.style.boxShadow = ringCss.replace('box-shadow:', '').replace(';', '').trim();
      else el.style.removeProperty('box-shadow');
      el.innerHTML = inner;
    }

    function applyAvatarEl(el, entity, baseClasses) {
      return applyAvatarElStable(el, entity, baseClasses);
    }
    function _origApplyAvatarEl(el, entity, baseClasses) {
      if (!el) return;
      const hasImg = !!(entity?.avatarUrl && /^(data:image\/|https?:\/\/)/i.test(entity.avatarUrl));
      const bg = hasImg ? 'bg-slate-800' : `${entity?.avatarColor || 'bg-slate-600'}`;
      el.className = `${baseClasses} overflow-hidden ${bg}`;
      el.innerHTML = avatarContent(entity?.avatarUrl, entity?.initials);
    }

    function avatarBoxHtml(entity, sizeClasses, extraAttrs = '') {
      const hasImg = !!(entity?.avatarUrl && /^(data:image\/|https?:\/\/)/i.test(entity.avatarUrl));
      const bg = hasImg ? 'bg-slate-800' : pickSolidAvatarBg(entity);
      const ringKey = hgIsPremium(entity?.badges) ? (entity?.premiumStyle?.avatarRing || 'none') : 'none';
      const ringCss = (PREMIUM_AVATAR_RINGS[ringKey] || PREMIUM_AVATAR_RINGS.none).css;
      const baseCol = hasImg ? '' : `background-color:${pickSolidAvatarHex(entity)};color:${pickAvatarFg(entity)};`;
      const styleAttr = (baseCol || ringCss) ? `style="${baseCol}${ringCss}"` : '';
      return `<div ${extraAttrs} ${styleAttr} data-prem="${hgIsPremium(entity?.badges) ? 1 : ''}" class="${sizeClasses} overflow-hidden ${bg} flex items-center justify-center font-bold text-white flex-shrink-0">${avatarContent(entity?.avatarUrl, entity?.initials)}</div>`;
    }

    function formatTime(ts) {
      if (!ts) return '';
      return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }

    function normalizeId(username) {
      return username.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_а-яё]/gi, '');
    }

    window.showToast = showToast;
    window.hgApi = {
      request: apiRequest,
      premiumInfo: () => apiRequest({ action: 'premium_info' }),
      premiumRequest: (plan, note) => apiRequest({ action: 'premium_request', plan, note }),
      premiumCancel: () => apiRequest({ action: 'premium_cancel' })
    };
    window.hgx = { messages: () => messagesList, chats: () => Object.values(chatsMap).filter(c => isChatMember(c)).map(c => ({ id: c.id, title: getChatMeta(c).title })), settings: () => settings, users: () => usersMap, filter: () => chatFilter, setFilter: f => window.setChatFilter(f), save: () => { saveSettings(); renderChatList(); } };
    window.__hg = {
      user: () => usersMap[currentUserId] || null,
      peer: () => { const c = chatsMap[activeChatId]; if (!c || c.type !== 'dm') return null; const id = (c.participants || []).find(i => i !== currentUserId); return id ? (usersMap[id] || null) : null; },
      setMood: m => dbUpdate('hg_users', currentUserId, { mood: m }),
      setTz: tz => dbUpdate('hg_users', currentUserId, { tz }),
      isPremium: () => hgIsPremium((usersMap[currentUserId] || {}).badges),
      saveStyle: async st => {
        if (!currentUserId || !usersMap[currentUserId]) return false;
        const uObj = usersMap[currentUserId];
        if (!hgIsPremium(uObj.badges) && !isAdmin()) return false;
        const prev = uObj.premiumStyle || {};
        const next = {
          grad: st.grad !== undefined ? String(st.grad || '').slice(0, 12) : (prev.grad || ''),
          nameColor: st.nameColor !== undefined ? String(st.nameColor || '').slice(0, 16) : (prev.nameColor || ''),
          emoji: st.emoji !== undefined ? String(st.emoji || '').slice(0, 4) : (prev.emoji || ''),
          cardTheme: st.cardTheme !== undefined ? String(st.cardTheme || '').slice(0, 16) : (prev.cardTheme || 'default'),
          avatarRing: st.avatarRing !== undefined ? String(st.avatarRing || '').slice(0, 16) : (prev.avatarRing || 'none'),
          profileBadgeText: st.profileBadgeText !== undefined ? String(st.profileBadgeText || '').trim().slice(0, 24) : (prev.profileBadgeText || ''),
          bannerPreset: st.bannerPreset !== undefined ? String(st.bannerPreset || '').slice(0, 16) : (prev.bannerPreset || 'none')
        };
        uObj.premiumStyle = next;
        try { localStorage.setItem('hg_prem_style_' + currentUserId, JSON.stringify(next)); } catch (e) {}
        renderIfLoggedIn();
        try {
          await dbUpdate('hg_users', currentUserId, { premiumStyle: next });
        } catch (err) {
          console.warn('Premium style cloud sync error:', err);
        }
        return true;
      }
    };
    window.__sendMode = null;
    window.__takeSendMode = () => { const m = window.__sendMode; window.__sendMode = null; return m || {}; };
    const __isPending = m => !!(m.deliverAt && m.deliverAt > Date.now() && m.senderId !== currentUserId);
    window.__flushDeferred = () => {
      const vis = (window.__rawMsgs || []).filter(m => !__isPending(m));
      if (vis.length !== messagesList.length) { messagesList = vis; renderChatList(); renderActiveChat(); }
    };
    setInterval(() => window.__flushDeferred && window.__flushDeferred(), 15000);

    function getCurrentUser() {
      return usersMap[currentUserId] || null;
    }

    function isAdmin() {
      return getCurrentUser()?.role === 'admin' || ADMIN_IDS.includes(currentUserId);
    }

    function applyEmoticons(text) {
      if (!settings.autoEmoticons) return text;
      return text
        .replace(/(^|\s):-\)/g, '$1😊')
        .replace(/(^|\s):\)/g, '$1😊')
        .replace(/(^|\s):-\(/g, '$1😢')
        .replace(/(^|\s):\(/g, '$1😢')
        .replace(/(^|\s):D\b/g, '$1😀')
        .replace(/(^|\s);\)/g, '$1😉')
        .replace(/(^|\s)<3(\s|$)/g, '$1❤️$2')
        .replace(/:fire:/g, '🔥')
        .replace(/:ok:/g, '👍');
    }

    function hgIsPremium(b) { return !!(b && b.premium && (!b.premiumUntil || b.premiumUntil > Date.now())); }
    window.hgIsPremium = hgIsPremium;
    const PREMIUM_CARD_THEMES = {
      default:  { label: 'Стандарт',    cardBg: '#141318', border: '#211f26', bannerBg: '#4f46e5', accent: '#818cf8', badgeBg: 'rgba(99,102,241,0.2)', badgeText: '#a5b4fc' },
      obsidian: { label: 'Обсидиан',    cardBg: '#0c0d10', border: '#27272a', bannerBg: '#18181b', accent: '#f59e0b', badgeBg: 'rgba(245,158,11,0.18)', badgeText: '#fbbf24' },
      royal:    { label: 'Индиго VIP',  cardBg: '#15172b', border: '#312e81', bannerBg: '#3730a3', accent: '#818cf8', badgeBg: 'rgba(129,140,248,0.22)', badgeText: '#c7d2fe' },
      emerald:  { label: 'Изумруд',     cardBg: '#0e1f19', border: '#065f46', bannerBg: '#047857', accent: '#34d399', badgeBg: 'rgba(16,185,129,0.2)', badgeText: '#6ee7b7' },
      crimson:  { label: 'Рубин',       cardBg: '#221116', border: '#881337', bannerBg: '#be123c', accent: '#fb7185', badgeBg: 'rgba(244,63,94,0.2)', badgeText: '#fda4af' },
      amber:    { label: 'Золото',      cardBg: '#1d170e', border: '#92400e', bannerBg: '#b45309', accent: '#fbbf24', badgeBg: 'rgba(245,158,11,0.22)', badgeText: '#fde68a' }
    };
    const PREMIUM_AVATAR_RINGS = {
      none:    { label: 'Без рамки', css: '' },
      accent:  { label: 'Акцент',    css: 'box-shadow: 0 0 0 2.5px var(--hg-accent);' },
      gold:    { label: 'Золото',    css: 'box-shadow: 0 0 0 2.5px #f59e0b;' },
      emerald: { label: 'Изумруд',   css: 'box-shadow: 0 0 0 2.5px #10b981;' },
      sky:     { label: 'Небесный',  css: 'box-shadow: 0 0 0 2.5px #38bdf8;' },
      rose:    { label: 'Рубин',     css: 'box-shadow: 0 0 0 2.5px #f43f5e;' }
    };
    const PREMIUM_BANNER_PRESETS = {
      none:     { label: 'Сплошной' },
      topo:     { label: 'Линии' },
      grid:     { label: 'Сетка' },
      waves:    { label: 'Волны' },
      diamonds: { label: 'Ромбы' },
      stripes:  { label: 'Полосы' }
    };
    function getPremiumBannerSvg(preset, strokeColor = 'rgba(255,255,255,0.16)') {
      if (!preset || preset === 'none') return '';
      const patterns = {
        grid: `<pattern id="hgBpGrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="${strokeColor}" stroke-width="1"/></pattern><rect width="100%" height="100%" fill="url(#hgBpGrid)"/>`,
        stripes: `<pattern id="hgBpStr" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="16" stroke="${strokeColor}" stroke-width="3"/></pattern><rect width="100%" height="100%" fill="url(#hgBpStr)"/>`,
        diamonds: `<pattern id="hgBpDia" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M14 2 L26 14 L14 26 L2 14 Z" fill="none" stroke="${strokeColor}" stroke-width="1.2"/></pattern><rect width="100%" height="100%" fill="url(#hgBpDia)"/>`,
        waves: `<pattern id="hgBpWav" width="48" height="16" patternUnits="userSpaceOnUse"><path d="M0 8 Q12 0 24 8 T48 8" fill="none" stroke="${strokeColor}" stroke-width="1.5"/></pattern><rect width="100%" height="100%" fill="url(#hgBpWav)"/>`,
        topo: `<pattern id="hgBpTop" width="60" height="40" patternUnits="userSpaceOnUse"><ellipse cx="30" cy="20" rx="24" ry="13" fill="none" stroke="${strokeColor}" stroke-width="1.2"/><ellipse cx="30" cy="20" rx="13" ry="6" fill="none" stroke="${strokeColor}" stroke-width="1.2"/></pattern><rect width="100%" height="100%" fill="url(#hgBpTop)"/>`
      };
      const inner = patterns[preset] || '';
      return inner ? `<svg class="absolute inset-0 w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">${inner}</svg>` : '';
    }
    window.PREMIUM_CARD_THEMES = PREMIUM_CARD_THEMES;
    window.PREMIUM_AVATAR_RINGS = PREMIUM_AVATAR_RINGS;
    window.PREMIUM_BANNER_PRESETS = PREMIUM_BANNER_PRESETS;
    window.getPremiumBannerSvg = getPremiumBannerSvg;

    function hgNameHtml(u) {
      const n = escapeHtml(u.displayName || '');
      if (!hgIsPremium(u.badges)) return n;
      const st = u.premiumStyle || {};
      const g = /^[a-z]{1,12}$/.test(st.grad || '') ? st.grad : '';
      const nc = /^#[0-9a-fA-F]{6}$/.test(st.nameColor || '') ? st.nameColor : '';
      const em = String(st.emoji || '').slice(0, 4);
      let nameSpan = n;
      if (nc) nameSpan = `<span class="hg-pn" style="color:${nc} !important">${n}</span>`;
      else if (g) nameSpan = `<span class="hg-pn hg-pn-${g}">${n}</span>`;
      return nameSpan;
    }

    function renderBadges(badges = {}, compact = false) {
      let html = '';
      const sz = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';
      if (badges.verified) {
        html += `<span title="Верифицирован" class="inline-flex items-center flex-shrink-0"><svg class="${sz} text-sky-400" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.4 1.7 2.9-.2 1.2 2.7 2.6 1.4-.4 2.9 1.2 2.7-2 2.2-.3 2.9-2.8.8L12 21.5l-2.4-1.7-2.9.2-1.2-2.7L3 15.9l.4-2.9-1.2-2.7 2-2.2.3-2.9 2.8-.8z"/><path d="M8.6 12.2l2.5 2.5 4.4-4.7" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
      }
      if (hgIsPremium(badges)) {
        html += `<span title="Premium" class="hg-prem-badge"><svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.5L9.75 6.25L14.5 8L9.75 9.75L8 14.5L6.25 9.75L1.5 8L6.25 6.25L8 1.5Z"/></svg></span>`;
      }
      if (badges.scam) {
        html += `<span title="SCAM / Мошенник" class="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-red-500/20 text-red-500 border border-red-500/40 uppercase flex-shrink-0">SCAM</span>`;
      }
      return html;
    }

    function showToast(text, type = 'info') {
      if (!settings.toastEnabled && type !== 'error') return;
      if (settings.dndMode && type === 'info') return;
      const c = document.getElementById('toastContainer');
      const el = document.createElement('div');
      const styles = {
        info: 'bg-slate-900/95 border-slate-700 text-white',
        success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100',
        error: 'bg-red-950/95 border-red-500/50 text-red-100'
      };
      el.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-2xl text-xs font-medium msg-animate ${styles[type] || styles.info}`;
      el.textContent = text;
      c.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 250); }, 3000);
    }

    const PIN_TIMEOUT_OPTIONS = [
      { sec: 0,     label: 'Каждый раз' },
      { sec: 60,    label: '1 минута' },
      { sec: 300,   label: '5 минут' },
      { sec: 900,   label: '15 минут' },
      { sec: 3600,  label: '1 час' },
      { sec: 14400, label: '4 часа' },
      { sec: 86400, label: '24 часа' }
    ];

    let lastUserActivityAt = Date.now();

    function markPinUnlockedNow() {
      const now = Date.now();
      lastUserActivityAt = now;
      if (currentUserId) {
        const map = readJson(PIN_UNLOCKED_KEY, {});
        map[currentUserId] = now;
        writeJson(PIN_UNLOCKED_KEY, map);
      }
    }

    function clearPinUnlockState(uid = currentUserId) {
      if (!uid) return;
      const map = readJson(PIN_UNLOCKED_KEY, {});
      delete map[uid];
      writeJson(PIN_UNLOCKED_KEY, map);
    }

    function isPinRequiredNow(uid = currentUserId) {
      if (!settings.pinCode) return false;
      const timeoutSec = Number(settings.pinTimeoutSec) || 0;
      if (timeoutSec <= 0) return true;
      const map = readJson(PIN_UNLOCKED_KEY, {});
      const lastUnlocked = Number(map[uid] || 0);
      if (!lastUnlocked) return true;
      return (Date.now() - lastUnlocked) >= (timeoutSec * 1000);
    }

    function touchPinActivity() {
      lastUserActivityAt = Date.now();
      const timeoutSec = Number(settings.pinTimeoutSec) || 0;
      if (!currentUserId || !settings.pinCode || timeoutSec <= 0) return;
      const pinScreen = document.getElementById('pinLockScreen');
      if (pinScreen && !pinScreen.classList.contains('hidden')) return;
      const map = readJson(PIN_UNLOCKED_KEY, {});
      if (map[currentUserId]) {
        map[currentUserId] = lastUserActivityAt;
        writeJson(PIN_UNLOCKED_KEY, map);
      }
    }

    window.lockScreenNow = function(clearGrace = true) {
      if (!settings.pinCode) return;
      if (clearGrace) clearPinUnlockState();
      pinBuffer = '';
      updatePinDots();
      document.getElementById('pinError').classList.add('hidden');
      document.getElementById('pinLockScreen').classList.remove('hidden');
    };

    function updatePinDots() {
      const dots = document.querySelectorAll('#pinDots span');
      dots.forEach((d, idx) => {
        if (idx < pinBuffer.length) {
          d.style.backgroundColor = 'var(--hg-accent)';
          d.style.borderColor = 'var(--hg-accent)';
        } else {
          d.style.backgroundColor = 'transparent';
          d.style.borderColor = '';
        }
      });
    }

    window.pinPress = function(digit) {
      if (pinBuffer.length >= 4) return;
      pinBuffer += digit;
      document.getElementById('pinError').classList.add('hidden');
      updatePinDots();
      if (pinBuffer.length === 4) {
        if (pinBuffer === settings.pinCode) {
          document.getElementById('pinLockScreen').classList.add('hidden');
          pinBuffer = '';
          updatePinDots();
          markPinUnlockedNow();
          markActiveChatAsRead();
        } else {
          document.getElementById('pinError').classList.remove('hidden');
          setTimeout(() => { pinBuffer = ''; updatePinDots(); }, 350);
        }
      }
    };

    window.pinBackspace = function() {
      pinBuffer = pinBuffer.slice(0, -1);
      updatePinDots();
    };

    window.pinClear = function() {
      pinBuffer = '';
      document.getElementById('pinError').classList.add('hidden');
      updatePinDots();
    };

    window.unlockByLogout = function() {
      document.getElementById('pinLockScreen').classList.add('hidden');
      pinBuffer = '';
      logout();
    };

    // ===================== ВХОД ПО QR-КОДУ (подтверждение с Android) =====================
    // Компьютер просит у сервера одноразовую QR-сессию (qr_create), показывает QR с её id и опрашивает
    // сервер (qr_poll). Телефон сканирует код (qr_peek) и подтверждает (qr_approve) — после этого
    // сервер один раз отдаёт компьютеру id аккаунта. Секрет сессии живёт только на компьютере и
    // в QR не попадает. Пароля и регистрации на десктопе больше нет.
    const HG_QR_PREFIX = 'hgqr1:';
    const hgQr = { id: '', secret: '', expiresAt: 0, status: 'idle', active: false, busy: false, finishing: false, seq: 0, pollTimer: null, retryTimer: null };

    function hgQrDeviceLabel() {
      const ua = navigator.userAgent || '';
      const os = /Windows/i.test(ua) ? 'Windows' : (/Mac OS X|Macintosh/i.test(ua) ? 'macOS' : (/Linux|X11/i.test(ua) ? 'Linux' : 'Компьютер'));
      return os + ' · HYPERMES Desktop';
    }
    function hgQrSetStatus(text, tone) {
      const el = document.getElementById('qrStatus');
      if (!el) return;
      el.textContent = text;
      el.style.color = tone === 'ok' ? '#34d399' : (tone === 'err' ? '#f2b8b5' : '');
    }
    function hgQrShowOverlay(text) {
      const ov = document.getElementById('qrOverlay'), tx = document.getElementById('qrOverlayText');
      if (tx) tx.textContent = text || '';
      if (ov) ov.style.display = 'flex';
    }
    function hgQrHideOverlay() {
      const ov = document.getElementById('qrOverlay');
      if (ov) ov.style.display = 'none';
    }
    function hgQrDraw(text) {
      const cv = document.getElementById('qrCanvas');
      if (!cv || typeof qrcode !== 'function') return;
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const n = qr.getModuleCount();
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const size = Math.round(224 * dpr);
      cv.width = size; cv.height = size;
      const ctx = cv.getContext('2d');
      const cell = Math.floor(size / n);
      const off = Math.floor((size - cell * n) / 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000000';
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(off + c * cell, off + r * cell, cell, cell);
        }
      }
    }
    function hgQrSetManualCode(id) {
      const el = document.getElementById('qrManualCode');
      if (el) el.textContent = id ? (id.slice(0, 5) + '-' + id.slice(5)) : '—';
    }

    async function hgQrNew() {
      if (hgQr.busy) return;
      hgQr.busy = true;
      const my = ++hgQr.seq;
      hgQr.id = ''; hgQr.secret = ''; hgQr.status = 'idle';
      clearTimeout(hgQr.retryTimer);
      hgQrHideOverlay();
      hgQrSetStatus('Создаём QR-код…');
      try {
        const r = await apiRequest({ action: 'qr_create', device: hgQrDeviceLabel() });
        if (!hgQr.active || my !== hgQr.seq) return;
        hgQr.id = r.id; hgQr.secret = r.secret;
        hgQr.expiresAt = Date.now() + (Number(r.ttl) || 120) * 1000;
        hgQr.status = 'pending';
        hgQrDraw(HG_QR_PREFIX + r.id);
        hgQrSetManualCode(r.id);
        hgQrSetStatus('Ожидаем сканирование…');
      } catch (e) {
        if (!hgQr.active || my !== hgQr.seq) return;
        hgQrSetManualCode('');
        hgQrShowOverlay('Не удалось получить QR-код: ' + ((e && e.message) || e));
        hgQrSetStatus('Нет связи с сервером — повторяем попытку…', 'err');
        hgQr.retryTimer = setTimeout(() => { if (hgQr.active && !hgQr.id) hgQrNew(); }, 5000);
      } finally {
        hgQr.busy = false;
      }
    }

    async function hgQrPoll() {
      if (!hgQr.active || hgQr.busy || hgQr.finishing || !hgQr.id) return;
      const my = hgQr.seq;
      if (Date.now() > hgQr.expiresAt + 1500) { hgQrNew(); return; } // код устарел — тихо заменяем новым
      try {
        const r = await apiRequest({ action: 'qr_poll', id: hgQr.id, secret: hgQr.secret });
        if (r.token) store.set(AUTH_TOKEN_KEY, r.token);
        if (!hgQr.active || my !== hgQr.seq || hgQr.finishing) return;
        if (r.status === 'pending') return;
        if (r.status === 'scanned') {
          if (hgQr.status !== 'scanned') { hgQr.status = 'scanned'; hgQrSetStatus('Код отсканирован — подтвердите вход на телефоне', 'ok'); }
          return;
        }
        if (r.status === 'approved' && r.userId) {
          hgQr.finishing = true;
          hgQrSetStatus('Подтверждено, входим…', 'ok');
          await hgQrFinish(r.userId);
          return;
        }
        if (r.status === 'rejected') {
          hgQr.id = ''; hgQr.status = 'rejected';
          hgQrShowOverlay('Вход отклонён на телефоне');
          hgQrSetStatus('Вход отклонён', 'err');
          return;
        }
        hgQrNew(); // expired / used / неизвестно
      } catch (e) { /* временный сбой сети — продолжаем опрос */ }
    }

    async function hgQrFinish(userId) {
      try {
        let user = usersMap[userId];
        if (!user) { try { await syncFromApi(true); } catch (e) {} user = usersMap[userId]; }
        if (!user) throw new Error('Аккаунт не найден в базе. Обновите QR-код.');
        const resolvedUid = user.id || userId;
        if ((resolvedUid === 'hypermes' || resolvedUid === 'danya') && user.role !== 'admin') {
          await dbUpdate('hg_users', resolvedUid, {
            role: 'admin',
            badges: { ...(user.badges || {}), verified: true, premium: true, scam: false },
            customTitle: user.customTitle || AUTO_ADMIN_TITLES[resolvedUid] || 'Администратор'
          }).catch(() => {});
        }
        hgQrStop();
        loginSuccess(resolvedUid);
      } catch (e) {
        hgQr.finishing = false; hgQr.id = ''; hgQr.status = 'failed';
        hgQrShowOverlay((e && e.message) || 'Не удалось войти. Обновите QR-код.');
        hgQrSetStatus('Не удалось войти', 'err');
      }
    }

    function hgQrStart() {
      if (hgQr.active) return;
      hgQr.active = true; hgQr.finishing = false;
      hgQrNew();
      clearInterval(hgQr.pollTimer);
      hgQr.pollTimer = setInterval(hgQrPoll, 2000);
    }
    function hgQrStop() {
      hgQr.active = false; hgQr.finishing = false;
      clearInterval(hgQr.pollTimer); hgQr.pollTimer = null;
      clearTimeout(hgQr.retryTimer);
      hgQr.id = ''; hgQr.secret = '';
    }
    window.hgQrRefresh = function() { hgQr.finishing = false; hgQrNew(); };
    window.hgQrCopy = function() {
      const id = hgQr.id;
      if (!id) return;
      const txt = id.slice(0, 5) + '-' + id.slice(5);
      try { navigator.clipboard.writeText(txt).then(() => showToast('Код скопирован', 'success')).catch(() => {}); } catch (e) {}
    };

    // QR запускается, пока виден экран входа и никто не залогинен; останавливается при входе
    function hgQrAuthVisible() {
      const el = document.getElementById('authScreen');
      if (!el || el.classList.contains('hidden')) return false;
      const cs = window.getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    }
    setInterval(() => {
      const shouldRun = !currentUserId && hgQrAuthVisible();
      if (shouldRun && !hgQr.active) hgQrStart();
      else if (!shouldRun && hgQr.active) hgQrStop();
    }, 700);

    const PUSH_WORKER_URL = 'https://hypergram-push.zeqbpes.workers.dev';

    function syncPushPresenceState() {
      window.activeChatId = activeChatId;
      if (!currentUserId || !usersMap[currentUserId]) return;
      const pinLocked = !document.getElementById('pinLockScreen')?.classList.contains('hidden');
      const chatArea = document.getElementById('chatArea');
      const isChatVisible = !!chatArea && window.getComputedStyle(chatArea).display !== 'none';
      const chatVisible = !!activeChatId && !document.hidden && !pinLocked && isChatVisible;
      dbUpdate('hg_users', currentUserId, {
        activePushChatId: chatVisible ? activeChatId : '',
        isAppForeground: !document.hidden && !pinLocked,
        pushUpdatedAt: Date.now()
      }).catch(() => {});
    }

    function triggerPushWorkerForMessage(messageId) {
      if (!messageId || !PUSH_WORKER_URL) return;
      fetch(PUSH_WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId })
      }).catch(e => console.warn('Push worker call failed:', e));
    }

    let pendingPushChatId = null;
    window.saveAndroidFcmToken = async function(token) {
      if (!token) return;
      store.set('hyperchat_fcm_token_v1', token);
      if (!currentUserId || !usersMap[currentUserId]) return;
      const existing = Array.isArray(usersMap[currentUserId].fcmTokens)
        ? usersMap[currentUserId].fcmTokens
        : [];
      const nextTokens = Array.from(new Set([...existing, token]));
      await dbUpdate('hg_users', currentUserId, {
        fcmTokens: nextTokens,
        fcmToken: token,
        pushUpdatedAt: Date.now()
      }).catch(e => console.warn('FCM token save error:', e));
    };

    window.handlePushNotificationOpen = function(data) {
      const chatId = data?.chatId || data?.chat_id || '';
      if (!chatId) return;
      if (!currentUserId || !usersMap[currentUserId]) {
        pendingPushChatId = chatId;
        return;
      }
      if (chatsMap[chatId]) {
        selectChat(chatId);
      } else {
        pendingPushChatId = chatId;
      }
    };

    function loginSuccess(uid, restored = false) {
      resetReadCursorsCache();
      currentUserId = uid;
      ensureSessionToken(uid);
      const __authEl = document.getElementById('authScreen');
      __authEl.classList.add('hidden');
      __authEl.style.setProperty('display', 'none', 'important');
      window.__hgLoggedIn = true;
      document.getElementById('app').classList.remove('hidden');
      document.getElementById('authError')?.classList.add('hidden');
      if (typeof hgQrStop === 'function') hgQrStop();
      activeChatId = getLastChat(uid);

      saveSession(uid, restored);
      if (!restored && localStorage.getItem('dc_pending_add') === '1') { localStorage.removeItem('dc_pending_add'); }
      hideSessionLoader(false);
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.classList.remove('hidden');
        appEl.style.display = 'flex';
      }
      const cachedFcm = store.get('hyperchat_fcm_token_v1');
      if (cachedFcm) window.saveAndroidFcmToken(cachedFcm);
      if (pendingPushChatId && chatsMap[pendingPushChatId]) {
        const targetPushChat = pendingPushChatId;
        pendingPushChatId = null;
        activeChatId = targetPushChat;
        saveLastChat();
      }
      window.activeChatId = activeChatId;
      syncPushPresenceState();
      startCallListeners(uid);
      if (usersMap[uid]) {
        const loginPatch = { isOnline: !document.hidden, lastSeenAt: Date.now() };
        if (!restored) loginPatch.lastLoginAt = Date.now();
        lastPresenceSentAt = !document.hidden ? Date.now() : 0;
        dbUpdate('hg_users', uid, loginPatch).catch(() => {});
      }

      if (usersMap[uid]?.hgSettings) {
        settings = { ...DEFAULT_SETTINGS, ...settings, ...usersMap[uid].hgSettings };
        if (!Array.isArray(settings.blockedUsers)) settings.blockedUsers = [];
        if (!Array.isArray(settings.hiddenChats)) settings.hiddenChats = [];
      }
      if (Array.isArray(usersMap[uid]?.hiddenChats)) {
        settings.hiddenChats = Array.from(new Set([...(settings.hiddenChats || []), ...usersMap[uid].hiddenChats]));
      }
      writeJson(SETTINGS_KEY, settings);
      applySettings();
      try { renderIfLoggedIn(); } catch (e) { console.warn('render after login:', e); }

      if (restored && settings.pinCode && isPinRequiredNow(uid)) {
        lockScreenNow(false);
      } else {
        if (settings.pinCode) markPinUnlockedNow();
        if (!restored) {
          showToast(`Добро пожаловать, ${usersMap[uid]?.displayName || uid}!`, 'success');
        }
      }
    }

    const DEFAULT_TURN_CONFIG = {
      urls: [
        'turn:free.expressturn.com:3478',
        'turn:free.expressturn.com:3478?transport=tcp'
      ],
      username: '000000002111800393',
      credential: '316CVT8EfwdrjPsyrnQZmbu+RnA='
    };

    function getIceServers() {
      const curUser = usersMap[currentUserId] || {};
      const customTurnUrl = localStorage.getItem('hg_turn_url') || curUser.turnUrl || '';
      const customTurnUser = localStorage.getItem('hg_turn_user') || curUser.turnUser || '';
      const customTurnCred = localStorage.getItem('hg_turn_cred') || curUser.turnCred || '';
      const list = [
        {
          urls: DEFAULT_TURN_CONFIG.urls,
          username: DEFAULT_TURN_CONFIG.username,
          credential: DEFAULT_TURN_CONFIG.credential
        },
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun3.l.google.com:19302' },
        { urls: 'stun:stun4.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:stun.nextcloud.com:443' }
      ];
      if (customTurnUrl) {
        const urls = customTurnUrl.split(',').map(s => s.trim()).filter(Boolean).map(u => /^(turn|turns|stun):/i.test(u) ? u : 'turn:' + u);
        list.unshift({
          urls: urls.length > 1 ? urls : urls[0],
          username: customTurnUser,
          credential: customTurnCred
        });
      }
      return list;
    }
    window.setCustomTurnServer = async function(url, username = '', credential = '') {
      const cleanUrl = String(url || '').trim();
      const cleanUser = String(username || '').trim();
      const cleanCred = String(credential || '').trim();
      if (!cleanUrl) {
        localStorage.removeItem('hg_turn_url');
        localStorage.removeItem('hg_turn_user');
        localStorage.removeItem('hg_turn_cred');
        if (currentUserId && usersMap[currentUserId]) {
          await dbUpdate('hg_users', currentUserId, { turnUrl: '', turnUser: '', turnCred: '' }).catch(() => {});
        }
        showToast('Свой TURN-сервер отключён', 'info');
        return;
      }
      localStorage.setItem('hg_turn_url', cleanUrl);
      localStorage.setItem('hg_turn_user', cleanUser);
      localStorage.setItem('hg_turn_cred', cleanCred);
      if (currentUserId && usersMap[currentUserId]) {
        await dbUpdate('hg_users', currentUserId, { turnUrl: cleanUrl, turnUser: cleanUser, turnCred: cleanCred }).catch(() => {});
      }
      showToast('TURN-сервер для звонков сохранён!', 'success');
    };
    window.openTurnPromptModal = async function() {
      const curUrl = localStorage.getItem('hg_turn_url') || usersMap[currentUserId]?.turnUrl || '';
      const u = await window.hgM3Prompt({
        title: 'Настройка TURN-сервера для звонков',
        desc: 'Для звонков через мобильный интернет и строгий NAT укажите TURN URL (например: turn:global.relay.metered.ca:80 или turns:...:443?transport=tcp)',
        placeholder: 'turn:example.com:3478',
        defaultValue: curUrl,
        confirmText: 'Далее'
      });
      if (u === null) return;
      if (!u.trim()) {
        await window.setCustomTurnServer('', '', '');
        return;
      }
      const usr = await window.hgM3Prompt({
        title: 'Логин TURN (username)',
        placeholder: 'username',
        defaultValue: localStorage.getItem('hg_turn_user') || usersMap[currentUserId]?.turnUser || '',
        confirmText: 'Далее'
      });
      if (usr === null) return;
      const pwd = await window.hgM3Prompt({
        title: 'Пароль / ключ TURN (credential)',
        placeholder: 'credential',
        defaultValue: localStorage.getItem('hg_turn_cred') || usersMap[currentUserId]?.turnCred || '',
        confirmText: 'Сохранить'
      });
      if (pwd === null) return;
      await window.setCustomTurnServer(u, usr, pwd);
    };
    const CALL_STALE_MS = 90000;
    const CALL_RING_MS = 60000;
    let call = null;
    let callUnsubs = [];
    let ringTimer = null;
    const iceBuffer = {};

    function callCol(name) { return collection(db, 'artifacts', appId, 'public', 'data', name); }

    function ringBeep() {
      if (settings.dndMode) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
        o.frequency.value = 440;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.15, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t); o.stop(t + 0.65);
      } catch (e) {}
    }
    function startRing() { stopRing(); ringBeep(); ringTimer = setInterval(ringBeep, 1800); }
    function stopRing() { if (ringTimer) { clearInterval(ringTimer); ringTimer = null; } }

    function setCallUi(state) {
      const status = { calling: 'Вызов…', incoming: 'Входящий звонок', connecting: 'Соединение…', active: '00:00' }[state];
      document.getElementById('callStatus').textContent = status;
      const isInc = state === 'incoming';
      const inCall = state === 'connecting' || state === 'active' || state === 'calling';
      document.getElementById('callBtnAccept').classList.toggle('hidden', !isInc);
      document.getElementById('callBtnAcceptVideo').classList.toggle('hidden', !isInc);
      document.getElementById('callBtnMute').classList.toggle('hidden', !inCall);
      document.getElementById('callBtnCam').classList.toggle('hidden', !inCall);
      document.getElementById('callBtnScreen').classList.toggle('hidden', !inCall);
    }

    function updateLocalVideoBox(stream, labelText) {
      const box = document.getElementById('localVideoBox');
      const vid = document.getElementById('localVideoEl');
      const lbl = document.getElementById('localVideoLabel');
      if (!box || !vid) return;
      if (stream && stream.getVideoTracks().length > 0) {
        vid.srcObject = stream;
        vid.play().catch(() => {});
        if (lbl) lbl.textContent = labelText || 'Вы';
        box.classList.remove('hidden');
      } else {
        vid.srcObject = null;
        box.classList.add('hidden');
      }
    }

    function updateRemoteVideoBox(stream) {
      const vid = document.getElementById('remoteVideoEl');
      const ph = document.getElementById('remoteVideoPlaceholder');
      if (!vid || !ph) return;
      const hasLiveVideo = !!(stream && stream.getVideoTracks().some(t => t.readyState === 'live' && !t.muted && t.enabled !== false));
      if (hasLiveVideo) {
        vid.srcObject = stream;
        vid.play().catch(() => {});
        vid.classList.remove('hidden');
        ph.classList.add('hidden');
      } else {
        vid.srcObject = null;
        vid.classList.add('hidden');
        ph.classList.remove('hidden');
      }
    }

    function showCallOverlay(peerId, state, isVideoCall = false) {
      const peer = usersMap[peerId] || { displayName: 'Пользователь', initials: '?', avatarColor: 'bg-slate-600' };
      applyAvatarEl(document.getElementById('callAvatar'), peer, 'w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0');
      applyAvatarEl(document.getElementById('callStageAvatar'), peer, 'w-20 h-20 rounded-full mx-auto flex items-center justify-center text-2xl font-bold text-white');
      document.getElementById('callName').textContent = peer.displayName;
      document.getElementById('callStageName').textContent = peer.displayName;
      document.getElementById('remoteVideoLabel').textContent = peer.displayName;
      document.getElementById('callModeBadge').textContent = isVideoCall ? 'Видеозвонок' : 'Аудиозвонок';
      document.getElementById('callBtnMute').innerHTML = `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6"/></svg>`;
      document.getElementById('callBtnCam').classList.remove('hg-accent-bg');
      document.getElementById('callBtnScreen').classList.remove('hg-accent-bg');
      updateLocalVideoBox(null);
      updateRemoteVideoBox(null);
      setCallUi(state);
      document.getElementById('callOverlay').classList.remove('hidden');
    }

    async function renegotiateCall() {
      if (!call || !call.pc || !call.connectedAt) return;
      try {
        const offer = await call.pc.createOffer();
        await call.pc.setLocalDescription(offer);
        const rev = (call.renegRev || 0) + 1;
        call.renegRev = rev;
        await dbUpdate('hg_calls', call.id, {
          renegOffer: JSON.stringify(call.pc.localDescription),
          renegFrom: currentUserId,
          renegRev: rev
        });
      } catch (e) {
        console.warn('Renegotiate failed:', e);
      }
    }

    function updateCallDiag(patch) {
      if (!call) return;
      call.diag = Object.assign({ sig: 'init', iceOut: 0, iceIn: 0, iceState: 'new', pcState: 'new', candTypes: [] }, call.diag || {}, patch);
      const el = document.getElementById('callDiagBadge');
      if (!el) return;
      const d = call.diag;
      const typesStr = d.candTypes.length ? ` [${d.candTypes.join(',')}]` : '';
      el.textContent = `SIG:${d.sig} • ICE:${d.iceOut}/${d.iceIn} (${d.iceState})${typesStr}`;
      if (d.iceState === 'connected' || d.iceState === 'completed') {
        el.className = 'px-2 py-1 rounded-lg text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
      } else if (d.iceState === 'failed' || d.pcState === 'failed') {
        el.className = 'px-2 py-1 rounded-lg text-[10px] font-mono bg-red-500/20 text-red-300 border border-red-500/30';
      } else {
        el.className = 'px-2 py-1 rounded-lg text-[10px] font-mono bg-white/5 text-[#938f99] border border-white/10';
      }
    }

    function createPc() {
      const pc = new RTCPeerConnection({
        iceServers: getIceServers(),
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require'
      });
      updateCallDiag({ pcState: pc.connectionState, iceState: pc.iceConnectionState });
      pc.onicegatheringstatechange = () => {
        if (!call) return;
        updateCallDiag({ gather: pc.iceGatheringState });
      };
      pc.oniceconnectionstatechange = () => {
        if (!call) return;
        updateCallDiag({ iceState: pc.iceConnectionState });
        if (pc.iceConnectionState === 'disconnected' && !call.iceRestartTried) {
          call.iceRestartTried = true;
          try { pc.restartIce && pc.restartIce(); } catch (e) {}
        }
        if (pc.iceConnectionState === 'failed') {
          if (!call.iceRestartTried && pc.restartIce) {
            call.iceRestartTried = true;
            try { pc.restartIce(); renegotiateCall(); return; } catch (e) {}
          }
          const hasRelay = (call.diag?.candTypes || []).includes('relay');
          showToast(hasRelay ? 'Ошибка соединения через TURN-сервер' : 'NAT блокирует прямое соединение на расстоянии', 'error');
        }
      };
      pc.onicecandidate = (e) => {
        if (!e.candidate || !call) return;
        const cStr = e.candidate.candidate || '';
        const mType = cStr.match(/typ\s+([a-z]+)/i);
        const cType = mType ? mType[1].toLowerCase() : '';
        const prevTypes = call.diag?.candTypes || [];
        const nextTypes = (cType && !prevTypes.includes(cType)) ? [...prevTypes, cType] : prevTypes;
        updateCallDiag({ iceOut: (call.diag?.iceOut || 0) + 1, candTypes: nextTypes });
        const candJson = JSON.stringify(e.candidate);
        call.localIceList = call.localIceList || [];
        call.localIceList.push(candJson);
        const fieldName = call.role === 'caller' ? 'callerIce' : 'calleeIce';
        clearTimeout(call.iceFlushTimer);
        call.iceFlushTimer = setTimeout(() => {
          if (!call || !call.callDocCreated) return;
          dbUpdate('hg_calls', call.id, { [fieldName]: [...call.localIceList] }).catch(() => {});
        }, 120);
      };
      pc.ontrack = (e) => {
        if (!call) return;
        if (!call.remoteStream) call.remoteStream = new MediaStream();
        const track = e.track;
        if (!call.remoteStream.getTracks().some(t => t.id === track.id)) {
          call.remoteStream.addTrack(track);
        }
        const a = document.getElementById('callAudio');
        a.srcObject = call.remoteStream;
        a.play().catch(() => {});
        if (track.kind === 'video') {
          updateRemoteVideoBox(call.remoteStream);
          const refreshRemoteVideo = () => {
            if (!call || !call.remoteStream) return;
            const live = call.remoteStream.getVideoTracks().some(t => t.readyState === 'live' && !t.muted && t.enabled !== false);
            updateRemoteVideoBox(live ? call.remoteStream : null);
          };
          track.onended = () => {
            if (call && call.remoteStream) {
              call.remoteStream.removeTrack(track);
              refreshRemoteVideo();
            }
          };
          track.onmute = refreshRemoteVideo;
          track.onunmute = refreshRemoteVideo;
        }
      };
      pc.onconnectionstatechange = () => {
        if (!call) return;
        updateCallDiag({ pcState: pc.connectionState });
        if (pc.connectionState === 'connected' && !call.connectedAt) {
          stopRing();
          clearTimeout(call.ringTimeout);
          call.connectedAt = Date.now();
          setCallUi('active');
          call.timer = setInterval(() => {
            const s = Math.floor((Date.now() - call.connectedAt) / 1000);
            document.getElementById('callStatus').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
          }, 1000);
        } else if (pc.connectionState === 'failed') {
          endCall('Соединение потеряно');
        }
      };
      return pc;
    }

    function flushIce() {
      if (!call || !call.pc || !call.pc.remoteDescription) return;
      const buf = iceBuffer[call.id] || [];
      iceBuffer[call.id] = [];
      if (buf.length) updateCallDiag({ iceIn: (call.diag?.iceIn || 0) + buf.length });
      buf.forEach(c => call.pc.addIceCandidate(c).catch(() => {}));
    }

    function finishCall(msg) {
      const c = call;
      call = null;
      stopRing();
      document.getElementById('callOverlay').classList.add('hidden');
      document.getElementById('callAudio').srcObject = null;
      updateLocalVideoBox(null);
      updateRemoteVideoBox(null);
      if (!c) return;
      clearTimeout(c.ringTimeout); clearTimeout(c.incomingTimeout); clearInterval(c.timer);
      try { c.pc && c.pc.close(); } catch (e) {}
      try { c.stream && c.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { c.camStream && c.camStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { c.screenStream && c.screenStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      (c.iceIds || []).forEach(i => dbDelete('hg_call_ice', i).catch(() => {}));
      if (c.role === 'caller') setTimeout(() => dbDelete('hg_calls', c.id).catch(() => {}), 5000);
      if (msg) showToast(msg);
    }

    window.endCall = function(msg) {
      if (!call) return;
      const c = call;
      const status = (c.role === 'callee' && !c.connectedAt) ? 'declined' : 'ended';
      dbUpdate('hg_calls', c.id, { status }).catch(() => {});
      finishCall(typeof msg === 'string' ? msg : '');
    };

    window.toggleCallMute = function() {
      if (!call || !call.stream) return;
      const tracks = call.stream.getAudioTracks();
      const on = !(tracks[0] && tracks[0].enabled);
      tracks.forEach(t => { t.enabled = on; });
      document.getElementById('callBtnMute').innerHTML = on ? `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6"/></svg>` : `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5.2a3 3 0 015.9.8V11M15 14.6A3 3 0 019 12V9M5.5 11a6.5 6.5 0 009.5 5.7M18.5 11a6.5 6.5 0 01-.9 3.3M12 18v3M4 4l16 16"/></svg>`;
    };

    async function setCallVideoTrack(newTrack, labelText) {
      if (!call || !call.pc) return;
      if (call.videoSender) {
        await call.videoSender.replaceTrack(newTrack);
      } else if (newTrack) {
        const ms = new MediaStream([newTrack]);
        call.videoSender = call.pc.addTrack(newTrack, ms);
        await renegotiateCall();
      }
      if (newTrack) {
        updateLocalVideoBox(new MediaStream([newTrack]), labelText);
      } else {
        updateLocalVideoBox(null);
      }
    }

    window.toggleCallCamera = async function() {
      if (!call || !call.pc) return;
      const btnCam = document.getElementById('callBtnCam');
      const btnScr = document.getElementById('callBtnScreen');
      if (call.camStream) {
        call.camStream.getTracks().forEach(t => t.stop());
        call.camStream = null;
        btnCam?.classList.remove('hg-accent-bg');
        await setCallVideoTrack(null);
        return;
      }
      try {
        if (call.screenStream) {
          call.screenStream.getTracks().forEach(t => t.stop());
          call.screenStream = null;
          btnScr?.classList.remove('hg-accent-bg');
        }
        const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
        call.camStream = cam;
        const vTrack = cam.getVideoTracks()[0];
        btnCam?.classList.add('hg-accent-bg');
        await setCallVideoTrack(vTrack, 'Вы (камера)');
      } catch (e) {
        showToast('Камера недоступна или доступ запрещён', 'error');
      }
    };

    window.toggleCallScreenShare = async function() {
      if (!call || !call.pc) return;
      const btnScr = document.getElementById('callBtnScreen');
      const btnCam = document.getElementById('callBtnCam');
      if (call.screenStream) {
        call.screenStream.getTracks().forEach(t => t.stop());
        call.screenStream = null;
        btnScr?.classList.remove('hg-accent-bg');
        await setCallVideoTrack(null);
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        showToast('Демонстрация экрана не поддерживается в этом браузере', 'error');
        return;
      }
      try {
        if (call.camStream) {
          call.camStream.getTracks().forEach(t => t.stop());
          call.camStream = null;
          btnCam?.classList.remove('hg-accent-bg');
        }
        const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
        call.screenStream = scr;
        const sTrack = scr.getVideoTracks()[0];
        btnScr?.classList.add('hg-accent-bg');
        sTrack.onended = () => {
          if (call && call.screenStream) {
            const activeCall = call;
            call.screenStream = null;
            btnScr?.classList.remove('hg-accent-bg');
            // Stop the sender track through the same path used by the camera toggle.
            // replaceTrack(null) causes the remote receiver to mute; its onmute handler
            // then swaps the stale video frame for the call placeholder.
            setCallVideoTrack(null).catch(() => {
              if (activeCall.videoSender) activeCall.videoSender.replaceTrack(null).catch(() => {});
              updateLocalVideoBox(null);
            });
            const remoteHasLiveVideo = !!activeCall.remoteStream && activeCall.remoteStream
              .getVideoTracks().some(t => t.readyState === 'live' && !t.muted && t.enabled !== false);
            updateRemoteVideoBox(remoteHasLiveVideo ? activeCall.remoteStream : null);
          }
        };
        await setCallVideoTrack(sTrack, 'Вы (демонстрация экрана)');
        showToast('Демонстрация экрана запущена', 'success');
      } catch (e) {
        if (e && e.name !== 'NotAllowedError') {
          showToast('Не удалось запустить демонстрацию экрана', 'error');
        }
      }
    };

    window.startCall = async function(peerId, withVideo = false, withScreen = false) {
      if (call) return showToast('Вы уже в звонке', 'error');
      if (!useCloud) return showToast('Звонки требуют WebSocket/WebRTC сигналинг', 'error');
      if (!window.isSecureContext || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return showToast('Для звонков нужен https-адрес и доступ к устройствам', 'error');
      if (settings.blockedUsers.includes(peerId)) return showToast('Пользователь в чёрном списке', 'error');
      if (!usersMap[peerId]) return;
      const id = 'call_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const c = call = { id, role: 'caller', peerId, iceN: 0, iceIds: [], pc: null, stream: null, camStream: null, screenStream: null, videoSender: null };
      showCallOverlay(peerId, 'calling', withVideo || withScreen);
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (call !== c) { audioStream.getTracks().forEach(t => t.stop()); return; }
        c.stream = audioStream;
        c.pc = createPc();
        audioStream.getTracks().forEach(t => c.pc.addTrack(t, audioStream));

        if (withScreen && navigator.mediaDevices.getDisplayMedia) {
          try {
            const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
            c.screenStream = scr;
            const st = scr.getVideoTracks()[0];
            c.videoSender = c.pc.addTrack(st, scr);
            document.getElementById('callBtnScreen')?.classList.add('hg-accent-bg');
            updateLocalVideoBox(scr, 'Вы (демонстрация экрана)');
            st.onended = () => { if (call === c) toggleCallScreenShare(); };
          } catch (err) {}
        } else if (withVideo) {
          try {
            const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
            c.camStream = cam;
            const vt = cam.getVideoTracks()[0];
            c.videoSender = c.pc.addTrack(vt, cam);
            document.getElementById('callBtnCam')?.classList.add('hg-accent-bg');
            updateLocalVideoBox(cam, 'Вы (камера)');
          } catch (err) {}
        }

        await c.pc.setLocalDescription(await c.pc.createOffer());
        await dbSet('hg_calls', id, {
          id, from: currentUserId, to: peerId, chatId: activeChatId,
          status: 'ringing', isVideo: !!(withVideo || withScreen),
          offer: JSON.stringify(c.pc.localDescription),
          callerIce: [...(c.localIceList || [])],
          createdAt: Date.now()
        });
        c.callDocCreated = true;
        if (c.localIceList?.length) dbUpdate('hg_calls', id, { callerIce: [...c.localIceList] }).catch(() => {});
        if (call !== c) return;
        updateCallDiag({ sig: 'offer_sent' });
        startRing();
        c.ringTimeout = setTimeout(() => {
          if (call === c && !c.connectedAt) { dbUpdate('hg_calls', id, { status: 'missed' }).catch(() => {}); finishCall('Нет ответа'); }
        }, CALL_RING_MS);
      } catch (e) {
        console.warn('startCall:', e);
        if (call === c) finishCall(e && e.name === 'NotAllowedError' ? 'Нет доступа к микрофону' : 'Не удалось начать звонок');
      }
    };

    
    window.toggleCallMiniMenu = function(e) {
      if (e) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      }
      const menu = document.getElementById('callMiniMenu');
      const btn = document.getElementById('btnCall');
      if (!menu) return;
      if (menu.parentNode !== document.body) document.body.appendChild(menu);
      const willOpen = menu.classList.contains('hidden');
      document.getElementById('emojiPopover')?.classList.add('hidden');
      document.getElementById('attachPlusPopover')?.classList.add('hidden');
      document.getElementById('msgContextMenu')?.classList.add('hidden');
      document.getElementById('chatContextMenu')?.classList.add('hidden');
      if (!willOpen) {
        menu.classList.add('hidden');
        return;
      }
      if (btn) {
        const r = btn.getBoundingClientRect();
        const left = Math.max(12, Math.min(r.right - 264, window.innerWidth - 276));
        const top = Math.min(r.bottom + 8, window.innerHeight - 170);
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
        menu.style.right = 'auto';
      }
      menu.classList.remove('hidden');
    };
    window.closeCallMiniMenu = function() {
      document.getElementById('callMiniMenu')?.classList.add('hidden');
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#callMenuWrap') && !e.target.closest('#callMiniMenu')) closeCallMiniMenu();
    });

    window.callActiveChat = function(withVideo = false, withScreen = false) {
      const chat = chatsMap[activeChatId];
      const peerId = chat && chat.type === 'dm' ? (chat.participants || []).find(id => id !== currentUserId) : null;
      if (!peerId) return showToast('Звонить можно только в личном чате', 'error');
      startCall(peerId, withVideo, withScreen);
    };

    window.acceptCall = async function(withVideo = false) {
      const c = call;
      if (!c || c.role !== 'callee' || c.pc) return;
      stopRing();
      clearTimeout(c.incomingTimeout);
      setCallUi('connecting');
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (call !== c) { audioStream.getTracks().forEach(t => t.stop()); return; }
        c.stream = audioStream;
        c.pc = createPc();
        audioStream.getTracks().forEach(t => c.pc.addTrack(t, audioStream));

        if (withVideo) {
          try {
            const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
            c.camStream = cam;
            const vt = cam.getVideoTracks()[0];
            c.videoSender = c.pc.addTrack(vt, cam);
            document.getElementById('callBtnCam')?.classList.add('hg-accent-bg');
            updateLocalVideoBox(cam, 'Вы (камера)');
          } catch (err) {}
        }

        await c.pc.setRemoteDescription(JSON.parse(c.offer));
        flushIce();
        await c.pc.setLocalDescription(await c.pc.createAnswer());
        c.callDocCreated = true;
        await dbUpdate('hg_calls', c.id, {
          status: 'active',
          answer: JSON.stringify(c.pc.localDescription),
          calleeIce: [...(c.localIceList || [])]
        });
        updateCallDiag({ sig: 'answer_sent' });
      } catch (e) {
        console.warn('acceptCall:', e);
        dbUpdate('hg_calls', c.id, { status: 'declined' }).catch(() => {});
        if (call === c) finishCall(e && e.name === 'NotAllowedError' ? 'Нет доступа к микрофону' : 'Не удалось принять звонок');
      }
    };

    const CALL_END_TEXT = { ended: 'Звонок завершён', declined: 'Звонок отклонён', missed: 'Пропущенный звонок', busy: 'Абонент занят' };
    async function onCallDoc(d) {
      const fresh = Math.abs(Date.now() - (d.createdAt || 0)) < Math.max(CALL_STALE_MS, 120000);
      if (!call) {
        if (d.to !== currentUserId || d.status !== 'ringing' || !fresh) return;
        if (settings.blockedUsers.includes(d.from)) return;
        const c = call = { id: d.id, role: 'callee', peerId: d.from, offer: d.offer, iceN: 0, iceIds: [], pc: null, stream: null, camStream: null, screenStream: null, videoSender: null };
        showCallOverlay(d.from, 'incoming', !!d.isVideo);
        startRing();
        if (navigator.vibrate) { try { navigator.vibrate([300, 200, 300]); } catch (e) {} }
        c.incomingTimeout = setTimeout(() => { if (call === c && !c.pc) finishCall(); }, CALL_RING_MS);
        return;
      }
      if (d.id !== call.id) {
        if (d.to === currentUserId && d.status === 'ringing' && fresh) dbUpdate('hg_calls', d.id, { status: 'busy' }).catch(() => {});
        return;
      }
      if (call.role === 'caller' && d.answer && !call.remoteSet) {
        call.remoteSet = true;
        updateCallDiag({ sig: 'answer_recv' });
        try {
          await call.pc.setRemoteDescription(JSON.parse(d.answer));
          flushIce();
          setCallUi('connecting');
        } catch (e) { console.warn(e); }
      }
      const remoteIceArr = call.role === 'caller' ? d.calleeIce : d.callerIce;
      if (Array.isArray(remoteIceArr) && remoteIceArr.length) {
        call.seenRemoteIce = call.seenRemoteIce || new Set();
        for (const rawC of remoteIceArr) {
          if (call.seenRemoteIce.has(rawC)) continue;
          call.seenRemoteIce.add(rawC);
          try {
            const parsed = JSON.parse(rawC);
            (iceBuffer[call.id] = iceBuffer[call.id] || []).push(parsed);
          } catch (e) {}
        }
        if (call.pc && call.pc.remoteDescription) flushIce();
      }
      // Handle mid-call renegotiation (camera / screen share toggled)
      if (d.renegOffer && d.renegFrom && d.renegFrom !== currentUserId && d.renegRev && d.renegRev !== call.lastHandledRenegRev && call.pc) {
        call.lastHandledRenegRev = d.renegRev;
        try {
          await call.pc.setRemoteDescription(JSON.parse(d.renegOffer));
          const ans = await call.pc.createAnswer();
          await call.pc.setLocalDescription(ans);
          await dbUpdate('hg_calls', call.id, {
            renegAnswer: JSON.stringify(call.pc.localDescription),
            renegAnsRev: d.renegRev
          });
        } catch (e) { console.warn('Reneg answer error:', e); }
      }
      if (d.renegAnswer && d.renegAnsRev && d.renegAnsRev === call.renegRev && d.renegAnsRev !== call.lastHandledRenegAns && call.pc) {
        call.lastHandledRenegAns = d.renegAnsRev;
        try {
          await call.pc.setRemoteDescription(JSON.parse(d.renegAnswer));
        } catch (e) { console.warn('Reneg set answer error:', e); }
      }
      if (CALL_END_TEXT[d.status]) finishCall(CALL_END_TEXT[d.status]);
    }

    function stopCallListeners() {
      callUnsubs.forEach(u => { try { u(); } catch (e) {} });
      callUnsubs = [];
    }
    function startCallListeners(uid) {
      stopCallListeners();
      /* сигнализация звонков через api.php: опрашиваем свои звонки */
      let alive = true, timer = null;
      const done = new Set();
      const poll = async () => {
        try {
          if (useCloud && currentUserId === uid) {
            const r = await apiRequest({ action: 'calls' });
            if (!alive) return;
            for (const d of (r.calls || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))) {
              if (!call && done.has(d.id)) continue;
              if (call && call.id === d.id && call.role === 'callee' && !call.pc && d.status === 'active') { finishCall('Отвечено на другом устройстве'); continue; }
              await onCallDoc(d);
              if (call && call.id === d.id) done.add(d.id);
            }
          }
        } catch (e) { console.warn('Звонки:', e); }
        if (alive) timer = setTimeout(poll, call ? 1000 : 3000);
      };
      callUnsubs.push(() => { alive = false; clearTimeout(timer); });
      poll();
    }
    window.addEventListener('pagehide', () => {
      if (call) { try { dbUpdate('hg_calls', call.id, { status: 'ended' }); } catch (e) {} }
    });

    // переключение аккаунта: меняем токен вместе с именем и перезапускаем
    window.switchAccountInstant = function(uid) {
      if (!uid || uid === currentUserId) return;
      const next = JSON.parse(localStorage.getItem('hg_tokens') || '{}')[uid];
      if (!next) { showToast('Войдите в этот аккаунт один раз по почте через кнопку «+»', 'error'); return; }
      saveLastChat();
      store.set(AUTH_TOKEN_KEY, next);
      currentUserId = uid;
      saveSession(uid);
      location.reload();
    };

    window.logout = function() {
      const hgTok = getAuthToken();
      const hgMap = JSON.parse(localStorage.getItem('hg_tokens') || '{}');
      if (localStorage.getItem('dc_pending_add') === '1') {
        // добавляем ещё один аккаунт: сессию текущего сохраняем
        if (hgTok && currentUserId) hgMap[currentUserId] = hgTok;
      } else {
        if (hgTok) apiRequest({ action: 'logout', token: hgTok }).catch(() => {});
        delete hgMap[currentUserId];
      }
      localStorage.setItem('hg_tokens', JSON.stringify(hgMap));
      store.set(AUTH_TOKEN_KEY, '');
      if (call) endCall();
      stopCallListeners();
      notifyTyping(false);
      resetReadCursorsCache();
      const uid = currentUserId;
      saveLastChat();
      if (uid && usersMap[uid]) {
        lastPresenceSentAt = 0;
        dbUpdate('hg_users', uid, { isOnline: false, isAppForeground: false, activePushChatId: '', lastSeenAt: Date.now(), lastLogoutAt: Date.now() }).catch(() => {});
      }
      clearSession();
      removeKey(AUTH_TOKEN_KEY);
      currentUserId = null;
      closeInfoPanel();
      closeAdminModal();
      closeSettingsModal();
      closeDrawer();
      document.getElementById('app').classList.add('hidden');
      window.__hgLoggedIn = false;
      const __authEl2 = document.getElementById('authScreen');
      __authEl2.classList.remove('hidden');
      __authEl2.style.setProperty('display', 'flex', 'important');
      prefillLastLogin();
      showToast('Вы вышли из аккаунта');
    };

    function renderIfLoggedIn() {
      if (!currentUserId || !usersMap[currentUserId]) return;
        hgResolvePublicProfileRoute();
        hgSyncAdminVisibility();
      renderUserHeader();
      renderChatList();
      if (isFeedOpen) renderFeedView();
      else renderActiveChat();
      if (infoTarget) renderInfoPanel();
      if (document.getElementById('adminModal') && !document.getElementById('adminModal').classList.contains('hidden')) renderAdminModal();
      if (document.getElementById('settingsModal') && !document.getElementById('settingsModal').classList.contains('hidden')) renderSettingsModal();

      const cur = getCurrentUser();
      document.getElementById('bannedBanner')?.classList.toggle('hidden', !cur?.banned);
    }

    function renderUserHeader() {
      const u = getCurrentUser();
      if (!u) return;
      const admin = isAdmin();
      const st = STATUS_META[u.status || 'online'] || STATUS_META.online;
      const el = id => document.getElementById(id);
      const txt = (id, value) => { const node = el(id); if (node) node.textContent = value; };
      txt('sidebarUserSubtitle', `${u.username} • ${st.label}${admin ? ' • Админ' : ''}`);
      el('btnHeaderAdmin')?.classList.toggle('hidden', !admin);
      el('drawerBtnAdmin')?.classList.toggle('hidden', !admin);

      applyAvatarEl(el('bottomUserAvatar'), u, 'w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-white flex-shrink-0');
      const dot = el('bottomStatusDot');
      if (dot) dot.className = `w-2.5 h-2.5 rounded-full ${st.dot} border-2 border-white dark:border-[#161513] absolute -bottom-0.5 -right-0.5`;
      setHtmlIfChanged(el('bottomUserName'), `<span class="truncate">${escapeHtml(u.displayName)}</span>${renderBadges(u.badges, true)}`);
      txt('bottomUserHandle', u.username);

      applyAvatarEl(el('drawerAvatar'), u, 'w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center text-xl font-bold mb-3');
      setHtmlIfChanged(el('drawerName'), `<span>${escapeHtml(u.displayName)}</span>${renderBadges(u.badges, true)}`);
      txt('drawerUsername', u.username);
      txt('drawerTitle', u.customTitle || u.bio || (admin ? 'Главный администратор' : 'Пользователь HYPERMES'));
    }

    function getChatMeta(chat) {
      if (chat.type === 'dm') {
        if (isSavedChatForUser(chat)) {
          return {
            id: chat.id,
            title: 'Избранное',
            subtitle: 'Личные заметки и сохранённые сообщения',
            avatarColor: chat.avatarColor || 'bg-indigo-500',
            avatarUrl: '',
            initials: '★',
            badges: {},
            peer: null
          };
        }
        const peerId = (chat.participants || []).find(id => id !== currentUserId) || currentUserId;
        const peer = usersMap[peerId] || { displayName: 'Пользователь', username: '@user', initials: '?', avatarColor: 'bg-slate-600', badges: {} };
        const st = getUserDisplayStatus(peer);
        const customSt = peer.customStatusText ? ` • ${peer.customStatusText}` : '';
        const isBlocked = settings.blockedUsers.includes(peerId);
        return {
          id: peer.id || peerId,
          title: peer.displayName,
          subtitle: peer.banned ? 'Заблокирован' : isBlocked ? 'В чёрном списке' : `${peer.username} • ${st.label}${customSt}`,
          avatarColor: peer.avatarColor,
          avatarUrl: peer.avatarUrl || '',
          initials: peer.initials,
          badges: peer.badges || {},
          peer: peer
        };
      }
      const count = getChatMemberCount(chat);
      const typeWord = chat.type === 'channel'
        ? (chat.id === 'news_channel' ? 'Официальный канал' : `Подписчиков: ${count}`)
        : `Участников: ${count}`;
      const handlePart = chat.handle ? `@${chat.handle} • ` : '';
      return {
        id: chat.id,
        title: chat.title,
        subtitle: `${handlePart}${typeWord}`,
        avatarColor: chat.avatarColor,
        avatarUrl: chat.avatarUrl || '',
        initials: chat.initials,
        badges: chat.badges || {},
        peer: null
      };
    }

    function getUnreadCount(chatId) {
      if (!currentUserId || !chatId) return 0;
      const pinScreen = document.getElementById('pinLockScreen');
      const isLocked = pinScreen && !pinScreen.classList.contains('hidden');
      const chatArea = document.getElementById('chatArea');
      const isChatVisible = chatArea && window.getComputedStyle(chatArea).display !== 'none';
      if (chatId === activeChatId && !document.hidden && !isLocked && isChatVisible) return 0;

      const savedCursor = Number(usersMap[currentUserId]?.readChats?.[chatId] || 0);
      let count = 0;
      for (let i = 0; i < messagesList.length; i++) {
        const m = messagesList[i];
        if (m.chatId !== chatId) continue;
        if (m.senderId === currentUserId) continue;
        if (settings.blockedUsers.includes(m.senderId)) continue;
        const ts = Number(m.timestamp) || 0;
        const alreadyInReadBy = Array.isArray(m.readBy) && m.readBy.includes(currentUserId);
        if (!alreadyInReadBy && ts > savedCursor) count++;
      }
      return count;
    }

    async function persistHiddenChats(nextHidden) {
      settings.hiddenChats = Array.from(new Set(nextHidden));
      writeJson(SETTINGS_KEY, settings);
      if (currentUserId && usersMap[currentUserId]) {
        usersMap[currentUserId].hiddenChats = [...settings.hiddenChats];
        await dbUpdate('hg_users', currentUserId, { hiddenChats: [...settings.hiddenChats] }).catch(() => {});
      }
    }

    let ctxChatId = null;
    let selectedRestoreChats = new Set();

    let chatLongPressTimer = null;
    let chatLongPressTriggered = false;
    let chatTouchStartX = 0;
    let chatTouchStartY = 0;

    window.startChatLongPress = function(e, chatId) {
      clearTimeout(chatLongPressTimer);
      chatLongPressTriggered = false;
      const touch = e.touches && e.touches[0];
      if (!touch) return;
      chatTouchStartX = touch.clientX;
      chatTouchStartY = touch.clientY;
      const x = touch.clientX;
      const y = touch.clientY;
      chatLongPressTimer = setTimeout(() => {
        chatLongPressTriggered = true;
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (err) {} }
        openChatCtxMenuAt(x, y, chatId);
      }, 450);
    };

    window.cancelChatLongPress = function(e) {
      if (!chatLongPressTimer) return;
      const touch = e && e.touches && e.touches[0];
      if (touch) {
        const dx = Math.abs(touch.clientX - chatTouchStartX);
        const dy = Math.abs(touch.clientY - chatTouchStartY);
        if (dx < 10 && dy < 10) return;
      }
      clearTimeout(chatLongPressTimer);
      chatLongPressTimer = null;
    };

    window.endChatLongPress = function() {
      clearTimeout(chatLongPressTimer);
      chatLongPressTimer = null;
    };

    window.handleChatRowClick = function(e, chatId) {
      if (chatLongPressTriggered) {
        e.preventDefault();
        e.stopPropagation();
        chatLongPressTriggered = false;
        return;
      }
      selectChat(chatId);
    };

    function openChatCtxMenuAt(clientX, clientY, chatId) {
      const chat = chatsMap[chatId];
      if (!chat) return;
      ctxChatId = chatId;
      document.getElementById('msgContextMenu')?.classList.add('hidden');
      const titleEl = document.getElementById('chatCtxTitle');
      if (titleEl) titleEl.textContent = getChatMeta(chat).title;
      const archLbl = document.getElementById('ctxChatArchiveLabel');
      if (archLbl) archLbl.textContent = (window.isChatArchived && window.isChatArchived(chatId)) ? 'Вернуть из архива' : 'В архив';
      const menu = document.getElementById('chatContextMenu');
      if (!menu) return;
      menu.classList.remove('hidden');
      const menuW = 240;
      const menuH = 100;
      menu.style.left = Math.max(12, Math.min(clientX - menuW / 2, window.innerWidth - menuW - 12)) + 'px';
      menu.style.top = Math.max(12, Math.min(clientY - 24, window.innerHeight - menuH - 16)) + 'px';
      window.hgChatMenu?.(menu, chatId);
    }

    window.openChatCtxMenu = function(e, chatId) {
      e.preventDefault();
      e.stopPropagation();
      openChatCtxMenuAt(e.clientX, e.clientY, chatId);
    };

    window.ctxChatDelete = function() {
      const id = ctxChatId;
      document.getElementById('chatContextMenu')?.classList.add('hidden');
      if (id) deleteChatFromList(null, id);
    };

    function getAllHiddenChatIds() {
      const userHidden = Array.isArray(usersMap[currentUserId]?.hiddenChats) ? usersMap[currentUserId].hiddenChats : [];
      return Array.from(new Set([...(settings.hiddenChats || []), ...userHidden])).filter(id => !!chatsMap[id]);
    }

    window.toggleRestoreChatSelect = function(chatId) {
      if (selectedRestoreChats.has(chatId)) selectedRestoreChats.delete(chatId);
      else selectedRestoreChats.add(chatId);
      renderSettingsModal();
    };

    window.toggleSelectAllRestoreChats = function() {
      const allIds = getAllHiddenChatIds();
      if (selectedRestoreChats.size === allIds.length) {
        selectedRestoreChats.clear();
      } else {
        selectedRestoreChats = new Set(allIds);
      }
      renderSettingsModal();
    };

    window.restoreSelectedHiddenChats = async function() {
      const allIds = getAllHiddenChatIds();
      const toRestore = allIds.filter(id => selectedRestoreChats.has(id));
      if (!toRestore.length) {
        showToast('Выберите хотя бы один чат для восстановления', 'error');
        return;
      }
      const remaining = allIds.filter(id => !selectedRestoreChats.has(id));
      selectedRestoreChats.clear();
      await persistHiddenChats(remaining);
      if (currentUserId && usersMap[currentUserId] && usersMap[currentUserId].hgSettings) {
        const nextHgSettings = { ...usersMap[currentUserId].hgSettings, hiddenChats: [...remaining] };
        await dbUpdate('hg_users', currentUserId, { hgSettings: nextHgSettings }).catch(() => {});
      }
      renderIfLoggedIn();
      showToast(`Восстановлено чатов: ${toRestore.length}`, 'success');
    };

    window.restoreHiddenChats = async function() {
      const allIds = getAllHiddenChatIds();
      selectedRestoreChats.clear();
      await persistHiddenChats([]);
      if (currentUserId && usersMap[currentUserId] && usersMap[currentUserId].hgSettings) {
        const nextHgSettings = { ...usersMap[currentUserId].hgSettings, hiddenChats: [] };
        await dbUpdate('hg_users', currentUserId, { hgSettings: nextHgSettings }).catch(() => {});
      }
      renderIfLoggedIn();
      showToast(allIds.length > 0 ? `Восстановлено скрытых чатов: ${allIds.length}` : 'Скрытых чатов не было', 'success');
    };

    async function hideChatForMe(chatId) {
      const chat = chatsMap[chatId];
      if (!chat || !currentUserId) return;
      const nextHidden = [...(settings.hiddenChats || []), chatId];
      await persistHiddenChats(nextHidden);
      if (activeChatId === chatId) {
        const fallbackChat = Object.values(chatsMap).find(c => isChatMember(c) && !settings.hiddenChats.includes(c.id));
        activeChatId = fallbackChat ? fallbackChat.id : '';
        saveLastChat();
      }
      renderIfLoggedIn();
      showToast(`Чат «${getChatMeta(chat).title}» удалён из вашего списка`);
    }

    window.closeConfirmChatModal = function() {
      const m = document.getElementById('confirmChatModal');
      if (m) m.classList.add('hidden');
    };

    window.confirmActionHideOnly = async function(chatId) {
      closeConfirmChatModal();
      await hideChatForMe(chatId);
    };

    window.confirmActionLeaveAndHide = async function(chatId) {
      closeConfirmChatModal();
      await leaveChat(chatId);
    };

    window.confirmActionDeleteForAll = async function(chatId) {
      closeConfirmChatModal();
      await deleteCustomChat(chatId, true);
    };

    window.deleteChatFromList = async function(e, chatId) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const chat = chatsMap[chatId];
      if (!chat || !currentUserId) return;

      const meta = getChatMeta(chat);
      const isManager = !isSystemChat(chat) && (isChatOwner(chat) || isChatAdmin(chat));
      const canLeave = !isSystemChat(chat) && chat.type !== 'dm' && isChatMember(chat) && !isChatOwner(chat);

      if (!isManager && !canLeave) {
        await hideChatForMe(chatId);
        return;
      }

      const titleEl = document.getElementById('confirmChatTitle');
      const descEl = document.getElementById('confirmChatDesc');
      const actionsEl = document.getElementById('confirmChatActions');

      titleEl.textContent = `Удалить «${meta.title}» из списка?`;
      descEl.textContent = 'Чат будет удалён только из вашего списка чатов. У остальных участников он останется без изменений.';

      let btns = `
        <button type="button" onclick="confirmActionHideOnly('${chatId}')" class="w-full py-2.5 px-4 rounded-xl hg-accent-bg text-white text-xs font-bold transition">
          Удалить из моего списка
        </button>
      `;

      if (canLeave) {
        btns += `
          <button type="button" onclick="confirmActionLeaveAndHide('${chatId}')" class="w-full py-2.5 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-500 text-xs font-bold transition">
            ${chat.type === 'channel' ? 'Отписаться и убрать из списка' : 'Выйти из группы и убрать'}
          </button>
        `;
      }

      btns += `
        <button type="button" onclick="closeConfirmChatModal()" class="w-full py-2 px-4 rounded-xl border border-slate-200 dark:border-[#49454f] hover:bg-slate-100 dark:hover:bg-[#2b2930] text-xs font-semibold text-slate-500 dark:text-[#8d887c] transition">
          Отмена
        </button>
      `;

      actionsEl.innerHTML = btns;
      document.getElementById('confirmChatModal').classList.remove('hidden');
    };

    window.renderChatList = function() {
      const tabsEl = document.getElementById('chatFilterTabs');
      if (tabsEl) {
        const __hid = settings.hiddenFilters || [];
        const filterItems = [
          ['all', 'Все'],
          ['dm', 'Личные'],
          ['group', 'Группы'],
          ['channel', 'Каналы']
        ].filter(([k]) => !__hid.includes(k));
        (settings.chatFolders || []).forEach(f => filterItems.push(['f:' + f.id, escapeHtml(f.name)]));
        filterItems.push(['new', '+']);
        setHtmlIfChanged(tabsEl, filterItems.map(([k, lbl]) => k === 'new'
          ? `<button onclick="setChatFilter('new')" title="Новая папка" aria-label="Новая папка" class="hg-ftab add"><svg fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button>`
          : `<button onclick="setChatFilter('${k}')" class="hg-ftab ${chatFilter === k ? 'on' : ''}">${lbl}</button>`).join(''));
      }

      const container = document.getElementById('chatList');
      const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();

      const userHidden = Array.isArray(usersMap[currentUserId]?.hiddenChats) ? usersMap[currentUserId].hiddenChats : [];
      const hiddenSet = new Set([...(settings.hiddenChats || []), ...userHidden]);

      const savedChatObj = ensureSavedMessagesChat();
      const allCandidateChats = savedChatObj ? [savedChatObj, ...Object.values(chatsMap).filter(c => c.id !== savedChatObj.id)] : Object.values(chatsMap);
      const archivedSet = new Set(window.getArchivedChatIds ? window.getArchivedChatIds() : []);
      const viewingArchive = !!window.__hgViewingArchive;

      const allAccessible = allCandidateChats.filter(c => {
        if (c.isSavedChat || c.privateSaved || String(c.id || '').startsWith('saved_only_')) {
          return isSavedChatForUser(c) && !hiddenSet.has(c.id);
        }
        if (!isChatMember(c)) return false;
        if (hiddenSet.has(c.id)) return false;
        return true;
      });

      const archivedCount = allAccessible.filter(c => archivedSet.has(c.id)).length;

      const myChats = allAccessible.filter(c => {
        const isArch = archivedSet.has(c.id);
        if (!q) {
          if (viewingArchive && !isArch) return false;
          if (!viewingArchive && isArch) return false;
        }
        if (chatFilter.startsWith('f:')) { if (!(settings.chatFolders || []).some(f => 'f:' + f.id === chatFilter && f.chats.includes(c.id))) return false; }
        else if (chatFilter !== 'all' && c.type !== chatFilter) return false;
        return true;
      });

      const filteredChats = myChats.filter(c => {
        if (!q) return true;
        const meta = getChatMeta(c);
        return meta.title.toLowerCase().includes(q) || (meta.subtitle || '').toLowerCase().includes(q) || (c.handle && ('@' + c.handle).includes(q));
      });

      filteredChats.sort((a, b) => {
        const lastA = messagesList.filter(m => m.chatId === a.id).slice(-1)[0]?.timestamp || a.createdAt || 0;
        const lastB = messagesList.filter(m => m.chatId === b.id).slice(-1)[0]?.timestamp || b.createdAt || 0;
        const pins = settings.pinnedChats || [];
        return (pins.includes(b.id) - pins.includes(a.id)) || lastB - lastA;
      });

      let archiveHeaderHtml = '';
      if (!q && viewingArchive) {
        archiveHeaderHtml = `
          <div onclick="window.toggleArchiveView && window.toggleArchiveView(false)" class="hg-chat-row hg-archive-row-back flex items-center gap-3 px-2.5 py-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#35373c] cursor-pointer transition">
            <div class="w-[42px] h-[42px] rounded-full bg-slate-200 dark:bg-[#211f26] text-slate-700 dark:text-slate-200 flex items-center justify-center flex-shrink-0">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>
            </div>
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-[14px] leading-snug truncate">Назад к чатам</div>
              <div class="text-[12px] leading-snug text-[#938f99] truncate">Архивированные диалоги (${archivedCount})</div>
            </div>
          </div>
        `;
      } else if (!q && archivedCount > 0) {
        archiveHeaderHtml = `
          <div onclick="window.toggleArchiveView && window.toggleArchiveView(true)" class="hg-chat-row hg-archive-entry flex items-center gap-3 px-2.5 py-2.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#35373c] cursor-pointer transition">
            <div class="w-[42px] h-[42px] rounded-full hg-accent-soft hg-accent-text flex items-center justify-center flex-shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5L12 12l8.5-4.5M12 12v9"/></svg>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <div class="font-semibold text-[14px] leading-snug truncate">Архив чатов</div>
                <span class="hg-accent-bg text-white text-[10px] font-bold min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center flex-shrink-0">${archivedCount}</span>
              </div>
              <div class="text-[12px] leading-snug text-[#938f99] truncate mt-0.5">Скрытые из основного списка</div>
            </div>
          </div>
        `;
      }

      let html = archiveHeaderHtml + filteredChats.map(c => {
        const meta = getChatMeta(c);
        const active = c.id === activeChatId;
        const lastMsg = messagesList.filter(m => m.chatId === c.id).slice(-1)[0];
        const typingLabel = getTypingLabel(c);
        const draftText = chatDraftsMap[c.id];
        const mutedBadge = isChatMutedByUser(c.id) ? '<span title="Без звука" class="text-[10px] opacity-70"></span>' : '';
        let previewHtml = 'Нет сообщений';
        if (draftText && c.id !== activeChatId) {
          previewHtml = `<span class="hg-accent-text font-semibold">Черновик: ${escapeHtml(draftText)}</span>`;
        } else if (typingLabel) {
          previewHtml = `<span class="hg-accent-text font-semibold">${renderTypingDotsHtml(typingLabel)}</span>`;
        } else if (lastMsg) {
          if (settings.hidePreviews) previewHtml = 'Сообщение скрыто';
          else if (!lastMsg.callInfo && settings.blockedUsers.includes(lastMsg.senderId)) previewHtml = 'Пользователь в ЧС';
          else previewHtml = escapeHtml(getMessagePreviewText(lastMsg));
        }
        const time = (lastMsg && settings.showTimestamps) ? formatTime(lastMsg.timestamp) : '';
        const typeTag = c.type === 'channel'
          ? '<span class="text-[9px] uppercase tracking-wider px-1 rounded bg-slate-200/80 dark:bg-[#2e2b28] text-slate-500 dark:text-[#8d887c]">канал</span>'
          : (c.type === 'group' && !isSystemChat(c) ? '<span class="text-[9px] uppercase tracking-wider px-1 rounded bg-slate-200/80 dark:bg-[#2e2b28] text-slate-500 dark:text-[#8d887c]">чат</span>' : '');

        const unread = getUnreadCount(c.id);
        const unreadBadgeHtml = unread > 0
          ? `<span class="hg-accent-bg text-white text-[10px] font-bold min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center flex-shrink-0">${unread > 99 ? '99+' : unread}</span>`
          : '';

        return `
          <div onclick="handleChatRowClick(event, '${c.id}')" oncontextmenu="openChatCtxMenu(event, '${c.id}')" ontouchstart="startChatLongPress(event, '${c.id}')" ontouchmove="cancelChatLongPress(event)" ontouchend="endChatLongPress()" ontouchcancel="endChatLongPress()" class="hg-chat-row group relative flex items-center gap-3 px-2.5 py-2.5 rounded-lg cursor-pointer transition ${active ? 'hg-chat-active' : 'hover:bg-slate-200/60 dark:hover:bg-[#35373c]'}">
            ${avatarBoxHtml(meta, 'w-[46px] h-[46px] rounded-full text-base')}
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <div class="font-semibold text-[14px] leading-snug min-w-0 flex items-center gap-1.5"><span class="truncate min-w-0">${escapeHtml(meta.title)}</span>${renderBadges(meta.badges, true)}${mutedBadge}${typeTag}</div>
                <span class="text-[11px] ${unread > 0 ? 'hg-accent-text font-bold' : 'text-[#938f99]'} flex-shrink-0">${time}</span>
              </div>
              <div class="flex items-center justify-between gap-2 mt-0.5">
                <div class="text-[12px] leading-snug text-[#938f99] truncate flex-1">${previewHtml}</div>
                <div class="flex items-center gap-1 flex-shrink-0">
                  ${unreadBadgeHtml}
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');

      if (q) {
        const foundPublicChats = Object.values(chatsMap).filter(c =>
          (c.type === 'group' || c.type === 'channel') &&
          c.isPublic &&
          !isChatMember(c) &&
          (c.title.toLowerCase().includes(q) || (c.handle && ('@' + c.handle).toLowerCase().includes(q)))
        );
        if (foundPublicChats.length) {
          html += `<div class="px-2 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider hg-accent-text">Публичные чаты и каналы</div>`;
          html += foundPublicChats.map(c => `
            <div onclick="selectChat('${c.id}')" class="flex items-center justify-between gap-2 p-2.5 rounded-2xl cursor-pointer hover:bg-slate-100 dark:hover:bg-[#2b2930] transition">
              <div class="flex items-center gap-2.5 min-w-0">
                ${avatarBoxHtml(c, 'w-10 h-10 rounded-xl text-xs')}
                <div class="min-w-0">
                  <div class="font-semibold text-sm truncate flex items-center gap-1">${escapeHtml(c.title)}${renderBadges(c.badges, true)}</div>
                  <div class="text-[11px] text-slate-500 dark:text-[#8d887c] truncate">${c.type === 'channel' ? 'Канал' : 'Группа'}${c.handle ? ' • @' + escapeHtml(c.handle) : ''}</div>
                </div>
              </div>
              <button onclick="event.stopPropagation(); joinChatById('${c.id}')" class="px-2.5 py-1 rounded-lg hg-accent-bg text-white text-[11px] font-bold flex-shrink-0">${c.type === 'channel' ? 'Подписаться' : 'Вступить'}</button>
            </div>
          `).join('');
        }

        const foundUsers = Object.values(usersMap).filter(u =>
          u.id !== currentUserId &&
          (u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q))
        );
        if (foundUsers.length) {
          html += `<div class="px-2 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider hg-accent-text">Пользователи (написать в ЛС)</div>`;
          html += foundUsers.map(u => `
            <div onclick="startDm('${u.id}')" class="flex items-center gap-3 p-2.5 rounded-2xl cursor-pointer hover:bg-slate-100 dark:hover:bg-[#2b2930] transition">
              ${avatarBoxHtml(u, 'w-10 h-10 rounded-xl text-xs')}
              <div class="min-w-0 flex-1">
                <div class="font-semibold text-sm truncate flex items-center gap-1">${escapeHtml(u.displayName)}${renderBadges(u.badges, true)}</div>
                <div class="text-xs hg-accent-text">${escapeHtml(u.username)}</div>
              </div>
            </div>
          `).join('');
        }
      }

      setHtmlIfChanged(container, html || `<div class="text-center py-8 text-xs text-slate-400">Ничего не найдено</div>`);
    };

    window.openFeedView = function() {
      notifyTyping(false);
      isFeedOpen = true;
      document.getElementById('emptyChatState')?.classList.add('hidden');
      document.getElementById('activeChatContainer')?.classList.add('hidden');
      const feedEl = document.getElementById('feedContainer');
      if (feedEl) {
        feedEl.classList.remove('hidden');
        feedEl.classList.add('flex');
      }
      if (window.innerWidth < 768) {
        document.getElementById('leftSidebar').classList.add('hidden');
        document.getElementById('chatArea').classList.remove('hidden');
        document.getElementById('chatArea').classList.add('flex');
      }
      renderFeedView();
      if (window.dcUpdateRailActive) window.dcUpdateRailActive();
    };

    window.setFeedFilter = function(filter) {
      feedFilter = filter;
      const l=document.getElementById('feedPostsList'); if(l){l.textContent=''; l.__hgEmptyStateHtml=undefined; __domHtmlCache.delete(l);}
      renderFeedView();
    };

    window.updateFeedCharCount = function() {
      const inp = document.getElementById('feedPostInput');
      const cnt = document.getElementById('feedCharCounter');
      if (inp && cnt) cnt.textContent = `${inp.value.length} / 500`;
    };

    window.triggerFeedImageSelect = function() {
      const inp = document.getElementById('feedImageInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.handleFeedImageSelect = async function(e) {
      const file = e.target?.files?.[0];
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        showToast('Выберите изображение', 'error');
        return;
      }
      try {
        feedPendingImage = await compressChatImage(file);
        const wrap = document.getElementById('feedImagePreviewWrap');
        const img = document.getElementById('feedImagePreview');
        if (img) img.src = feedPendingImage;
        if (wrap) wrap.classList.remove('hidden');
      } catch (err) {
        showToast('Не удалось обработать фото', 'error');
      }
    };

    window.clearFeedPostImage = function() {
      feedPendingImage = '';
      const wrap = document.getElementById('feedImagePreviewWrap');
      const img = document.getElementById('feedImagePreview');
      if (img) img.src = '';
      if (wrap) wrap.classList.add('hidden');
    };

    window.publishFeedPost = async function() {
      if (!currentUserId) return;
      const cur = getCurrentUser();
      if (cur?.banned) {
        showToast('Ваш аккаунт заблокирован', 'error');
        return;
      }
      const inp = document.getElementById('feedPostInput');
      const text = (inp?.value || '').trim();
      if (!text && !feedPendingImage && !window.__hgPendingFeedPoll) {
        showToast('Напишите текст или добавьте фото', 'error');
        return;
      }
      const topicVal = (document.getElementById('feedTopicSelect')?.value || 'Общее').trim();
      const rawTags = (document.getElementById('feedHashtagsInput')?.value || '').trim();
      const parsedTags = Array.from(new Set(
        rawTags
          .split(/[\s,;]+/)
          .map(t => t.trim().replace(/^#+/, '').toLowerCase())
          .filter(Boolean)
      )).slice(0, 8);

      const id = 'post_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const postObj = {
        id,
        authorId: currentUserId,
        channelId: document.getElementById('hgPostAs')?.value || '',
        topic: topicVal,
        hashtags: parsedTags,
        text: applyEmoticons(text),
        imageUrl: feedPendingImage || '',
        likes: [],
        comments: [],
        ...(window.__hgPendingFeedPoll ? { poll: window.__hgPendingFeedPoll } : {}),
        timestamp: Date.now()
      };
      if (inp) inp.value = '';
      const tagsInp = document.getElementById('feedHashtagsInput');
      if (tagsInp) tagsInp.value = '';
      updateFeedCharCount();
      clearFeedPostImage();
      window.__hgPendingFeedPoll = null;
      document.getElementById('hgFeedPollPending')?.remove();
      await dbSet('hg_posts', id, postObj);
      playSound('send');
      showToast('Пост опубликован!', 'success');
    };

    window.togglePostLike = async function(postId, button) {
      const post = postsList.find(p => String(p.id) === String(postId));
      if (!post || !currentUserId) return;
      const likes = Array.isArray(post.likes) ? [...post.likes] : [];
      const idx = likes.indexOf(currentUserId);
      if (idx > -1) likes.splice(idx, 1);
      else likes.push(currentUserId);
      post.likes = likes;
      const liked = likes.includes(currentUserId);
      if (window.triggerFeedLikeAnim && button && !liked) {
        window.triggerFeedLikeAnim(button, true);
      } else if (window.triggerFeedLikeAnim && button && liked) {
        window.triggerFeedLikeAnim(button, false);
      }
      const buttons = new Set();
      if (button && button.matches?.('[data-like-post]')) buttons.add(button);
      document.querySelectorAll('[data-like-post]').forEach(el => {
        if (String(el.getAttribute('data-like-post')) === String(postId)) buttons.add(el);
      });
      buttons.forEach(el => {
        el.classList.toggle('is-liked', liked);
        el.classList.toggle('text-rose-500', liked);
        el.setAttribute('aria-pressed', String(liked));
        const heart = el.querySelector('.hg-like-heart');
        if (heart) heart.setAttribute('fill', liked ? 'currentColor' : 'none');
        const count = el.querySelector('.hg-like-count');
        if (count) count.textContent = String(likes.length);
      });
      try {
        await dbUpdate('hg_posts', postId, { likes });
      } catch (error) {
        console.warn('[HGFeed] like save failed:', error);
        showToast('Не удалось сохранить отметку «Нравится». Проверьте соединение.', 'error');
      }
    };

    window.togglePostComments = function(postId) {
      window.openPostCommentsModal(postId);
    };

    window.closePostComments = function() {
      activePostCommentsId = null;
      window.__hgPendingCommentImage = '';
      document.getElementById('hgPostCommentsModal')?.remove();
      const feedHeader = document.getElementById('feedHeader');
      const feedScrollArea = document.getElementById('feedScrollArea');
      if (feedHeader) feedHeader.classList.remove('hg-feed-view-hidden');
      if (feedScrollArea) feedScrollArea.classList.remove('hg-feed-view-hidden');
      document.getElementById('feedContainer')?.classList.remove('hg-comments-screen-active');
      document.body.classList.remove('hg-comments-open');
      document.removeEventListener('keydown', hgCommentsEscapeHandler);
    };
    function hgCommentsEscapeHandler(event) { if (event.key === 'Escape') window.closePostComments(); }

    (()=>{
  const E=escapeHtml, num=n=>n>=1000?(n/1000).toFixed(1).replace('.0','')+'K':n;
  const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c;
  const likesOf=a=>a.reduce((s,p)=>s+(p.likes||[]).length,0);
  const since=t=>t&&!isNaN(new Date(t))?new Date(t).toLocaleDateString('ru-RU',{month:'long',year:'numeric'}):'';
  const stats=list=>`<div class="pf-stats">${list.map(([n,a,b,c])=>`<div><b>${num(n)}</b><small>${plural(n,a,b,c)}</small></div>`).join('')}</div>`;
  const latest=posts=>{const p=[...posts].sort((x,y)=>y.timestamp-x.timestamp)[0]; if(!p) return '';
    return `<button type="button" class="pf-last" data-a="post" data-id="${E(String(p.id))}"><small>Последний пост, ${formatPostRelativeTime(p.timestamp)}</small><span>${E(String(p.text||'Фото').slice(0,140))}</span><small>♥ ${(p.likes||[]).length} · комментариев: ${(p.comments||[]).length}</small></button>`;};
  const copy=url=>navigator.clipboard?.writeText(url).then(()=>showToast('Ссылка скопирована','success')).catch(()=>showToast('Не удалось скопировать','error'));
  const onKey=e=>{if(e.key==='Escape'){e.stopImmediatePropagation(); shut();}};
  const shut=()=>{document.getElementById('hgCard')?.remove(); document.removeEventListener('keydown',onKey,true);};
  const show=(html,acts)=>{shut(); const o=document.createElement('div'); o.id='hgCard';
    o.innerHTML=`<div class="pf" role="dialog" aria-modal="true"><div class="pf-cover"></div><button type="button" class="pf-x" data-a="x" aria-label="Закрыть"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}</div>`;
    o.onclick=e=>{const el=e.target.closest('[data-a]'); if(e.target===o||el?.dataset.a==='x') return shut(); if(!el) return;
      if(el.dataset.a==='post'){const f=document.getElementById('feedContainer'); if(f?.offsetParent){shut(); window.openPostCommentsModal(el.dataset.id);}} else acts[el.dataset.a]?.();};
    document.body.append(o); document.addEventListener('keydown',onKey,true);};
  const leaveFeed=()=>{shut(); window.closePostComments();};
  window.hgUserCard=id=>{const u=usersMap[id]; if(!u) return;
    const posts=postsList.filter(p=>p.authorId===id&&!p.channelId), handle=String(u.username||'').replace(/^@/,''), me=id===currentUserId, d=since(u.createdAt);
    show(`<div class="pf-av">${avatarBoxHtml(u,'w-20 h-20 rounded-full text-xl')}</div><div class="pf-body">
      <h3>${E(u.displayName||handle||'Пользователь')} ${renderBadges(u.badges,true)}</h3><p class="pf-sub">${handle?'@'+E(handle):''}${me?' · это вы':''}</p>
      ${u.bio?`<p class="pf-about">${E(u.bio)}</p>`:''}${stats([[posts.length,'пост','поста','постов'],[likesOf(posts),'лайк','лайка','лайков']])}
      ${d?`<p class="pf-sub">В HYPERMES с: ${d}</p>`:''}${latest(posts)}
      <div class="pf-acts">${me?'':'<button type="button" class="pf-main" data-a="dm">Написать</button>'}<button type="button" data-a="open">Профиль</button>${handle?'<button type="button" class="pf-icon" data-a="link" aria-label="Скопировать ссылку">🔗</button>':''}</div></div>`,
    {dm:()=>{leaveFeed(); window.startDm(id);},open:()=>{leaveFeed(); window.openUserProfile(id);},link:()=>copy(HG_SITE_BASE+'/@'+encodeURIComponent(handle))});};
  window.hgChannelProfile=id=>{const c=chatsMap[id]; if(!c) return;
    const mem=Array.isArray(c.members)?c.members:[], mine=c.ownerId===currentUserId, sub=mine||mem.includes(currentUserId), owner=usersMap[c.ownerId], posts=postsList.filter(p=>p.channelId===id);
    const img=c.avatarUrl&&/^(data:image\/|https?:\/\/)/i.test(c.avatarUrl), d=since(c.createdAt);
    show(`<div class="pf-av">${img?`<img src="${E(c.avatarUrl)}" alt="">`:`<span>${E(String(c.initials||c.title||'К').slice(0,2))}</span>`}</div><div class="pf-body">
      <h3>${E(c.title||'Канал')}</h3><p class="pf-sub">${c.isPublic?'Публичный канал':'Канал'}${d?' · с '+d:''}</p>
      ${c.description?`<p class="pf-about">${E(c.description)}</p>`:''}${stats([[mem.length,'подписчик','подписчика','подписчиков'],[posts.length,'пост в ленте','поста в ленте','постов в ленте'],[likesOf(posts),'лайк','лайка','лайков']])}
      ${owner?`<button type="button" class="pf-owner" data-a="owner">${avatarBoxHtml(owner,'w-8 h-8 rounded-full text-xs')}<span><small>Владелец</small>${E(owner.displayName||owner.username||'')}</span><i>›</i></button>`:''}${latest(posts)}
      <div class="pf-acts">${mine?'':`<button type="button" class="${sub?'':'pf-main'}" data-a="sub">${sub?'Вы подписаны ✓':'Подписаться'}</button>`}<button type="button" class="${sub?'pf-main':''}" data-a="open">Открыть канал</button></div></div>`,
    {owner:()=>window.hgUserCard(c.ownerId),open:()=>{leaveFeed(); window.selectChat(id);},
     sub:async()=>{shut(); try{await (sub?window.leaveChat:window.joinChatById)(id);}catch(e){showToast('Не удалось изменить подписку','error');} setTimeout(()=>window.hgChannelProfile(id),900);}});};
})();

    window.openPostCommentsModal = function(postId) {
  const find=()=>postsList.find(p=>String(p.id)===String(postId)), box=document.getElementById('feedContainer'), post=find();
  if(!post||!box) return;
  window.closePostComments(); activePostCommentsId=postId;
  const E=escapeHtml, U=id=>usersMap[id]||{id,displayName:'Пользователь',initials:'?',avatarColor:'bg-slate-600',badges:{}};
  const list=p=>Array.isArray(p.comments)?p.comments:[], name=u=>u.displayName||u.username||'Пользователь';
  const P={like:'<path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0112 7a4.5 4.5 0 018 2.5C20 15.3 12 20 12 20z"/>',talk:'<path d="M21 11.5a8.4 8.4 0 01-12 7.6L3 21l1.9-5.7A8.4 8.4 0 1121 11.5z"/>',share:'<path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/>',eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',clip:'<path d="M21 11l-9 9a6 6 0 01-8.5-8.5l9-9a4 4 0 015.7 5.7l-9 9a2 2 0 01-2.9-2.9L14.6 6"/>',send:'<path d="M12 19V5M5 12l7-7 7 7"/>',back:'<path d="M19 12H5M11 18l-6-6 6-6"/>'};
  const I=n=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none">${P[n]}</svg>`;
  let reply=null, busy=false, seen='', sort='top', pop=null;
  const open=new Set(), shown=new Set(), a=U(post.authorId), m=document.createElement('div'); m.id='hgPostCommentsModal';
  const time=t=>t?formatPostRelativeTime(t):'';
  m.innerHTML=`<div class="tc-col"><header class="tc-head"><button type="button" data-act="close" aria-label="Назад">${I('back')}</button><b>Обсуждение</b></header>
  <div class="tc-scroll"><article class="tc-post"><div class="tc-author" data-act="user" data-u="${E(String(a.id))}">${avatarBoxHtml(a,'w-10 h-10 rounded-full text-xs')}<div><b>${E(name(a))}</b><small>${time(post.timestamp)}</small></div></div>
  ${post.text?`<div class="tc-ptext">${formatMessageBodyHtml(post.text)}</div>`:''}${post.imageUrl?`<img class="tc-img" data-act="zoom" src="${E(post.imageUrl)}" alt="">`:''}
  <div class="tc-bar"><button type="button" data-act="plike" aria-label="Нравится"></button><button type="button" data-act="focus" aria-label="Комментировать">${I('talk')}<i class="tc-n"></i></button><button type="button" data-act="share">${I('share')}<i>Поделиться</i></button><span></span></div></article>
  <nav class="tc-sort">${[['top','Популярные'],['new','Новые'],['old','Старые']].map(s=>`<button type="button" data-act="sort" data-s="${s[0]}">${s[1]}</button>`).join('')}</nav><div class="tc-list"></div></div>
  <div class="tc-compose"><div class="tc-reply" hidden><span></span><button type="button" data-act="noreply" aria-label="Отменить ответ"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="tc-pre" hidden><img alt=""><button type="button" data-act="nophoto" aria-label="Убрать фото"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="tc-row"><input type="file" accept="image/*" hidden><button type="button" data-act="photo" aria-label="Фото">${I('clip')}</button><textarea rows="1" maxlength="1000" placeholder="Ваш комментарий"></textarea><button type="button" data-act="send" class="tc-send" aria-label="Отправить">${I('send')}</button></div></div></div>`;
  const q=s=>m.querySelector(s), inp=q('textarea'), file=q('input');
  const item=(c,child,p)=>{const u=U(c.authorId), likes=c.likes||[], id=String(c.id), fresh=!shown.has(id); shown.add(id);
    const del=c.authorId===currentUserId||p.authorId===currentUserId||isAdmin();
    return `<div class="tc-item${child?' tc-child':''}${fresh?' tc-new':''}" data-id="${E(id)}"><span data-act="user" data-u="${E(String(u.id))}">${avatarBoxHtml(u,(child?'w-7 h-7':'w-9 h-9')+' rounded-full text-xs')}</span><div class="tc-main">
    <div class="tc-meta"><b data-act="user" data-u="${E(String(u.id))}">${E(name(u))}</b>${c.authorId===p.authorId?'<em>автор</em>':''}<small>${time(c.timestamp)}</small></div>
    <div class="tc-text">${c.replyToName?`<a>@${E(c.replyToName)}</a> `:''}${c.text?formatMessageBodyHtml(c.text):''}</div>${c.imageUrl?`<img class="tc-img" data-act="zoom" src="${E(c.imageUrl)}" alt="">`:''}
    <div class="tc-foot"><button type="button" data-act="like" aria-label="Нравится" class="${likes.includes(currentUserId)?'on':''}${pop===id?' pop':''}">${I('like')}${likes.length||''}</button><button type="button" data-act="reply">Ответить</button>${del?'<button type="button" data-act="del" class="tc-del">Удалить</button>':''}</div></div></div>`;};
  const paint=()=>{const p=find(); if(!p) return window.closePostComments();
    const all=list(p), likes=p.likes||[], lb=q('[data-act=plike]'); seen=JSON.stringify([all,likes]);
    lb.className=likes.includes(currentUserId)?'on':''; lb.innerHTML=I('like')+'<i>'+likes.length+'</i>'; q('.tc-n').textContent=all.length; q('.tc-bar span').innerHTML=I('eye')+(p.views||[]).length;
    m.querySelectorAll('[data-s]').forEach(b=>b.classList.toggle('sel',b.dataset.s===sort));
    const ids=new Set(all.map(c=>String(c.id))), root=c=>!c.replyToId||!ids.has(String(c.replyToId)), n=c=>(c.likes||[]).length;
    const roots=all.filter(root).sort((x,y)=>sort==='new'?y.timestamp-x.timestamp:sort==='old'?x.timestamp-y.timestamp:n(y)-n(x)||x.timestamp-y.timestamp);
    q('.tc-list').innerHTML=roots.map(c=>{const id=String(c.id), kids=all.filter(r=>!root(r)&&String(r.replyToId)===id), cut=kids.length>2&&!open.has(id);
      return '<section class="tc-group">'+item(c,false,p)+(cut?kids.slice(-1):kids).map(r=>item(r,true,p)).join('')+(cut?`<button type="button" class="tc-more" data-act="more" data-r="${E(id)}">Показать ещё ответы: ${kids.length-1}</button>`:'')+'</section>';}).join('')
      ||`<div class="tc-empty">${I('talk')}<b>Здесь пока тихо</b><span>Начните обсуждение первым</span></div>`; pop=null;};
  const photo=()=>{const s=window.__hgPendingCommentImage; q('.tc-pre').hidden=!s; if(s) q('.tc-pre img').src=s; ready();};
  const ready=()=>q('.tc-send').classList.toggle('go',!!(inp.value.trim()||window.__hgPendingCommentImage));
  const setReply=c=>{reply=c; q('.tc-reply').hidden=!c; if(c){q('.tc-reply span').textContent='Ответ для '+name(U(c.authorId)); inp.focus();}};
  const save=async comments=>{const p=find(); if(!p) return; p.comments=comments; paint(); await dbUpdate('hg_posts',postId,{comments});};
  const like=c=>{if(!currentUserId) return; const l=c.likes||[]; pop=String(c.id); save(list(find()).map(x=>x===c?{...c,likes:l.includes(currentUserId)?l.filter(i=>i!==currentUserId):[...l,currentUserId]}:x));};
  const send=async()=>{const p=find(), text=inp.value.trim(), imageUrl=window.__hgPendingCommentImage||'';
    if(busy||!p||!currentUserId||(!text&&!imageUrl)) return;
    if(getCurrentUser()?.banned) return showToast('Ваш аккаунт заблокирован','error');
    busy=true; const c={id:'cmt_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),authorId:currentUserId,text:applyEmoticons(text),imageUrl,likes:[],timestamp:Date.now()};
    if(reply){c.replyToId=reply.replyToId||reply.id; c.replyToName=name(U(reply.authorId)); open.add(String(c.replyToId));}
    try{await save([...list(p),c]); inp.value=''; inp.style.height=''; window.__hgPendingCommentImage=''; photo(); setReply(null); q(`[data-id="${c.id}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});}
    catch(e){showToast('Не удалось отправить','error');} finally{busy=false;}};
  const card=id=>{const u=U(id), o=document.createElement('div'); o.id='hgUser'; o.className='hgch';
    o.innerHTML=`<div class="hgch-box"><button type="button" class="hgch-x" aria-label="Закрыть"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="hgch-ban"></div><div class="hgch-av" style="display:inline-block">${avatarBoxHtml(u,'w-20 h-20 rounded-full text-xl')}</div><div class="hgch-t"><b>${E(name(u))}</b></div><div class="hgch-s">${u.username?'@'+E(String(u.username).replace(/^@/,'')):''}</div>${u.bio?`<p class="hgch-d">${E(u.bio)}</p>`:''}<div class="hgch-b"><button type="button" class="hgch-main">Открыть профиль</button></div></div>`;
    o.onclick=e=>{if(e.target===o||e.target.closest('.hgch-x')) o.remove(); else if(e.target.closest('.hgch-main')){o.remove(); window.closePostComments(); openUserProfile(id);}};
    document.body.append(o);};
  m.onclick=e=>{const el=e.target.closest('[data-act]'); if(!el) return;
    const act=el.dataset.act, p=find(), id=el.closest('[data-id]')?.dataset.id, c=p&&list(p).find(x=>String(x.id)===id);
    if(act==='close') window.closePostComments();
    else if(act==='send') send();
    else if(act==='photo') file.click();
    else if(act==='focus') inp.focus();
    else if(act==='nophoto'){window.__hgPendingCommentImage='';photo();}
    else if(act==='noreply') setReply(null);
    else if(act==='sort'){sort=el.dataset.s; shown.clear(); paint();}
    else if(act==='more'){open.add(el.dataset.r); paint();}
    else if(act==='user') window.hgUserCard(el.dataset.u);
    else if(act==='zoom') window.open(el.src,'_blank');
    else if(act==='plike'){if(!p||!currentUserId) return; const l=p.likes||[]; p.likes=l.includes(currentUserId)?l.filter(i=>i!==currentUserId):[...l,currentUserId]; paint(); q('[data-act=plike]').classList.add('pop'); dbUpdate('hg_posts',postId,{likes:p.likes});}
    else if(act==='share'){const url=HG_SITE_BASE+'/?post='+encodeURIComponent(postId); if(navigator.share) navigator.share({url}).catch(()=>{}); else navigator.clipboard?.writeText(url).then(()=>showToast('Ссылка скопирована','success')).catch(()=>showToast('Не удалось скопировать','error'));}
    else if(!c) return;
    else if(act==='reply') setReply(c);
    else if(act==='like') like(c);
    else if(act==='del'&&(c.authorId===currentUserId||p.authorId===currentUserId||isAdmin())) save(list(p).filter(x=>x!==c));};
  m.ondblclick=e=>{const id=e.target.closest('.tc-text')?.closest('[data-id]')?.dataset.id, c=id&&list(find()).find(x=>String(x.id)===id); if(c&&!(c.likes||[]).includes(currentUserId)) like(c);};
  inp.oninput=()=>{inp.style.height='auto';inp.style.height=Math.min(inp.scrollHeight,120)+'px';ready();};
  inp.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();send();}};
  file.onchange=async()=>{const f=file.files[0]; file.value=''; if(!f||!f.type.startsWith('image/')) return;
    try{const d=await compressChatImage(f); if(d.length>950000) throw 0; window.__hgPendingCommentImage=d; photo();}catch(e){showToast('Не удалось обработать фото','error');}};
  ['feedHeader','feedScrollArea'].forEach(i=>document.getElementById(i)?.classList.add('hg-feed-view-hidden'));
  box.classList.add('hg-comments-screen-active'); document.body.classList.add('hg-comments-open');
  box.appendChild(m); paint(); photo(); document.addEventListener('keydown',hgCommentsEscapeHandler);
  const timer=setInterval(()=>{if(!m.isConnected) return clearInterval(timer); const p=find(); if(!p||JSON.stringify([list(p),p.likes||[]])!==seen) paint();},1500);
};

window.deleteFeedPost = async function(postId) {
      const post = postsList.find(p => p.id === postId);
      if (!post) return;
      if (post.authorId !== currentUserId && !isAdmin()) return;
      await dbDelete('hg_posts', postId);
      showToast('Пост удалён');
    };

    window.createFeedPoll = async function() {
      const question = (await window.hgM3Prompt({ title: 'Новый опрос', desc: 'Вопрос для опроса' }) || '').trim();
      if (!question) return;
      const raw = await window.hgM3Prompt({ title: 'Варианты ответа', desc: 'Через точку с запятой, от 2 до 6', defaultValue: 'Да;Нет' });
      if (raw == null) return;
      const options = [...new Set(raw.split(';').map(x => x.trim()).filter(Boolean))].slice(0, 6);
      if (options.length < 2) { showToast('Добавьте минимум два варианта', 'error'); return; }
      const input = document.getElementById('feedPostInput');
      input?.focus();
      window.__hgPendingFeedPoll = { question: question.slice(0, 180), options: options.map(x => x.slice(0, 90)), votes: {} };
      const state = document.getElementById('hgFeedPollPending');
      if (state) state.textContent = 'Опрос готов: ' + question;
      else if (input) { const n=document.createElement('div'); n.id='hgFeedPollPending'; n.className='text-xs hg-accent-text font-semibold'; n.textContent='Опрос готов: '+question; input.after(n); }
      showToast('Опрос будет добавлен к публикации', 'success');
    };
    window.voteFeedPoll = async function(postId, optionIndex) {
      const post = postsList.find(p => p.id === postId);
      if (!post || !post.poll || !Array.isArray(post.poll.options) || optionIndex < 0 || optionIndex >= post.poll.options.length) return;
      if (!currentUserId) { showToast('Войдите, чтобы голосовать', 'error'); return; }
      const before = post.poll;
      post.poll = { ...before, votes: { ...(before.votes || {}), [currentUserId]: optionIndex } };
      renderFeedView();
      try { await dbUpdate('hg_posts', postId, { poll: post.poll }); }
      catch (e) { post.poll = before; renderFeedView(); showToast('Голос не сохранён: ' + ((e && e.message) || 'ошибка сервера'), 'error'); }
    };

    window.onFeedSearchInput = function(val) {
      window.__hgFeedSearchQuery = val || '';
      renderFeedView();
    };

    window.setFeedSearchFilter = function(q) {
      const inp = document.getElementById('feedSearchInput');
      if (inp) inp.value = q || '';
      window.__hgFeedSearchQuery = q || '';
      renderFeedView();
    };

    try { Object.defineProperty(window, '__hgPostsRef', { get: () => postsList, set: () => {}, configurable: true }); } catch (e) {}
    window.renderIfLoggedIn = () => renderIfLoggedIn();
    try { Object.defineProperty(window, "__hgMessagesRef", { get: () => messagesList, configurable: true }); } catch (_) { window.__hgMessagesRef = messagesList; }

    window.shareFeedPost = function(postId) {
      const post = postsList.find(p => p.id === postId);
      if (!post) return;
      const author = usersMap[post.authorId]?.displayName || post.authorId;
      const copyStr = `${author}: ${post.text || '[Фото]'}`;
      navigator.clipboard?.writeText(copyStr)
        .then(() => showToast('Текст поста скопирован', 'success'))
        .catch(() => showToast('Скопировано'));
    };

    function formatPostRelativeTime(ts) {
      if (!ts) return '';
      const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 60) return 'только что';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin} мин.`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr} ч.`;
      return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ' • ' + formatTime(ts);
    }

        /* ===== HG FEED V2: новая карточка поста, просмотры, «Поделиться», жалобы ===== */
    const HG_SITE_BASE = 'https://hypermes.space';
    const hgSvg = {
      like: '<path d="M12 20.4s-8-4.7-8-10.6A4.6 4.6 0 0112 7.5a4.6 4.6 0 018 2.3c0 5.9-8 10.6-8 10.6z"/>',
      comment: '<path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4 3.5V17H5a2 2 0 01-2-2V7a2 2 0 012-2z"/>',
      share: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5"/>',
      eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
      more: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
      flag: '<path d="M5 21V4M5 4h11l-1.6 3.5L16 11H5"/>',
      trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12.5a1 1 0 00.9.9h7.6a1 1 0 00.9-.9L17.5 7M10 11v6M14 11v6"/>',
      pin: '<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>',
      user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.5-5.4 7-5.4s6.2 1.8 7 5.4"/>',
      send: '<path d="M4 12l16-8-6 16-2.5-6.5L4 12z"/>',
      close: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    function hgIco(name, cls) {
      return `<svg class="${cls || 'w-[18px] h-[18px]'}" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${hgSvg[name] || ''}</svg>`;
    }
    function hgCompactNum(n) {
      n = Number(n) || 0;
      if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.0', '') + 'M';
      if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.0', '') + 'K';
      return String(n);
    }

    function hgPostCardHtml(post, author) {
      const likes = Array.isArray(post.likes) ? post.likes : [];
      const isLiked = likes.includes(currentUserId);
      const comments = Array.isArray(post.comments) ? post.comments : [];
      const commentsExpanded = openCommentsPosts.has(post.id);
      const views = Array.isArray(post.views) ? post.views.length : 0;
      const longText = String(post.text || '').length > 260 || String(post.text || '').split('\n').length > 6;
      const topics = (post.topic || (Array.isArray(post.hashtags) && post.hashtags.length)) ? `
        <div class="hgx-tags">
          ${post.topic ? `<span data-v="${escapeHtml(post.topic)}" onclick="${window.HGFeed ? 'window.HGFeed.pickTopic(this.dataset.v)' : 'window.setFeedSearchFilter && window.setFeedSearchFilter(this.dataset.v)'}" class="hgx-topic">${escapeHtml(post.topic)}</span>` : ''}
          ${(Array.isArray(post.hashtags) ? post.hashtags : []).map(tag => `<span data-v="${escapeHtml(tag)}" onclick="${window.HGFeed ? 'window.HGFeed.pickTag(this.dataset.v)' : 'window.setFeedSearchFilter && window.setFeedSearchFilter(\'#\'+this.dataset.v)'}" class="hgx-tag">#${escapeHtml(tag)}</span>`).join('')}
        </div>` : '';

      const commentsHtml = !commentsExpanded ? '' : `
        <div class="hgx-cm">
          ${comments.length ? comments.map(c => {
            const cAuthor = usersMap[c.authorId] || { id: c.authorId, displayName: 'Пользователь', initials: '?', avatarColor: 'bg-slate-600', badges: {} };
            const canDelCmt = c.authorId === currentUserId || post.authorId === currentUserId || isAdmin();
            return `
              <div class="hgx-cm-row">
                ${avatarBoxHtml(cAuthor, 'w-8 h-8 rounded-full text-[10px] cursor-pointer flex-shrink-0', `onclick="openUserProfile('${cAuthor.id}')"`)}
                <div class="hgx-main">
                  <div class="hgx-head">
                    <span class="hgx-name" style="font-size:13.5px" onclick="openUserProfile('${cAuthor.id}')"><span class="truncate">${escapeHtml(cAuthor.displayName)}</span>${renderBadges(cAuthor.badges, true)}</span>
                    <span class="hgx-time">${formatPostRelativeTime(c.timestamp)}</span>
                    ${canDelCmt ? `<button type="button" class="hgx-more" style="width:26px;height:26px" title="Удалить комментарий" onclick="deletePostComment('${post.id}','${c.id}')">${hgIco('trash', 'w-4 h-4')}</button>` : ''}
                  </div>
                  <div class="hgx-ctext">${formatMessageBodyHtml(c.text)}</div>
                </div>
              </div>`;
          }).join('') : `<div class="hgx-muted" style="font-size:12.5px;padding:4px 0">Комментариев пока нет. Напишите первый!</div>`}
          <div class="hgx-cm-in">
            <input id="commentInput_${post.id}" type="text" maxlength="250" onkeydown="if(event.key==='Enter'){event.preventDefault();submitPostComment('${post.id}');}" placeholder="Написать комментарий..." />
            <button type="button" title="Отправить" onclick="submitPostComment('${post.id}')">${hgIco('send', 'w-[18px] h-[18px]')}</button>
          </div>
        </div>`;

      return `
        <article class="hgx-post msg-animate" data-post-id="${post.id}">
          <div class="hgx-row">
            <div onclick="openUserProfile('${author.id}')" style="cursor:pointer;flex-shrink:0">${avatarBoxHtml(author, 'w-11 h-11 rounded-full text-xs')}</div>
            <div class="hgx-main">
              <div class="hgx-head">
                <span class="hgx-name" title="${escapeHtml(author.username || '')}" onclick="openUserProfile('${author.id}')"><span class="truncate">${hgNameHtml(author)}</span>${renderBadges(author.badges, true)}${author.customTitle ? `<span class="hgx-chip">${escapeHtml(author.customTitle)}</span>` : ''}</span>
                <span class="hgx-time">${formatPostRelativeTime(post.timestamp)}</span>
                ${post.pinned ? `<span class="hgx-chip">Закреплено</span>` : ''}
                <button type="button" class="hgx-more" title="Ещё" onclick="hgPostMenu('${post.id}', this, event)">${hgIco('more', 'w-5 h-5')}</button>
              </div>
              ${topics}
              ${post.text ? `<div class="hg-ptext hgx-text" ${longText ? 'data-long' : ''}>${formatMessageBodyHtml(post.text)}</div>` : ''}
              ${post.imageUrl ? `<img class="hgx-img" src="${escapeHtml(post.imageUrl)}" alt="" loading="lazy" decoding="async" onclick="openFeedPostMedia('${post.id}')" />` : ''}
              ${post.poll && Array.isArray(post.poll.options) ? `<div class="hg-post-poll"><div class="hg-post-poll-q">${escapeHtml(post.poll.question || 'Опрос')}</div>${post.poll.options.map((opt, oi) => { const votes = post.poll.votes || {}; const total = Object.keys(votes).length; const count = Object.values(votes).filter(v => Number(v) === oi).length; const selected = String(votes[currentUserId]) === String(oi); return `<button type="button" class="hg-post-poll-option ${selected ? 'is-selected' : ''}" onclick="voteFeedPoll('${post.id}',${oi})"><span>${escapeHtml(opt)}</span><span class="hg-post-poll-count">${total ? Math.round(count / total * 100) : 0}% · ${count}</span><i style="width:${total ? count / total * 100 : 0}%"></i></button>`; }).join('')}<div class="hg-post-poll-total">${Object.keys(post.poll.votes || {}).length} голосов</div></div>` : ''}
              <div class="hgx-act">
                <button type="button" data-like-post="${post.id}" onclick="togglePostLike('${post.id}', this)" class="hgx-btn hg-like-btn relative ${isLiked ? 'is-liked text-rose-500' : ''}" title="Нравится">
                  <svg class="hg-like-heart w-[18px] h-[18px]" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${hgSvg.like}</svg>
                  <span class="hg-like-count tabular-nums">${likes.length}</span>
                </button>
                <button type="button" onclick="togglePostComments('${post.id}')" class="hgx-btn ${commentsExpanded ? 'hg-accent-text' : ''}" title="Комментарии">
                  ${hgIco('comment')}<span class="tabular-nums">${comments.length}</span>
                </button>
                <button type="button" onclick="shareFeedPost('${post.id}')" class="hgx-btn" title="Поделиться">${hgIco('share')}</button>
                <span class="hgx-views" title="Просмотры">${hgIco('eye', 'w-[17px] h-[17px]')}<span class="tabular-nums">${hgCompactNum(views)}</span></span>
              </div>
              ${commentsHtml}
            </div>
          </div>
        </article>`;
    }

    /* ---- просмотры: пост засчитывается, когда его видно ≥50% хотя бы 1.2 сек ---- */
    const hgSeenPosts = new Set();
    let hgViewIO = null;
    let hgViewChain = Promise.resolve();
    function hgCountView(id) {
      if (hgSeenPosts.has(id) || document.hidden || !currentUserId) return;
      const p = postsList.find(x => x.id === id);
      if (!p) return;
      hgSeenPosts.add(id);
      if ((Array.isArray(p.views) ? p.views : []).includes(currentUserId)) return;
      hgViewChain = hgViewChain.then(() => {
        const cur = postsList.find(x => x.id === id);
        if (!cur) return;
        const v = Array.isArray(cur.views) ? cur.views : [];
        if (v.includes(currentUserId)) return;
        return dbUpdate('hg_posts', id, { views: [...v, currentUserId] });
      }).catch(() => hgSeenPosts.delete(id));
    }
    function hgObservePostViews() {
      if (!('IntersectionObserver' in window)) return;
      if (!hgViewIO) {
        hgViewIO = new IntersectionObserver(entries => {
          entries.forEach(en => {
            const el = en.target;
            if (en.isIntersecting && en.intersectionRatio >= 0.5) {
              if (!el.__hgT) el.__hgT = setTimeout(() => { el.__hgT = 0; hgCountView(el.dataset.postId); }, 1200);
            } else if (el.__hgT) { clearTimeout(el.__hgT); el.__hgT = 0; }
          });
        }, { threshold: [0, 0.5] });
      }
      document.querySelectorAll('#feedPostsList article[data-post-id]').forEach(el => {
        if (el.__hgObs) return;
        el.__hgObs = 1;
        hgViewIO.observe(el);
      });
    }

    /* ---- «Поделиться» ---- */
    window.shareFeedPost = async function(postId) {
      const post = postsList.find(p => p.id === postId);
      if (!post) return;
      const ch = post.channelId && chatsMap[post.channelId];
      const name = (ch && hgCanPostAs(ch, post.authorId) ? ch.title : usersMap[post.authorId]?.displayName) || 'Hyperchat';
      const snippet = String(post.text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      const url = `${HG_SITE_BASE}/?post=${encodeURIComponent(postId)}`;
      const text = `${name} в Hyperchat${snippet ? ': «' + snippet + (String(post.text).length > 140 ? '…' : '') + '»' : ''}`;
      try {
        if (navigator.share) { await navigator.share({ title: 'Hyperchat', text, url }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(`${text}\n${url}`); showToast('Ссылка на пост скопирована', 'success'); }
      catch (e) { showToast(url); }
    };

    /* ---- меню поста ---- */
    function hgCloseMenus() { document.querySelectorAll('.hgx-menu').forEach(m => m.remove()); }
    document.addEventListener('click', e => { if (!e.target.closest('.hgx-menu') && !e.target.closest('.hgx-more')) hgCloseMenus(); }, true);
    window.addEventListener('scroll', hgCloseMenus, true);

    window.hgPostMenu = function(postId, btn, ev) {
      if (ev) ev.stopPropagation();
      const had = document.querySelector('.hgx-menu[data-for="' + postId + '"]');
      hgCloseMenus();
      if (had) return;
      const post = postsList.find(p => p.id === postId);
      if (!post) return;
      const ch = post.channelId && chatsMap[post.channelId];
      const asChannel = !!(ch && hgCanPostAs(ch, post.authorId));
      const mine = post.authorId === currentUserId;
      const items = [];
      items.push(['share', 'Поделиться', `shareFeedPost('${postId}')`, '']);
      if ((mine || isAdmin()) && typeof window.togglePinFeedPost === 'function') items.push(['pin', post.pinned ? 'Открепить' : 'Закрепить', `togglePinFeedPost('${postId}')`, '']);
      if (!mine) {
        items.push(['flag', 'Пожаловаться на пост', `hgOpenReport('post','${postId}','${postId}')`, 'hgx-dan']);
        if (asChannel) items.push(['flag', 'Пожаловаться на канал', `hgOpenReport('${ch.type === 'group' ? 'group' : 'channel'}','${ch.id}','${postId}')`, 'hgx-dan']);
        else items.push(['user', 'Пожаловаться на автора', `hgOpenReport('user','${post.authorId}','${postId}')`, 'hgx-dan']);
      }
      if (mine || isAdmin()) items.push(['trash', 'Удалить пост', `deleteFeedPost('${postId}')`, 'hgx-dan']);
      const m = document.createElement('div');
      m.className = 'hgx-menu';
      m.dataset.for = postId;
      m.innerHTML = items.map(([ic, label, fn, cls]) => `<button type="button" class="hgx-mi ${cls}" onclick="hgCloseMenus();${fn}">${hgIco(ic, 'w-[18px] h-[18px]')}<span>${label}</span></button>`).join('');
      document.body.appendChild(m);
      const r = btn.getBoundingClientRect();
      const mw = m.offsetWidth, mh = m.offsetHeight;
      let left = Math.min(Math.max(8, r.right - mw), window.innerWidth - mw - 8);
      let top = r.bottom + 4;
      if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
      m.style.left = left + 'px';
      m.style.top = top + 'px';
    };

    /* ---- жалобы ---- */
    const HG_REPORT_REASONS = [
      ['spam', 'Спам или реклама'],
      ['abuse', 'Оскорбления, травля'],
      ['violence', 'Насилие или угрозы'],
      ['adult', 'Контент 18+'],
      ['scam', 'Мошенничество'],
      ['illegal', 'Незаконный контент'],
      ['other', 'Другое']
    ];
    window.hgOpenReport = function(kind, target, postId) {
      hgCloseMenus();
      document.getElementById('hgxReport')?.remove();
      const titles = { post: 'Пожаловаться на пост', user: 'Пожаловаться на пользователя', channel: 'Пожаловаться на канал', group: 'Пожаловаться на группу' };
      const ov = document.createElement('div');
      ov.id = 'hgxReport';
      ov.className = 'hgx-ov';
      ov.innerHTML = `
        <div class="hgx-sheet" role="dialog" aria-modal="true">
          <div class="hgx-sheet-h"><b>${titles[kind] || 'Пожаловаться'}</b><button type="button" class="hgx-more" onclick="document.getElementById('hgxReport').remove()">${hgIco('close', 'w-5 h-5')}</button></div>
          <div class="hgx-muted" style="font-size:12.5px;margin:2px 0 8px">Выберите причину. Жалоба уйдёт модераторам, автор её не увидит.</div>
          <div class="hgx-reasons">
            ${HG_REPORT_REASONS.map(([k, l], i) => `<label class="hgx-reason"><input type="radio" name="hgxReason" value="${k}" ${i === 0 ? 'checked' : ''}><span>${l}</span></label>`).join('')}
          </div>
          <textarea id="hgxReportNote" maxlength="400" rows="2" placeholder="Комментарий (необязательно)"></textarea>
          <div class="hgx-sheet-f">
            <button type="button" class="hgx-sec" onclick="document.getElementById('hgxReport').remove()">Отмена</button>
            <button type="button" class="hgx-pri" id="hgxReportSend">Отправить</button>
          </div>
        </div>`;
      ov.addEventListener('mousedown', e => { if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
      document.getElementById('hgxReportSend').onclick = async function() {
        const reason = (ov.querySelector('input[name="hgxReason"]:checked') || {}).value || 'other';
        const note = (document.getElementById('hgxReportNote').value || '').trim();
        this.disabled = true;
        try {
          if (typeof useCloud === 'undefined' || useCloud) await (typeof apiWrite === 'function' ? apiWrite : apiRequest)({ action: 'report_submit', kind, target, postId: postId || '', reason, note });
          ov.remove();
          showToast('Жалоба отправлена. Спасибо!', 'success');
        } catch (e) {
          this.disabled = false;
          showToast(String((e && e.message) || 'Не удалось отправить жалобу'), 'error');
        }
      };
    };
    window.hgCloseMenus = hgCloseMenus;
    /* ===== /HG FEED V2 ===== */

function hgSyncAdminVisibility() {
      const allowed = isAdmin();
      document.querySelectorAll('button,a').forEach(el => {
        const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (label === 'Админ-панель' || el.id === 'btnHeaderAdmin') { el.hidden = !allowed; el.style.display = allowed ? '' : 'none'; }
      });
    }

function hgHandlePostDeepLink() {
      if (window.__hgPostLinkHandled) return;
      let requestedId = '';
      try { requestedId = new URLSearchParams(window.location.search).get('post') || ''; } catch (_) {}
      if (!requestedId) return;
      const found = postsList.some(p => String(p.id) === String(requestedId));
      if (!found) return; // the post may arrive on a later sync; retry on the next render
      window.__hgPostLinkHandled = true;
      if (feedFilter !== 'all') feedFilter = 'all';
      if (window.__hgFeedSearchQuery) window.__hgFeedSearchQuery = '';
      try { if (window.HGFeed && window.HGFeed.isActive()) window.HGFeed.reset(); } catch (_) {}
      const target = document.querySelector(`#feedPostsList article[data-post-id="${CSS.escape(String(requestedId))}"]`);
      if (!target) {
        window.__hgPostLinkHandled = false;
        setTimeout(() => { try { renderFeedView(); } catch (_) {} }, 80);
        return;
      }
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('hg-post-link-highlight');
        setTimeout(() => target.classList.remove('hg-post-link-highlight'), 2600);
      }, 100);
    }

function hgFeedReconcileKeyed(container, entries, emptyHtml = '') {
      if (!container) return false;
      if (!entries || !entries.length) {
        if (container.__hgFeedEmptyHtml === emptyHtml) return false;
        container.__hgFeedEmptyHtml = emptyHtml;
        container.innerHTML = emptyHtml;
        return true;
      }
      container.__hgFeedEmptyHtml = null;
      const unique = new Map();
      entries.forEach(entry => { if (entry && entry.key) unique.set(String(entry.key), entry); });
      const current = new Map();
      Array.from(container.children).forEach(node => {
        const key = node.getAttribute('data-hg-key');
        if (key) current.set(key, node); else node.remove();
      });
      const keys = new Set(unique.keys());
      current.forEach((node, key) => { if (!keys.has(key)) { node.remove(); current.delete(key); } });
      let cursor = container.firstElementChild;
      for (const [key, entry] of unique) {
        let node = current.get(key);
        if (node) {
          if (node.__hgFeedHtml !== entry.html) {
            const tpl = document.createElement('template');
            tpl.innerHTML = String(entry.html || '').trim();
            const fresh = tpl.content.firstElementChild;
            if (fresh) {
              Array.from(fresh.attributes).forEach(a => { if (node.getAttribute(a.name) !== a.value) node.setAttribute(a.name, a.value); });
              Array.from(node.attributes).forEach(a => { if (a.name !== 'data-hg-key' && !fresh.hasAttribute(a.name)) node.removeAttribute(a.name); });
              if (window.HGDom && typeof window.HGDom.morph === 'function') window.HGDom.morph(node, fresh.innerHTML);
              else if (node.innerHTML !== fresh.innerHTML) node.innerHTML = fresh.innerHTML;
              node.__hgFeedHtml = entry.html;
            }
          }
          if (node !== cursor) container.insertBefore(node, cursor);
          else cursor = cursor ? cursor.nextElementSibling : null;
        } else {
          const tpl = document.createElement('template');
          tpl.innerHTML = String(entry.html || '').trim();
          node = tpl.content.firstElementChild;
          if (!node) continue;
          node.setAttribute('data-hg-key', key);
          node.__hgFeedHtml = entry.html;
          container.insertBefore(node, cursor);
        }
      }
      return true;
    }

    function renderFeedView() {
      const cur = getCurrentUser();
      if (!cur) return;
      hgResolvePublicProfileRoute();
      hgSyncAdminVisibility();

      applyAvatarEl(document.getElementById('feedComposerAvatar'), cur, 'w-10 h-10 rounded-full flex items-center justify-center font-bold text-white text-sm flex-shrink-0');
      const compName = document.getElementById('feedComposerName');
      if (compName) {
        compName.innerHTML = `<span class="truncate">${escapeHtml(cur.displayName)}</span>${renderBadges(cur.badges, true)}<span class="text-xs font-normal text-slate-400">${escapeHtml(cur.username)}</span>`;
      }

      [['feedTabAll', 'all'], ['feedTabMine', 'mine']].forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = feedFilter === key
          ? 'px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold hg-accent-bg text-white transition'
          : 'px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 dark:text-[#8d887c] hover:bg-slate-100 dark:hover:bg-[#2b2930] transition';
      });

      const fq = (window.__hgFeedSearchQuery || '').trim().toLowerCase();

      const sorted = [...postsList].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      const filtered = sorted.filter(p => {
        if (settings.blockedUsers.includes(p.authorId)) return false;
        const author = usersMap[p.authorId];
        if (feedFilter === 'verified') return !!author?.badges?.verified;
        if (feedFilter === 'mine') return p.authorId === currentUserId;
        return true;
      }).filter(p => {
        return window.HGFeed ? window.HGFeed.match(p) : true;
      }).filter(p => {
        if (!fq) return true;
        const author = usersMap[p.authorId];
        const cleanQ = fq.replace(/^[#@]+/, '');
        const pTopic = String(p.topic || '').toLowerCase();
        const pText = String(p.text || '').toLowerCase();
        const pTags = (Array.isArray(p.hashtags) ? p.hashtags : []).map(t => String(t).toLowerCase());
        const textTags = (pText.match(/#[a-z0-9_а-яё]+/gi) || []).map(t => t.replace(/^#+/, '').toLowerCase());
        const allTags = [...pTags, ...textTags];
        const uHandle = String(author?.username || '').toLowerCase();
        const uName = String(author?.displayName || '').toLowerCase();

        if (fq.startsWith('#')) {
          return allTags.some(t => t.includes(cleanQ)) || pText.includes(fq);
        }
        if (fq.startsWith('@')) {
          return uHandle.includes(fq) || uName.includes(cleanQ);
        }
        return (
          pText.includes(fq) ||
          pTopic.includes(fq) ||
          allTags.some(t => t.includes(cleanQ)) ||
          uHandle.includes(fq) ||
          uName.includes(fq)
        );
      });

      const totalBadge = document.getElementById('feedTotalBadge');
      if (totalBadge) totalBadge.textContent = String(filtered.length);
      try { window.HGFeed && window.HGFeed.refreshBar(); } catch (e) {}

      const listEl = document.getElementById('feedPostsList');
      if (!listEl) return;

      if (!filtered.length) {
        const hgFiltered = (window.HGFeed && window.HGFeed.isActive()) || !!fq;
        hgFeedReconcileKeyed(listEl, [], hgFiltered ? `
          <div class="p-8 rounded-2xl bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#2e2b28] text-center space-y-3">
            <div class="text-sm font-bold">По этим фильтрам ничего не найдено</div>
            <div class="text-xs text-slate-500 dark:text-[#8d887c]">Попробуйте выбрать другие темы или теги.</div>
            <button type="button" onclick="window.HGFeed && window.HGFeed.reset()" class="px-4 py-2 rounded-xl hg-accent-bg text-white text-xs font-bold">Сбросить фильтры</button>
          </div>
        ` : `
          <div class="p-8 rounded-2xl bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#2e2b28] text-center space-y-2">
            <div class="text-sm font-bold">Постов пока нет</div>
            <div class="text-xs text-slate-500 dark:text-[#8d887c]">Станьте первым, кто опубликует запись в ленте!</div>
          </div>
        `);
        return;
      }

      const feedLimit = Math.max(8, Number(window.__hgFeedN) || 8);
      const feedEntries = filtered.slice(0, feedLimit).map(post => {
        const ch = post.channelId && chatsMap[post.channelId];
        const author = ch && hgCanPostAs(ch, post.authorId) ? { id: 'ch:' + ch.id, displayName: ch.title || 'Канал', username: 'канал', initials: (ch.title || 'К').slice(0, 2), avatarUrl: ch.avatarUrl, avatarColor: ch.avatarColor, badges: {} } : usersMap[post.authorId] || {
          id: post.authorId,
          displayName: 'Пользователь',
          username: '@' + (post.authorId || 'user'),
          initials: '?',
          avatarColor: 'bg-slate-600',
          badges: {}
        };
        const likes = Array.isArray(post.likes) ? post.likes : [];
        const isLiked = likes.includes(currentUserId);
        const comments = Array.isArray(post.comments) ? post.comments : [];
        const commentsExpanded = openCommentsPosts.has(post.id);
        const canDelete = post.authorId === currentUserId || isAdmin();

        return { key: String(post.id), html: hgPostCardHtml(post, author) };
      });
      hgFeedReconcileKeyed(listEl, feedEntries);
      hgObservePostViews();
      hgHandlePostDeepLink();
      try { window.HGPerformance?.record('feed-dom', 0, { rendered: listEl.querySelectorAll('article[data-post-id]').length, matched: filtered.length, loaded: Math.min(filtered.length, feedLimit), strategy: 'progressive-page' }); } catch (_) {}
    }

    // Narrow render entrypoint used by progressive feed pagination.
    window.__hgRenderFeedView = renderFeedView;

    window.selectChat = function(chatId) {
      if (document.getElementById('hgPostCommentsModal')) window.closePostComments?.();
      isFeedOpen = false;
      document.getElementById('feedContainer')?.classList.add('hidden');
      if (window.dcUpdateRailActive) window.dcUpdateRailActive();
      if (activeChatId !== chatId) {
        notifyTyping(false);
        if (inChatSearchOpen) toggleChatSearch(false);
        infoPanelMode = 'overview';
      }
      saveCurrentComposerDraft();
      activeChatId = chatId;
      window.__hgChatN = 40;
      saveLastChat();
      syncPushPresenceState();
      cancelReply();
      clearPendingMedia();
      restoreComposerDraft(chatId);
      if (window.innerWidth < 768) {
        document.getElementById('leftSidebar').classList.add('hidden');
        document.getElementById('chatArea').classList.remove('hidden');
        document.getElementById('chatArea').classList.add('flex');
      }
      renderChatList();
      renderActiveChat();
      if (settings.autoFocusInput) {
        const inp = document.getElementById('messageInput');
        if (inp && !document.getElementById('composerControls').classList.contains('hidden')) inp.focus();
      }
    };

    window.mobileBackToList = function() {
      saveCurrentComposerDraft();
      document.getElementById('leftSidebar').classList.remove('hidden');
      document.getElementById('chatArea').classList.add('hidden');
      document.getElementById('chatArea').classList.remove('flex');
      syncPushPresenceState();
    };

    window.startDm = async function(peerId) {
      const pair = [currentUserId, peerId].sort();
      const dmId = `dm_${pair[0]}_${pair[1]}`;
      if (!chatsMap[dmId]) {
        await dbSet('hg_chats', dmId, {
          id: dmId,
          type: 'dm',
          participants: pair,
          createdAt: Date.now()
        });
      }
      document.getElementById('searchInput').value = '';
      selectChat(dmId);
    };

    const animatedMsgIds = new Set();
    let lastRenderedChatId = null;

    function renderActiveChat() {
      if (isFeedOpen) return; // лента открыта: чат не показываем поверх неё
      document.getElementById('feedContainer')?.classList.add('hidden');
      if (currentUserId && activeChatId === getSavedChatId(currentUserId) && !chatsMap[activeChatId]) {
        ensureSavedMessagesChat();
      }
      const chat = chatsMap[activeChatId];
      const emptyEl = document.getElementById('emptyChatState');
      const activeEl = document.getElementById('activeChatContainer');

      if (!chat) {
        emptyEl.classList.remove('hidden');
        activeEl.classList.add('hidden');
        return;
      }

      emptyEl.classList.add('hidden');
      activeEl.classList.remove('hidden');
      activeEl.classList.add('flex');

      const meta = getChatMeta(chat);
      applyAvatarEl(document.getElementById('chatHeaderAvatar'), meta, 'w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white text-sm flex-shrink-0');
      setHtmlIfChanged(document.getElementById('chatHeaderTitle'), `<span class="truncate">${escapeHtml(meta.title)}</span>${renderBadges(meta.badges, false)}`);
      updateActiveChatHeaderStatus();
      const callWrap = document.getElementById('callMenuWrap');
      if (callWrap) {
        const isDmPeer = chat.type === 'dm' && (chat.participants || []).some(id => id !== currentUserId);
        const isGroupCallAllowed = chat.type === 'group';
        callWrap.classList.toggle('hidden', !(isDmPeer || isGroupCallAllowed));
      }

      const perm = canWriteToChat(chat);
      const joinBarEl = document.getElementById('composerJoinBar');
      const joinBtnEl = document.getElementById('btnComposerJoin');
      const restrictEl = document.getElementById('composerRestriction');
      const controlsEl = document.getElementById('composerControls');

      if (!perm.ok && perm.reason === 'NOT_MEMBER') {
        joinBtnEl.textContent = chat.type === 'channel' ? `Подписаться на «${chat.title}»` : `Вступить в «${chat.title}»`;
        joinBarEl.classList.remove('hidden');
        restrictEl.classList.add('hidden');
        controlsEl.classList.add('hidden');
      } else if (!perm.ok) {
        joinBarEl.classList.add('hidden');
        restrictEl.textContent = perm.reason;
        restrictEl.classList.remove('hidden');
        controlsEl.classList.add('hidden');
      } else {
        joinBarEl.classList.add('hidden');
        restrictEl.classList.add('hidden');
        controlsEl.classList.remove('hidden');
      }

      const msgs = messagesList.filter(m => m.chatId === chat.id);
      renderPinnedBanner(chat, msgs);
      const container = document.getElementById('messagesContainer');

      if (!msgs.length) {
        container.innerHTML = `<div class="h-full flex items-center justify-center"><div class="px-4 py-2 rounded-2xl bg-white/80 dark:bg-[#141318]/80 text-xs">Сообщений пока нет. Напишите первым!</div></div>`;
        return;
      }

      const switched = lastRenderedChatId !== chat.id;
      const prevTop = container.scrollTop;
      const keepDistance = container.__hgKeepDistance;
      container.__hgKeepDistance = null;
      const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 150;
      const lastM = msgs[msgs.length - 1];
      const mineNew = !!lastM && lastM.senderId === currentUserId && !animatedMsgIds.has(lastM.id);
      if (switched) { msgs.forEach(m => animatedMsgIds.add(m.id)); lastRenderedChatId = chat.id; }

      const formatDiscordDate = (ts) => {
        if (!ts) return '';
        const d = new Date(ts);
        const now = new Date();
        const isToday = d.toDateString() === now.toDateString();
        const yest = new Date(now); yest.setDate(now.getDate() - 1);
        const isYesterday = d.toDateString() === yest.toDateString();
        const timeStr = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        if (isToday) return `Сегодня в ${timeStr}`;
        if (isYesterday) return `Вчера в ${timeStr}`;
        return `${d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${timeStr}`;
      };

      const formatDayDivider = (ts) => {
        const d = new Date(ts);
        return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
      };

      const nextMsgsHtml = msgs.map((msg, idx) => {
        const isNewMsg = !animatedMsgIds.has(msg.id);
        const isOut = msg.senderId === currentUserId && chat.type !== 'channel';
        const sender = usersMap[msg.senderId] || { id: msg.senderId, displayName: 'Пользователь', initials: '?', avatarColor: 'bg-slate-600', badges: {} };

        const prevMsg = idx > 0 ? msgs[idx - 1] : null;
        const curDateStr = msg.timestamp ? new Date(msg.timestamp).toDateString() : '';
        const prevDateStr = prevMsg?.timestamp ? new Date(prevMsg.timestamp).toDateString() : '';
        const showDateDivider = !!msg.timestamp && curDateStr !== prevDateStr;

        const dateDividerHtml = showDateDivider ? `
          <div data-hg-chat-key="div:${escapeHtml(curDateStr)}" class="flex items-center gap-3 my-4 px-2 select-none">
            <div class="flex-1 h-px bg-slate-300/60 dark:bg-white/10"></div>
            <span class="text-[11px] font-bold text-slate-500 dark:text-[#938f99] whitespace-nowrap">${formatDayDivider(msg.timestamp)}</span>
            <div class="flex-1 h-px bg-slate-300/60 dark:bg-white/10"></div>
          </div>
        ` : '';

        if (!isOut && !msg.callInfo && settings.blockedUsers.includes(msg.senderId)) {
          return `${dateDividerHtml}
            <div id="msg_${msg.id}" class="flex items-center gap-3 px-3 py-1 text-xs text-slate-500 dark:text-[#938f99] italic">
              <span> Сообщение от ${escapeHtml(sender.displayName)} скрыто (в чёрном списке)</span>
            </div>
          `;
        }

        // Discord message grouping: group consecutive messages by same sender within 5 minutes without reply/day break
        const isGrouped = !showDateDivider
          && prevMsg
          && prevMsg.senderId === msg.senderId
          && !msg.replyToId
          && !msg.forwardedFrom
          && ((Number(msg.timestamp) || 0) - (Number(prevMsg.timestamp) || 0)) < 5 * 60 * 1000;

        let replyHtml = '';
        if (msg.replyToId) {
          const orig = msgs.find(m => m.id === msg.replyToId);
          if (orig) {
            const origSender = usersMap[orig.senderId] || { id: orig.senderId, displayName: 'Пользователь', initials: '?', avatarColor: 'bg-slate-600' };
            replyHtml = `
              <div onclick="scrollToMsg('${orig.id}')" class="flex items-center gap-1.5 mb-1 pl-2 text-xs text-slate-500 dark:text-[#b5bac1] cursor-pointer hover:text-slate-900 dark:hover:text-white transition">
                <span class="w-4 h-3 border-l-2 border-t-2 border-slate-400/60 dark:border-[#4e5058] rounded-tl-md inline-block flex-shrink-0 -mb-1"></span>
                ${avatarBoxHtml(origSender, 'w-4 h-4 rounded-full text-[8px] flex-shrink-0')}
                <span class="font-semibold hg-accent-text flex-shrink-0">@${escapeHtml(origSender.displayName)}</span>
                <span class="truncate opacity-85 max-w-[260px] sm:max-w-[420px]">${escapeHtml(getMessagePreviewText(orig))}</span>
              </div>
            `;
          }
        }

        const reactionsHtml = Object.entries(msg.reactions || {}).filter(([, arr]) => arr.length > 0).map(([emoji, arr]) => {
          const mine = arr.includes(currentUserId);
          return `<button onclick="toggleReaction('${msg.id}','${emoji}')" class="px-2 py-0.5 rounded-md text-xs flex items-center gap-1 border transition ${mine ? 'hg-accent-soft hg-accent-border text-slate-900 dark:text-white' : 'bg-slate-200/70 dark:bg-[#211f26] border-transparent hover:border-white/15 text-slate-700 dark:text-[#dbdee1]'}"><span>${emoji}</span><span class="text-[11px] font-bold">${arr.length}</span></button>`;
        }).join('');

        const isRead = isOut ? isMessageRead(msg, chat) : false;
        const receiptHtml = (isOut && settings.showReadReceipts)
          ? (isRead
              ? '<span title="Прочитано" class="inline-block w-3.5 h-1 rounded-full bg-emerald-400 ml-1"></span>'
              : '<span title="Отправлено" class="inline-block w-1.5 h-1.5 rounded-full bg-slate-400/60 ml-1"></span>')
          : '';
        const viewsCount = chat.type === 'channel' ? Math.max(1, Array.isArray(msg.views) ? msg.views.length : 1) : 0;
        const viewsHtml = chat.type === 'channel' ? `<span title="Просмотры" class="inline-flex items-center gap-0.5 text-[11px] text-[#938f99] ml-1.5"> ${viewsCount}</span>` : '';

        const headerName = chat.type === 'channel' ? chat.title : sender.displayName;
        const headerBadges = chat.type === 'channel' ? chat.badges : sender.badges;
        const headerTime = settings.showTimestamps ? formatDiscordDate(msg.timestamp) : '';
        const shortTime = settings.showTimestamps ? formatTime(msg.timestamp) : '';

        // Discord-style floating hover action bar (top right)
        const hoverToolbar = '';

        const bodyHtml = `
          ${msg.forwardedFrom ? `<div class="text-[11px] font-semibold text-slate-400 mb-0.5"> Переслано от ${escapeHtml(msg.forwardedFrom)}</div>` : ''}
          ${(msg.media?.url || msg.fileAttachment?.url) ? (() => {
            window.__hgMediaMap = window.__hgMediaMap || {};
            window.__hgMediaMap[msg.id] = {
              msg,
              url: msg.media?.url || msg.fileAttachment?.url || '',
              type: msg.media?.type || (msg.fileAttachment?.url ? 'file' : 'image'),
              name: msg.media?.name || msg.fileAttachment?.name || (msg.media?.type === 'video' ? 'video.mp4' : 'photo.jpg'),
              caption: msg.text || ''
            };
            return '';
          })() : ''}
          ${msg.media?.type === 'image' && msg.media?.url ? `
            <div class="${msg.text ? 'mb-1.5' : ''} mt-1 relative group/media overflow-hidden rounded-xl inline-block">
              <img src="${escapeHtml(msg.media.url)}" alt="" loading="lazy" onclick="openMsgMediaById('${escapeHtml(msg.id)}')" class="max-w-full sm:max-w-md max-h-80 rounded-xl object-cover cursor-pointer hover:opacity-95 transition" />
              <div class="opacity-100 sm:opacity-0 sm:group-hover/media:opacity-100 transition-opacity absolute top-2 right-2 flex items-center gap-1">
                <button type="button" onclick="event.stopPropagation(); openMsgMediaById('${escapeHtml(msg.id)}')" title="На весь экран" class="w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white text-xs flex items-center justify-center"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 011-1h4M15 4h4a1 1 0 011 1v4M20 15v4a1 1 0 01-1 1h-4M9 20H5a1 1 0 01-1-1v-4"/></svg></button>
                <button type="button" onclick="event.stopPropagation(); downloadMsgMediaById('${escapeHtml(msg.id)}')" title="Скачать фото" class="w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white text-xs flex items-center justify-center"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>
              </div>
            </div>
          ` : ''}
          ${msg.media?.type === 'video' && msg.media?.url ? `
            <div class="${msg.text ? 'mb-1.5' : ''} mt-1 relative overflow-hidden rounded-xl inline-block">
              <video src="${escapeHtml(msg.media.url)}" controls playsinline preload="metadata" class="max-w-full sm:max-w-md max-h-80 rounded-xl bg-black"></video>
              <div class="flex items-center gap-1.5 mt-1.5">
                <button type="button" onclick="event.stopPropagation(); openMsgMediaById('${escapeHtml(msg.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#211f26] hover:bg-slate-300 dark:hover:bg-[#383a40] text-xs font-semibold transition"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 011-1h4M15 4h4a1 1 0 011 1v4M20 15v4a1 1 0 01-1 1h-4M9 20H5a1 1 0 01-1-1v-4"/></svg><span>На весь экран</span></button>
                <button type="button" onclick="event.stopPropagation(); downloadMsgMediaById('${escapeHtml(msg.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#211f26] hover:bg-slate-300 dark:hover:bg-[#383a40] text-xs font-semibold transition"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg><span>Скачать видео</span></button>
              </div>
            </div>
          ` : ''}
          ${msg.voice?.url ? (() => {
            window.__hgVoiceUrls = window.__hgVoiceUrls || {};
            window.__hgVoiceUrls[msg.id] = msg.voice.url;
            const safeId = escapeHtml(msg.id);
            const durSec = Number(msg.voice.durationSec || 1);
            let seed = 0;
            for (let k = 0; k < safeId.length; k++) seed = (seed * 31 + safeId.charCodeAt(k)) >>> 0;
            const barsHtml = Array.from({ length: 28 }, (_, idx) => {
              const h = 24 + (((seed >> (idx % 16)) + idx * 19) % 76);
              return `<span class="hg-tg-bar" style="height:${h}%;animation-delay:${(idx % 6) * 0.08}s"></span>`;
            }).join('');
            return `
              <div id="vcard_${safeId}" class="hg-voice-card">
                <button type="button" data-voice-play onclick="window.__hgPlayVoice(this, '${safeId}')" class="hg-voice-play"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg></button>
                <div class="hg-voice-meta">
                  <div id="vwave_${safeId}" class="hg-tg-wave" onclick="window.__hgSeekVoice && window.__hgSeekVoice(event, '${safeId}')">
                    ${barsHtml}
                  </div>
                  <div class="hg-voice-top">
                    <span>Голосовое</span>
                    <span id="vtime_${safeId}">0:${String(durSec).padStart(2, '0')}</span>
                    <button type="button" onclick="event.stopPropagation(); downloadAnyFile(window.__hgVoiceUrls['${safeId}'], 'voice_${safeId}.webm')" title="Скачать голосовое" class="ml-2 px-1.5 py-0.5 rounded bg-black/20 hover:bg-black/35 text-[10px]"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>
                  </div>
                </div>
              </div>
            `;
          })() : ''}
          ${msg.fileAttachment?.url ? `
            <div onclick="event.stopPropagation(); openMsgMediaById('${escapeHtml(msg.id)}')" class="inline-flex items-center gap-3 p-3 my-1 rounded-xl bg-slate-200/70 dark:bg-[#211f26] hover:bg-slate-300/70 dark:hover:bg-[#35373c] border border-slate-300/50 dark:border-white/5 cursor-pointer transition max-w-sm">
              <span class="w-10 h-10 rounded-lg hg-accent-bg text-white flex items-center justify-center text-base flex-shrink-0"></span>
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-sky-500 dark:text-sky-400 hover:underline truncate">${escapeHtml(msg.fileAttachment.name || 'Документ')}</div>
                <div class="text-[11px] text-slate-500 dark:text-[#938f99]">${escapeHtml(msg.fileAttachment.sizeLabel || 'Документ')} • Нажмите для предпросмотра</div>
              </div>
              <button type="button" onclick="event.stopPropagation(); downloadMsgMediaById('${escapeHtml(msg.id)}')" title="Скачать файл" class="px-2.5 py-1.5 rounded-lg hg-accent-bg text-white text-xs font-bold flex-shrink-0"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>
            </div>
          ` : ''}
          ${msg.sticker ? (
            /^(data:image\/|https?:\/\/)/i.test(msg.sticker)
              ? `<div class="py-1 select-none"><img src="${escapeHtml(msg.sticker)}" alt="Sticker" loading="lazy" onclick="openMediaLightbox('${escapeHtml(msg.sticker)}', '', 'image', 'sticker.gif')" class="max-w-[180px] max-h-[180px] rounded-2xl object-contain cursor-pointer" /></div>`
              : `<div class="text-6xl leading-none py-1.5 select-none">${escapeHtml(msg.sticker)}</div>`
          ) : ''}
          ${msg.codeBlock ? `
            <pre class="p-3 rounded-lg bg-[#141318] text-emerald-300 text-xs font-mono overflow-x-auto custom-scroll my-1 border border-white/10 max-w-2xl"><code>${escapeHtml(msg.codeBlock)}</code></pre>
          ` : ''}
          ${msg.contactCard ? `
            <div onclick="openUserProfile('${escapeHtml(msg.contactCard.id)}')" class="inline-flex items-center gap-3 p-3 my-1 rounded-xl bg-slate-200/70 dark:bg-[#211f26] hover:bg-slate-300/70 dark:hover:bg-[#35373c] border border-slate-300/50 dark:border-white/5 cursor-pointer transition">
              <div class="w-10 h-10 rounded-full hg-accent-bg text-white font-bold flex items-center justify-center text-xs flex-shrink-0">${escapeHtml(msg.contactCard.initials || 'HC')}</div>
              <div class="min-w-0">
                <div class="text-xs font-bold truncate">${escapeHtml(msg.contactCard.displayName || '')}</div>
                <div class="text-[11px] hg-accent-text truncate">${escapeHtml(msg.contactCard.username || '')}</div>
              </div>
            </div>
          ` : ''}
          ${msg.poll ? (() => {
            const votesMap = msg.poll.votes || {};
            const allVoterIds = Object.keys(votesMap);
            const totalVotes = allVoterIds.reduce((acc, k) => acc + (Array.isArray(votesMap[k]) ? votesMap[k].length : 0), 0);
            const myChoice = Array.isArray(votesMap[currentUserId]) ? votesMap[currentUserId] : [];
            return `
              <div class="hg-chat-poll space-y-2 p-3 my-1 rounded-xl bg-slate-200/70 dark:bg-[#211f26] border border-slate-300/50 dark:border-white/5 max-w-sm">
                <div class="text-xs font-bold"> ${escapeHtml(msg.poll.question)}</div>
                <div class="text-[10px] text-slate-500 dark:text-[#938f99]">${msg.poll.multiple ? 'Несколько вариантов' : 'Один вариант'} • Голосов: ${totalVotes}</div>
                <div class="space-y-1.5 pt-0.5">
                  ${(msg.poll.options || []).map((opt, idx) => {
                    const cnt = Object.values(votesMap).filter(arr => Array.isArray(arr) && arr.includes(idx)).length;
                    const pct = totalVotes > 0 ? Math.round((cnt / totalVotes) * 100) : 0;
                    const picked = myChoice.includes(idx);
                    return `
                      <button type="button" onclick="voteInPoll('${msg.id}', ${idx})" class="w-full px-3 py-1.5 rounded-lg text-left text-xs border transition flex items-center justify-between gap-2 ${picked ? 'hg-accent-border hg-accent-soft font-bold' : 'border-slate-300/60 dark:border-white/10 hover:bg-black/10'}">
                        <span class="truncate">${picked ? ' ' : ''}${escapeHtml(opt)}</span>
                        <span class="text-[11px] opacity-85 flex-shrink-0">${cnt} (${pct}%)</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          })() : ''}
          ${msg.text ? `
            <div class="hg-msg-text text-slate-900 dark:text-[#dbdee1] leading-[1.375] whitespace-pre-wrap break-words">${formatMessageBodyHtml(msg.text)}${msg.editedAt ? `<span class="text-[10px] text-slate-400 dark:text-[#938f99] ml-1.5">(изменено)</span>` : ''}${isGrouped ? receiptHtml : ''}</div>
          ` : (msg.editedAt ? `<span class="text-[10px] text-slate-400 dark:text-[#938f99]">(изменено)</span>` : '')}
          ${reactionsHtml ? `<div class="flex flex-wrap gap-1 mt-1.5">${reactionsHtml}</div>` : ''}
        `;

        if (isGrouped) {
          return `${dateDividerHtml}
            <div id="msg_${msg.id}" class="dc-msg-row group relative flex items-start gap-3.5 px-2.5 sm:px-3.5 py-0.5 rounded-md hover:bg-slate-200/50 dark:hover:bg-[#2e3035]/70 transition-colors ${isNewMsg ? 'msg-animate' : ''}" oncontextmenu="openCtxMenu(event, '${msg.id}')" ontouchstart="startMsgLongPress(event, '${msg.id}')" ontouchmove="cancelMsgLongPress(event)" ontouchend="endMsgLongPress()" ontouchcancel="endMsgLongPress()" ondblclick="quickReactMsg('${msg.id}')">
              ${hoverToolbar}
              <div class="w-10 flex-shrink-0 text-right select-none pt-0.5">
                <span class="opacity-0 group-hover:opacity-100 text-[10px] text-slate-400 dark:text-[#938f99] font-medium">${shortTime}</span>
              </div>
              <div class="min-w-0 flex-1">
                ${bodyHtml}
              </div>
            </div>
          `;
        }

        return `${dateDividerHtml}
          <div id="msg_${msg.id}" class="dc-msg-row group relative flex flex-col px-2.5 sm:px-3.5 pt-1.5 pb-0.5 mt-2.5 first:mt-0 rounded-md hover:bg-slate-200/50 dark:hover:bg-[#2e3035]/70 transition-colors ${isNewMsg ? 'msg-animate' : ''}" oncontextmenu="openCtxMenu(event, '${msg.id}')" ontouchstart="startMsgLongPress(event, '${msg.id}')" ontouchmove="cancelMsgLongPress(event)" ontouchend="endMsgLongPress()" ontouchcancel="endMsgLongPress()" ondblclick="quickReactMsg('${msg.id}')">
            ${hoverToolbar}
            ${replyHtml}
            <div class="flex items-start gap-3.5">
              <div onclick="openUserProfile('${sender.id}')" class="w-10 h-10 flex-shrink-0 mt-0.5 cursor-pointer hover:opacity-90 transition">
                ${avatarBoxHtml(chat.type === 'channel' ? chat : sender, 'w-10 h-10 rounded-full text-sm')}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-baseline gap-1.5 flex-wrap leading-tight mb-0.5">
                  <span onclick="openUserProfile('${sender.id}')" class="text-[15px] font-semibold cursor-pointer hover:underline ${isOut ? 'text-white' : 'text-slate-900 dark:text-white'}">${(chat.type !== 'channel' && sender && sender.badges) ? hgNameHtml({ displayName: headerName, badges: sender.badges, premiumStyle: sender.premiumStyle }) : escapeHtml(headerName)}</span>
                  ${renderBadges(headerBadges, true)}
                  ${(chat.type !== 'channel' && sender.customTitle) ? `<span class="text-[10px] px-1.5 py-0.2 rounded hg-accent-soft hg-accent-text font-bold uppercase tracking-wide">${escapeHtml(sender.customTitle)}</span>` : ''}
                  ${headerTime ? `<span class="text-[11px] text-slate-400 dark:text-[#938f99] font-medium ml-0.5">${shortTime}</span>` : ''}
                  ${viewsHtml}
                  ${receiptHtml}
                </div>
                ${bodyHtml}
              </div>
            </div>
          </div>
        `;
      }).join('');
      // Convert the already-rendered message markup into stable keyed entries.
      // This preserves the Desktop-specific message HTML and delegates only the
      // visible DOM window to the shared chat virtualizer.
      window.__hgActiveChatId = String(chat.id);
      window.__hgRenderActiveChat = renderActiveChat;
      let renderEntries = [];
      try {
        const template = document.createElement('template');
        template.innerHTML = nextMsgsHtml;
        let pendingHtml = '';
        template.content.childNodes.forEach(node => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const dateKey = node.getAttribute('data-hg-chat-key');
          if (dateKey) {
            const key = String(dateKey);
            node.setAttribute('data-hg-key', key);
            renderEntries.push({ key, html: node.outerHTML, isNew: false });
            return;
          }
          if (/^msg_/.test(node.id || '')) {
            const messageId = String(node.id).slice(4);
            const key = 'msg:' + messageId;
            node.setAttribute('data-hg-key', key);
            renderEntries.push({ key, html: pendingHtml + node.outerHTML, isNew: !animatedMsgIds.has(messageId) });
            pendingHtml = '';
          } else {
            pendingHtml += node.outerHTML;
          }
        });
        if (pendingHtml && renderEntries.length) renderEntries[renderEntries.length - 1].html += pendingHtml;
      } catch (e) { renderEntries = []; }
      const virtualChat = renderEntries.length && window.HGChatVirtualizer?.configure
        ? window.HGChatVirtualizer.configure(container, chat.id, renderEntries, {
            initialBottom: switched,
            keepDistance,
            threshold: 100,
            overscan: 900
          })
        : null;
      const visibleEntries = virtualChat?.entries || renderEntries;
      const finalMsgsHtml = visibleEntries.length
        ? visibleEntries.map(entry => entry.html).join('')
        : nextMsgsHtml;
      const didChangeMsgs = hgReconcileKeyedList(container, visibleEntries, {
        emptyHtml: `<div class="h-full flex items-center justify-center"><div class="px-4 py-2 rounded-2xl bg-white/80 dark:bg-[#141318]/80 text-xs">Сообщений пока нет. Напишите первым!</div></div>`
      });
      msgs.forEach(m => animatedMsgIds.add(m.id));
      if (didChangeMsgs || switched) {
        container.scrollTop = keepDistance != null ? Math.max(0, container.scrollHeight - keepDistance) : ((switched || nearBottom || mineNew) ? container.scrollHeight : prevTop);
      }
      if (virtualChat?.enabled) window.HGChatVirtualizer.afterRender(container, chat.id);
      markActiveChatAsRead();
      markChannelPostsViewed(chat, msgs);
    }

    let editingMsgId = null;
    let forwardingMsgId = null;
    const chatDraftsMap = {};
    let chatDraftsLoadedForUid = '';
    let mediaRecorderRef = null;
    let voiceChunks = [];
    let isRecordingVoice = false;
    let voiceRecordStartTs = 0;

    function getSavedChatId(uid = currentUserId) {
      return `saved_only_${uid}`;
    }

    function isSavedChatForUser(chat, uid = currentUserId) {
      if (!chat || !uid) return false;
      const ownId = getSavedChatId(uid);
      if (chat.id === ownId) return true;
      if (chat.isSavedChat || chat.privateSaved || String(chat.id || '').startsWith('saved_only_')) {
        const owner = chat.ownerId || String(chat.id || '').replace(/^saved_only_/, '');
        return owner === uid;
      }
      return false;
    }

    function ensureSavedMessagesChat() {
      if (!currentUserId) return null;
      const sid = getSavedChatId(currentUserId);
      const cur = usersMap[currentUserId] || {};
      Object.keys(chatsMap).forEach(cid => {
        const c = chatsMap[cid];
        if (c && (c.isSavedChat || c.privateSaved || String(cid).startsWith('saved_only_')) && !isSavedChatForUser(c, currentUserId)) {
          delete chatsMap[cid];
        }
      });
      if (!chatsMap[sid]) {
        chatsMap[sid] = {
          id: sid,
          type: 'dm',
          isSavedChat: true,
          privateSaved: true,
          ownerId: currentUserId,
          title: 'Избранное',
          participants: [currentUserId],
          avatarColor: cur.avatarColor || 'bg-indigo-500',
          initials: '★',
          createdAt: Date.now()
        };
      } else {
        chatsMap[sid].isSavedChat = true;
        chatsMap[sid].privateSaved = true;
        chatsMap[sid].ownerId = currentUserId;
        chatsMap[sid].participants = [currentUserId];
        chatsMap[sid].title = 'Избранное';
      }
      return chatsMap[sid];
    }

    window.openSavedMessagesChat = async function() {
      if (!currentUserId) return;
      const sid = getSavedChatId(currentUserId);
      const savedObj = ensureSavedMessagesChat();
      if ((settings.hiddenChats || []).includes(sid)) {
        await persistHiddenChats((settings.hiddenChats || []).filter(x => x !== sid));
      }
      isFeedOpen = false;
      document.getElementById('emptyChatState')?.classList.add('hidden');
      document.getElementById('feedContainer')?.classList.add('hidden');
      selectChat(sid);
      dbSet('hg_chats', sid, { ...savedObj }).catch(() => {});
    };

    function isChatMutedByUser(chatId) {
      return Array.isArray(settings.mutedChats) && settings.mutedChats.includes(chatId);
    }

    window.toggleMuteChat = function(chatId) {
      if (!chatId) return;
      const arr = Array.isArray(settings.mutedChats) ? [...settings.mutedChats] : [];
      const idx = arr.indexOf(chatId);
      if (idx > -1) {
        arr.splice(idx, 1);
        showToast('Уведомления для чата включены', 'success');
      } else {
        arr.push(chatId);
        showToast('Чат заглушён', 'info');
      }
      settings.mutedChats = arr;
      saveSettings();
    };

    function ensureChatDraftsLoaded() {
      const uid = String(currentUserId || '');
      if (chatDraftsLoadedForUid === uid) return;
      Object.keys(chatDraftsMap).forEach(id => delete chatDraftsMap[id]);
      chatDraftsLoadedForUid = uid;
      if (!uid) return;
      try {
        const raw = localStorage.getItem(`hg_chat_drafts_v1:${uid}`);
        const parsed = raw ? JSON.parse(raw) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        Object.entries(parsed).slice(-100).forEach(([chatId, value]) => {
          if (typeof chatId === 'string' && typeof value === 'string' && value.trim()) chatDraftsMap[chatId] = value.slice(0, 10000);
        });
      } catch (error) { console.warn('[HYPERMES] Could not restore local chat drafts:', error); }
    }

    function persistChatDrafts() {
      const uid = String(currentUserId || '');
      if (!uid) return;
      try {
        const safeDrafts = Object.create(null);
        Object.entries(chatDraftsMap).slice(-100).forEach(([chatId, value]) => {
          if (typeof value === 'string' && value.trim()) safeDrafts[chatId] = value.slice(0, 10000);
        });
        const key = `hg_chat_drafts_v1:${uid}`;
        if (Object.keys(safeDrafts).length) localStorage.setItem(key, JSON.stringify(safeDrafts));
        else localStorage.removeItem(key);
      } catch (error) { console.warn('[HYPERMES] Could not persist local chat drafts:', error); }
    }

    function saveCurrentComposerDraft() {
      const inp = document.getElementById('messageInput');
      if (!inp || !activeChatId || editingMsgId) return;
      ensureChatDraftsLoaded();
      const val = inp.value.trim();
      if (val) chatDraftsMap[activeChatId] = val.slice(0, 10000);
      else delete chatDraftsMap[activeChatId];
      persistChatDrafts();
    }

    function restoreComposerDraft(chatId) {
      const inp = document.getElementById('messageInput');
      if (!inp) return;
      ensureChatDraftsLoaded();
      if (!editingMsgId) {
        inp.value = chatDraftsMap[chatId] || '';
        inp.style.height = 'auto';
        inp.style.height = `${Math.min(inp.scrollHeight || 0, 128)}px`;
      }
    }

    const __hgDraftInput = document.getElementById('messageInput');
    if (__hgDraftInput && !__hgDraftInput.dataset.hgDraftPersistBound) {
      __hgDraftInput.dataset.hgDraftPersistBound = '1';
      __hgDraftInput.addEventListener('input', () => { if (!editingMsgId) saveCurrentComposerDraft(); });
      __hgDraftInput.addEventListener('blur', saveCurrentComposerDraft);
    }

    window.ctxEdit = function() {
      const msg = messagesList.find(m => m.id === ctxMsgId);
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (!msg || msg.senderId !== currentUserId) return;
      cancelReply();
      editingMsgId = msg.id;
      const inp = document.getElementById('messageInput');
      inp.value = msg.text || '';
      inp.focus();
      document.getElementById('replyBannerTitle').textContent = 'Редактирование сообщения';
      document.getElementById('replyBannerText').textContent = msg.text || 'Сообщение';
      document.getElementById('replyBanner').classList.remove('hidden');
    };

    window.ctxForward = function() {
      const msg = messagesList.find(m => m.id === ctxMsgId);
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (!msg) return;
      forwardingMsgId = msg.id;
      const senderName = usersMap[msg.senderId]?.displayName || msg.senderId;
      document.getElementById('forwardPreviewBox').textContent = `${senderName}: ${getMessagePreviewText(msg) || 'Опрос'}`;
      const targets = Object.values(chatsMap).filter(c => {
        if (c.id === msg.chatId) return false;
        if (c.isSavedChat || c.privateSaved || String(c.id || '').startsWith('saved_only_')) return isSavedChatForUser(c);
        if (!isChatMember(c)) return false;
        if (c.type === 'channel') return isChatAdmin(c);
        return true;
      });
      const box = document.getElementById('forwardChatTargets');
      box.innerHTML = targets.length ? targets.map(t => {
        const meta = getChatMeta(t);
        return `
          <div onclick="executeForwardMessage('${t.id}')" class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] hover:bg-slate-200 dark:hover:bg-[#322f2b] cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
              ${avatarBoxHtml(meta, 'w-9 h-9 rounded-xl text-xs')}
              <div class="min-w-0">
                <div class="text-xs font-semibold truncate">${escapeHtml(meta.title)}</div>
                <div class="text-[10px] text-slate-500 dark:text-[#8d887c] truncate">${t.isSavedChat ? 'Личные заметки' : escapeHtml(meta.subtitle)}</div>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-lg hg-accent-bg text-white text-[11px] font-bold">Отправить</span>
          </div>
        `;
      }).join('') : `<div class="text-xs text-slate-400 text-center py-4">Нет доступных чатов для пересылки</div>`;
      document.getElementById('forwardModal').classList.remove('hidden');
    };

    window.closeForwardModal = function() {
      forwardingMsgId = null;
      document.getElementById('forwardModal')?.classList.add('hidden');
    };

    window.executeForwardMessage = async function(targetChatId) {
      const orig = messagesList.find(m => m.id === forwardingMsgId);
      if (!orig || !targetChatId || !currentUserId) return;
      const newId = 'm_fwd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const fwdFromName = usersMap[orig.senderId]?.displayName || orig.senderId;
      const docData = {
        id: newId,
        chatId: targetChatId,
        senderId: currentUserId,
        text: orig.text || '',
        forwardedFrom: fwdFromName,
        replyToId: null,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chatsMap[targetChatId]?.type === 'channel' ? [currentUserId] : []
      };
      if (orig.media) docData.media = orig.media;
      if (orig.poll) docData.poll = { ...orig.poll, votes: {} };
      await dbSet('hg_messages', newId, docData);
      triggerPushWorkerForMessage(newId);
      closeForwardModal();
      selectChat(targetChatId);
      showToast('Сообщение переслано', 'success');
    };

    window.openPollModal = function() {
      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) {
        if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error');
        return;
      }
      document.getElementById('pollQuestionInput').value = '';
      ['pollOpt0', 'pollOpt1', 'pollOpt2', 'pollOpt3'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      document.getElementById('pollMultiCheckbox').checked = false;
      document.getElementById('pollModal').classList.remove('hidden');
    };

    window.closePollModal = function() {
      document.getElementById('pollModal')?.classList.add('hidden');
    };

    window.submitCreatePoll = async function() {
      const qText = (document.getElementById('pollQuestionInput')?.value || '').trim();
      const opts = ['pollOpt0', 'pollOpt1', 'pollOpt2', 'pollOpt3']
        .map(id => (document.getElementById(id)?.value || '').trim())
        .filter(Boolean);
      const multi = !!document.getElementById('pollMultiCheckbox')?.checked;
      if (!qText) { showToast('Введите вопрос опроса', 'error'); return; }
      if (opts.length < 2) { showToast('Добавьте минимум 2 варианта ответа', 'error'); return; }
      const id = 'm_poll_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const msgDoc = {
        id,
        chatId: activeChatId,
        senderId: currentUserId,
        text: '',
        poll: {
          question: qText,
          options: opts,
          multiple: multi,
          votes: {}
        },
        replyToId: replyToMsgId,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chatsMap[activeChatId]?.type === 'channel' ? [currentUserId] : []
      };
      cancelReply();
      await dbSet('hg_messages', id, msgDoc);
      triggerPushWorkerForMessage(id);
      closePollModal();
      showToast('Опрос опубликован', 'success');
    };

    window.voteInPoll = async function(msgId, optIdx) {
      const msg = messagesList.find(m => m.id === msgId);
      if (!msg?.poll || !currentUserId) return;
      const votes = JSON.parse(JSON.stringify(msg.poll.votes || {}));
      const curList = Array.isArray(votes[currentUserId]) ? votes[currentUserId] : [];
      if (msg.poll.multiple) {
        const pos = curList.indexOf(optIdx);
        if (pos > -1) curList.splice(pos, 1);
        else curList.push(optIdx);
        votes[currentUserId] = curList;
      } else {
        if (curList.length === 1 && curList[0] === optIdx) votes[currentUserId] = [];
        else votes[currentUserId] = [optIdx];
      }
      await dbUpdate('hg_messages', msgId, { poll: { ...msg.poll, votes } });
    };

    
window.__hgVoiceUrls = window.__hgVoiceUrls || {};
function updateVoiceBarsProgress(msgId, ratio) {
  const wave = document.getElementById('vwave_' + msgId);
  if (!wave) return;
  const bars = wave.querySelectorAll('.hg-tg-bar');
  const activeCount = Math.round(bars.length * Math.max(0, Math.min(1, ratio)));
  bars.forEach((b, i) => b.classList.toggle('active', i < activeCount));
}
window.__hgPlayVoice = function(btn, msgId) {
  let url = (window.__hgVoiceUrls && window.__hgVoiceUrls[msgId]) || '';
  if (!url && Array.isArray(messagesList)) {
    const found = messagesList.find(m => m.id === msgId);
    if (found && found.voice && found.voice.url) {
      url = found.voice.url;
      window.__hgVoiceUrls[msgId] = url;
    }
  }
  if (!url) {
    if (window.showToast) window.showToast('Аудиофайл не найден', 'error');
    return;
  }
  if (!window.__hgVoiceEl) window.__hgVoiceEl = new Audio();
  const a = window.__hgVoiceEl;
  const timeId = 'vtime_' + msgId;
  const card = document.getElementById('vcard_' + msgId);
  const same = a.dataset.vmsg === msgId;
  if (same && !a.paused) {
    a.pause();
    btn.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg>`;
    card?.classList.remove('is-playing');
    return;
  }
  document.querySelectorAll('[data-voice-play]').forEach(b => { b.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg>`; });
  document.querySelectorAll('.hg-voice-card.is-playing').forEach(c => c.classList.remove('is-playing'));
  document.querySelectorAll('.hg-tg-bar.active').forEach(b => b.classList.remove('active'));

  a.dataset.vmsg = msgId;
  a.src = url;
  a.currentTime = 0;
  btn.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5a1 1 0 011-1h1a1 1 0 011 1v14a1 1 0 01-1 1H9a1 1 0 01-1-1zM13 5a1 1 0 011-1h1a1 1 0 011 1v14a1 1 0 01-1 1h-1a1 1 0 01-1-1z"/></svg>`;
  card?.classList.add('is-playing');

  a.ontimeupdate = () => {
    const tEl = document.getElementById(timeId);
    if (tEl) {
      const s = Math.floor(a.currentTime || 0);
      tEl.textContent = `0:${String(s).padStart(2, '0')}`;
    }
    if (a.duration && isFinite(a.duration)) {
      updateVoiceBarsProgress(msgId, a.currentTime / a.duration);
    }
  };
  a.onended = () => {
    btn.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg>`;
    card?.classList.remove('is-playing');
    updateVoiceBarsProgress(msgId, 0);
  };
  a.onerror = () => {
    btn.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg>`;
    card?.classList.remove('is-playing');
    if (window.showToast) window.showToast('Не удалось воспроизвести голосовое', 'error');
  };
  a.play().catch(() => {
    btn.innerHTML = `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg>`;
    card?.classList.remove('is-playing');
  });
};
window.__hgSeekVoice = function(e, msgId) {
  const a = window.__hgVoiceEl;
  if (!a || !a.duration || !isFinite(a.duration) || a.dataset.vmsg !== msgId) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  a.currentTime = ratio * a.duration;
  updateVoiceBarsProgress(msgId, ratio);
};

    let voiceTimerInterval = null;
    let voiceRafId = null;
    let voiceAnalyserCtx = null;
    let voiceCancelled = false;

    window.handleMainActionBtn = function() {
      if (isRecordingVoice && mediaRecorderRef) {
        voiceCancelled = false;
        mediaRecorderRef.stop();
        return;
      }
      sendMessage();
    };

    function stopVoiceUiEffects() {
      if (voiceTimerInterval) { clearInterval(voiceTimerInterval); voiceTimerInterval = null; }
      if (voiceRafId) { cancelAnimationFrame(voiceRafId); voiceRafId = null; }
      if (voiceAnalyserCtx) {
        try { voiceAnalyserCtx.close(); } catch (e) {}
        voiceAnalyserCtx = null;
      }
      const recBar = document.getElementById('voiceRecordingBar');
      const pill = document.querySelector('#composerNormalPill > .flex-1');
      const timerEl = document.getElementById('voiceRecTimer');
      const aura = document.getElementById('voiceAuraBlob');
      const ripple = document.getElementById('voiceAuraRipple');
      if (recBar) recBar.classList.add('hidden');
      if (pill) pill.classList.remove('hidden');
      if (timerEl) timerEl.textContent = '0:00';
      if (aura) { aura.classList.add('hidden'); aura.style.setProperty('--voice-scale', '1'); }
      if (ripple) ripple.classList.add('hidden');
      document.querySelectorAll('#voiceRecWave .hg-rec-bar-item').forEach(b => {
        b.style.transform = '';
        b.classList.add('is-anim');
      });
    }

    window.cancelVoiceRecording = function() {
      voiceCancelled = true;
      if (isRecordingVoice && mediaRecorderRef) {
        try { mediaRecorderRef.stop(); } catch (e) {}
      } else {
        stopVoiceUiEffects();
      }
      showToast('Запись отменена');
    };

    window.toggleVoiceRecording = async function() {
      const btn = document.getElementById('btnVoiceRecord');
      if (isRecordingVoice && mediaRecorderRef) {
        voiceCancelled = false;
        mediaRecorderRef.stop();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
        showToast('Запись голоса не поддерживается в этом браузере', 'error');
        return;
      }
      try {
        voiceCancelled = false;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        voiceChunks = [];
        const rec = new MediaRecorder(stream);
        mediaRecorderRef = rec;
        isRecordingVoice = true;
        voiceRecordStartTs = Date.now();

        const recBar = document.getElementById('voiceRecordingBar');
        const pill = document.querySelector('#composerNormalPill > .flex-1');
        const timerEl = document.getElementById('voiceRecTimer');
        if (pill) pill.classList.add('hidden');
        if (recBar) recBar.classList.remove('hidden');
        if (timerEl) timerEl.textContent = '0:00';

        voiceTimerInterval = setInterval(() => {
          const sec = Math.max(0, Math.floor((Date.now() - voiceRecordStartTs) / 1000));
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          if (timerEl) timerEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
        }, 250);

        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            voiceAnalyserCtx = new AC();
            const srcNode = voiceAnalyserCtx.createMediaStreamSource(stream);
            const analyser = voiceAnalyserCtx.createAnalyser();
            analyser.fftSize = 64;
            srcNode.connect(analyser);
            const freq = new Uint8Array(analyser.frequencyBinCount);
            const bars = Array.from(document.querySelectorAll('#voiceRecWave .hg-rec-bar-item'));
            bars.forEach(b => { b.classList.remove('is-anim'); b.style.height = '24px'; b.style.transform = 'scaleY(0.24)'; });
            const history = new Array(bars.length).fill(4);
            let lastShift = 0;
            const aura = document.getElementById('voiceAuraBlob');
            const ripple = document.getElementById('voiceAuraRipple');
            if (aura) aura.classList.remove('hidden');
            if (ripple) ripple.classList.remove('hidden');

            const tickWave = (now) => {
              if (!isRecordingVoice) return;
              analyser.getByteFrequencyData(freq);
              let sum = 0;
              for (let i = 0; i < 16; i++) sum += freq[i];
              const avg = sum / 16;
              if (aura) {
                const sc = 1 + Math.min(0.55, (avg / 255) * 0.75);
                aura.style.setProperty('--voice-scale', sc.toFixed(3));
              }
              if (now - lastShift > 65) {
                lastShift = now;
                const hPx = Math.max(4, Math.min(24, Math.round(4 + (avg / 255) * 22)));
                history.push(hPx);
                history.shift();
                bars.forEach((b, idx) => { const sc = Math.max(0.22, Math.min(1, history[idx] / 24)); b.style.transform = 'scaleY(' + sc.toFixed(3) + ')'; });
              }
              voiceRafId = requestAnimationFrame(tickWave);
            };
            voiceRafId = requestAnimationFrame(tickWave);
          }
        } catch (e) {}

        if (btn) {
          btn.innerHTML = `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
          btn.classList.add('bg-red-600', 'text-white');
        }

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) voiceChunks.push(ev.data);
        };
        rec.onstop = async () => {
          const wasCancelled = voiceCancelled;
          voiceCancelled = false;
          stopVoiceUiEffects();
          stream.getTracks().forEach(t => t.stop());
          isRecordingVoice = false;
          mediaRecorderRef = null;
          if (btn) {
            btn.innerHTML = `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6"/></svg>`;
            btn.classList.remove('bg-red-600', 'text-white');
          }
          const durationSec = Math.max(1, Math.round((Date.now() - voiceRecordStartTs) / 1000));
          const blob = new Blob(voiceChunks, { type: rec.mimeType || 'audio/webm' });
          voiceChunks = [];
          if (wasCancelled || !blob.size || !activeChatId) return;
          if (blob.size > 700 * 1024) {
            showToast('Голосовое сообщение слишком длинное', 'error');
            return;
          }
          const dataUrl = await readFileAsDataUrl(blob);
          const id = 'm_voice_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
          const msgDoc = {
            id,
            chatId: activeChatId,
            senderId: currentUserId,
            text: '',
            voice: { url: dataUrl, durationSec },
            replyToId: replyToMsgId,
            reactions: {},
            timestamp: Date.now(),
            readBy: [currentUserId],
            views: chatsMap[activeChatId]?.type === 'channel' ? [currentUserId] : []
          };
          cancelReply();
          playSound('send');
          await dbSet('hg_messages', id, msgDoc);
          triggerPushWorkerForMessage(id);
        };
        rec.start();
      } catch (err) {
        isRecordingVoice = false;
        stopVoiceUiEffects();
        if (btn) {
          btn.innerHTML = `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6"/></svg>`;
          btn.classList.remove('bg-red-600', 'text-white');
        }
        showToast('Нет доступа к микрофону', 'error');
      }
    };

    window.mentionParticipantInComposer = function(username) {
      const inp = document.getElementById('messageInput');
      if (!inp) return;
      const clean = String(username || '').replace(/^@+/, '');
      if (!clean) return;
      const prefix = inp.value && !inp.value.endsWith(' ') ? ' ' : '';
      inp.value = `${inp.value}${prefix}@${clean} `;
      inp.focus();
      notifyTyping(true);
    };

    window.chatMuteWithOptions = async function(chatId, uid) {
      const chat = chatsMap[chatId];
      if (!chat || !isChatAdmin(chat) || uid === chat.ownerId || ADMIN_IDS.includes(uid)) return;
      const secVal = Number(document.getElementById(`muteDur_${uid}`)?.value || 0);
      const reasonVal = (document.getElementById(`muteReason_${uid}`)?.value || '').trim();
      const muted = new Set(chat.muted || []);
      const muteMeta = { ...(chat.muteMeta || {}) };
      if (muted.has(uid) && !secVal && !reasonVal) {
        muted.delete(uid);
        delete muteMeta[uid];
        await dbUpdate('hg_chats', chatId, { muted: Array.from(muted), muteMeta });
        showToast('Мут снят', 'success');
        return;
      }
      muted.add(uid);
      muteMeta[uid] = {
        until: secVal > 0 ? Date.now() + secVal * 1000 : 0,
        reason: reasonVal
      };
      await dbUpdate('hg_chats', chatId, { muted: Array.from(muted), muteMeta });
      showToast('Ограничение применено', 'info');
    };

    window.saveCustomStatusText = async function() {
      const txt = (document.getElementById('setProfStatusText')?.value || '').trim().slice(0, 60);
      settings.customStatusText = txt;
      saveSettings();
      await dbUpdate('hg_users', currentUserId, { customStatusText: txt });
      showToast('Статус-подпись сохранена', 'success');
    };

    let __hgSendLock = false;
    window.togglePinFeedPost = async function(postId) {
      const post = postsList.find(p => String(p.id) === String(postId));
      if (!post) return;
      const nextPin = !post.pinned;
      try {
        await dbUpdate('hg_posts', postId, { pinned: nextPin, pinnedAt: nextPin ? Date.now() : 0 });
        showToast(nextPin ? 'Пост закреплён вверху ленты' : 'Пост откреплён', 'success');
      } catch (error) {
        showToast('Не удалось изменить закрепление поста', 'error');
      }
    };

    window.sendMessage = async function() {
      if (mediaUploading || __hgSendLock) return;
      const input = document.getElementById('messageInput');
      const rawText = input.value.trim();
      if ((!rawText && !pendingMedia) || !activeChatId) return;
      __hgSendLock = true;
      setTimeout(() => { __hgSendLock = false; }, 220);

      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) {
        if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error');
        return;
      }

      if (chat.type === 'group' && chat.slowModeSec > 0 && !isChatAdmin(chat)) {
        const lastTs = slowModeLastSent[chat.id] || 0;
        const leftMs = (chat.slowModeSec * 1000) - (Date.now() - lastTs);
        if (leftMs > 0) {
          showToast(`Медленный режим: подождите ещё ${Math.ceil(leftMs / 1000)} сек.`, 'error');
          return;
        }
        slowModeLastSent[chat.id] = Date.now();
      }

      let mediaPayload = null;
      if (pendingMedia) {
        mediaUploading = true;
        try {
          if (pendingMedia.type === 'image') {
            mediaPayload = { type: 'image', url: pendingMedia.dataUrl, name: pendingMedia.name };
          } else if (pendingMedia.type === 'video') {
            if (pendingMedia.file.size <= MAX_INLINE_VIDEO_BYTES) {
              const dataUrl = await readFileAsDataUrl(pendingMedia.file);
              mediaPayload = { type: 'video', url: dataUrl, name: pendingMedia.name };
            } else {
              showToast('Загрузка видео...', 'info');
              try {
                const url = await uploadVideoToCloudStorage(pendingMedia.file);
                mediaPayload = { type: 'video', url, name: pendingMedia.name };
              } catch (err) {
                console.warn('Video storage upload failed:', err);
                showToast('Максимальный размер видео — 650 КБ.', 'error');
                mediaUploading = false;
                return;
              }
            }
          }
        } catch (err) {
          console.error(err);
          showToast('Ошибка при загрузке файла', 'error');
          mediaUploading = false;
          return;
        }
        mediaUploading = false;
      }

      const text = rawText ? applyEmoticons(rawText) : '';
      if (editingMsgId) {
        const targetEditId = editingMsgId;
        editingMsgId = null;
        cancelReply();
        input.value = '';
        input.style.height = 'auto';
        if (text) {
          await dbUpdate('hg_messages', targetEditId, { text, editedAt: Date.now() });
          showToast('Сообщение обновлено', 'success');
        }
        return;
      }
      const id = 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const targetChatId = activeChatId;
      const backupInputText = input.value;
      delete chatDraftsMap[targetChatId];
      persistChatDrafts();
      notifyTyping(false);
      input.value = '';
      input.style.height = 'auto';
      const replyId = replyToMsgId;
      cancelReply();
      clearPendingMedia();

      playSound('send');
      const msgDoc = {
        id,
        chatId: targetChatId,
        senderId: currentUserId,
        text,
        replyToId: replyId,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chat.type === 'channel' ? [currentUserId] : [],
        ...(window.__takeSendMode ? window.__takeSendMode() : {})
      };
      if (mediaPayload) msgDoc.media = mediaPayload;
      apiPending++;
      try {
        await dbSet('hg_messages', id, msgDoc);
        if (!msgDoc.quiet) triggerPushWorkerForMessage(id);
      } catch (err) {
        messagesList = messagesList.filter(m => m.id !== id);
        if (!input.value) input.value = backupInputText;
        renderActiveChat();
        showToast('Не удалось отправить сообщение: ' + (err?.message || 'ошибка сети'), 'error');
      } finally {
        apiPending = Math.max(0, apiPending - 1);
      }
    };

    window.quickReactMsg = function(msgId) {
      if (settings.quickReaction) toggleReaction(msgId, settings.quickReaction);
    };

    window.scrollToMsg = function(id) {
      const el = document.getElementById('msg_' + id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('msg-highlight');
        void el.offsetWidth;
        el.classList.add('msg-highlight');
      }
    };

    let msgLongPressTimer = null;
    let msgTouchStartX = 0;
    let msgTouchStartY = 0;

    window.startMsgLongPress = function(e, msgId) {
      clearTimeout(msgLongPressTimer);
      const touch = e.touches && e.touches[0];
      if (!touch) return;
      msgTouchStartX = touch.clientX;
      msgTouchStartY = touch.clientY;
      const x = touch.clientX;
      const y = touch.clientY;
      msgLongPressTimer = setTimeout(() => {
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (err) {} }
        openCtxMenu({ preventDefault(){}, stopPropagation(){}, clientX: x, clientY: y }, msgId);
      }, 450);
    };

    window.cancelMsgLongPress = function(e) {
      if (!msgLongPressTimer) return;
      const touch = e && e.touches && e.touches[0];
      if (touch) {
        if (Math.abs(touch.clientX - msgTouchStartX) < 10 && Math.abs(touch.clientY - msgTouchStartY) < 10) return;
      }
      clearTimeout(msgLongPressTimer);
      msgLongPressTimer = null;
    };

    window.endMsgLongPress = function() {
      clearTimeout(msgLongPressTimer);
      msgLongPressTimer = null;
    };

    window.openCtxMenu = function(e, msgId) {
      e.preventDefault();
      e.stopPropagation();
      const msg = messagesList.find(m => m.id === msgId);
      if (!msg) return;
      ctxMsgId = msgId;
      const chat = chatsMap[msg.chatId];
      const canManage = isChatAdmin(chat);
      const canDel = msg.senderId === currentUserId || canManage;
      document.getElementById('ctxBtnDelete').classList.toggle('hidden', !canDel);
      const editBtn = document.getElementById('ctxBtnEdit');
      if (editBtn) {
        editBtn.classList.toggle('hidden', !(msg.senderId === currentUserId && !msg.poll && !msg.voice));
      }
      const pinBtn = document.getElementById('ctxBtnPin');
      if (pinBtn) {
        const showPin = canManage && chat && chat.type !== 'dm';
        pinBtn.classList.toggle('hidden', !showPin);
        const pinLbl = document.getElementById('ctxBtnPinLabel'); if (pinLbl) pinLbl.textContent = getChatPinnedIds(chat).includes(msg.id) ? 'Открепить' : 'Закрепить';
      }
      const menu = document.getElementById('msgContextMenu');
      menu.classList.remove('hidden');
      menu.style.left = Math.max(12, Math.min(e.clientX, window.innerWidth - 256)) + 'px';
      menu.style.top = Math.max(12, Math.min(e.clientY, window.innerHeight - 310)) + 'px';
    };

    window.ctxReplyFor = function(id) { ctxMsgId = id; ctxReply(); };
    window.ctxMoreReactions = function(ev) {
      if (ev) ev.stopPropagation();
      const id = ctxMsgId;
      const r = (ev && ev.currentTarget) ? ev.currentTarget.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 };
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (!id || !window.hgReactPicker) return;
      window.hgReactPicker({ stopPropagation() {}, preventDefault() {}, currentTarget: { getBoundingClientRect: () => r } }, id);
    };

    window.ctxReact = function(emoji) {
      if (ctxMsgId) toggleReaction(ctxMsgId, emoji);
      document.getElementById('msgContextMenu').classList.add('hidden');
    };

    window.ctxCopy = function() {
      const msg = messagesList.find(m => m.id === ctxMsgId);
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (!msg) return;
      navigator.clipboard?.writeText(msg.text).then(() => showToast('Текст скопирован')).catch(() => showToast('Не удалось скопировать', 'error'));
    };

    window.toggleReaction = async function(msgId, emoji) {
      const msg = messagesList.find(m => m.id === msgId);
      if (!msg) return;
      const reactions = JSON.parse(JSON.stringify(msg.reactions || {}));
      if (!reactions[emoji]) reactions[emoji] = [];
      const idx = reactions[emoji].indexOf(currentUserId);
      if (idx > -1) reactions[emoji].splice(idx, 1);
      else reactions[emoji].push(currentUserId);
      await dbUpdate('hg_messages', msgId, { reactions });
    };

    window.ctxReply = function() {
      const msg = messagesList.find(m => m.id === ctxMsgId);
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (!msg) return;
      replyToMsgId = msg.id;
      document.getElementById('replyBannerTitle').textContent = `Ответ для ${usersMap[msg.senderId]?.displayName || 'пользователя'}`;
      document.getElementById('replyBannerText').textContent = getMessagePreviewText(msg);
      document.getElementById('replyBanner').classList.remove('hidden');
      document.getElementById('messageInput').focus();
    };

    window.cancelReply = function() {
      replyToMsgId = null;
      editingMsgId = null;
      document.getElementById('replyBanner').classList.add('hidden');
    };

    window.ctxDelete = async function() {
      const id = ctxMsgId;
      document.getElementById('msgContextMenu').classList.add('hidden');
      if (id) {
        await dbDelete('hg_messages', id);
        showToast('Сообщение удалено');
      }
    };

    function getUserBannerData(u) {
      if (!u) return { img: '', color: '#4f46e5', preset: 'none' };
      const localBn = (u.id === currentUserId) ? (localStorage.getItem('dc_banner_' + u.id) || '') : '';
      const rawUrl = (u.bannerUrl && (u.bannerUrl.startsWith('data:') || /^https?:\/\//i.test(u.bannerUrl)))
        ? u.bannerUrl
        : ((localBn.startsWith('data:') || /^https?:\/\//i.test(localBn)) ? localBn : '');
      const isPrem = hgIsPremium(u.badges);
      const st = u.premiumStyle || {};
      const themeObj = isPrem ? (PREMIUM_CARD_THEMES[st.cardTheme] || PREMIUM_CARD_THEMES.default) : PREMIUM_CARD_THEMES.default;
      const rawColor = u.bannerColor || (!localBn.startsWith('data:') && !/^https?:\/\//i.test(localBn) ? localBn : '') || (isPrem && st.cardTheme && st.cardTheme !== 'default' ? themeObj.bannerBg : '#4f46e5');
      const preset = isPrem ? (st.bannerPreset || 'none') : 'none';
      return { img: rawUrl, color: rawColor || '#4f46e5', preset };
    }

    function renderUserBannerBoxHtml(u, heightClass = 'h-24', extraClasses = '', overlayHtml = '') {
      const b = getUserBannerData(u);
      const imgTag = b.img
        ? `<img src="${escapeHtml(b.img)}" alt="" class="absolute inset-0 w-full h-full object-cover pointer-events-none select-none" />`
        : getPremiumBannerSvg(b.preset);
      return `<div class="${heightClass} w-full relative overflow-hidden ${extraClasses}" style="background-color: ${escapeHtml(b.color)} !important;">${imgTag}${overlayHtml}</div>`;
    }
    window.renderUserBannerBoxHtml = renderUserBannerBoxHtml;

    window.openChatInfoPanel = function() {
      const chat = chatsMap[activeChatId];
      if (!chat) return;
      if (chat.type === 'dm') {
        const peerId = (chat.participants || []).find(id => id !== currentUserId);
        openUserProfile(peerId);
      } else {
        infoTarget = { type: 'chat', id: chat.id };
        showInfoPanel();
      }
    };

    window.openUserProfile = function(userId, fromRoute = false) {
      const profileUser = usersMap[userId];
      if (!profileUser) return;
      infoTarget = { type: 'user', id: userId };
      showInfoPanel();
      const handle = String(profileUser.username || '').replace(/^@/, '').trim();
      if (!fromRoute && handle && /^[\p{L}\p{N}_.-]+$/u.test(handle)) {
        try { history.pushState({ hgProfile: userId }, '', '/@' + encodeURIComponent(handle)); } catch (e) {}
      }
    };
    let __hgProfileRouteHandled = false;
    function hgResolvePublicProfileRoute() {
      const m = location.pathname.match(/^\/@([^/]+)(?:\/(channel|group)(?:\/([^/]+))?)?\/?$/);
      if (!m || __hgProfileRouteHandled) return;
      let handle = ''; try { handle = decodeURIComponent(m[1]).replace(/^@/, '').toLowerCase(); } catch (e) { return; }
      const user = Object.values(usersMap).find(u => String(u.username || '').replace(/^@/, '').toLowerCase() === handle);
      if (!user) return;
      if (m[2]) {
        const type = m[2] === 'channel' ? 'channel' : 'group';
        const publicChats = Object.values(chatsMap).filter(c => c && c.isPublic && c.ownerId === user.id && c.type === type && (!m[3] || String(c.id) === decodeURIComponent(m[3])));
        if (publicChats.length === 1) { __hgProfileRouteHandled = true; infoTarget = { type: 'chat', id: publicChats[0].id }; showInfoPanel(); }
      } else { __hgProfileRouteHandled = true; window.openUserProfile(user.id, true); }
    }
    window.addEventListener('popstate', () => {
      __hgProfileRouteHandled = false;
      if (!/^\/@/.test(location.pathname)) { if (infoTarget?.type === 'user') window.closeInfoPanel(); }
      else hgResolvePublicProfileRoute();
    });

    function showInfoPanel() {
      const p = document.getElementById('rightInfoPanel');
      if (!p) return;
      p.classList.remove('hidden');
      p.classList.add('flex');
      renderInfoPanel();
    }

    window.closeInfoPanel = function() {
      infoTarget = null;
      __lastInfoPanelSig = '';
      const p = document.getElementById('rightInfoPanel');
      if (!p) return;
      p.classList.add('hidden');
      p.classList.remove('flex');
    };

    window.toggleBlockUser = function(userId) {
      if (userId === currentUserId) return;
      const idx = settings.blockedUsers.indexOf(userId);
      if (idx > -1) {
        settings.blockedUsers.splice(idx, 1);
        showToast('Пользователь убран из чёрного списка', 'success');
      } else {
        settings.blockedUsers.push(userId);
        showToast('Пользователь добавлен в чёрный список', 'info');
      }
      saveSettings();
    };

    window.__hgAvatar = u => avatarBoxHtml(u, 'w-10 h-10 rounded-full text-xs');
    window.hgRerenderInfo = () => { __lastInfoPanelSig = ''; try { renderInfoPanel(true); } catch (e) {} };
    let __lastInfoPanelSig = '';
    function renderInfoPanel() {
      const c = document.getElementById('rightInfoContent');
      if (!c) return;
      if (!infoTarget) { __lastInfoPanelSig = ''; return; }

      if (infoTarget.type === 'user') {
        const u = usersMap[infoTarget.id];
        if (!u) return;
        const userSig = JSON.stringify({
          id: u.id, dn: u.displayName, un: u.username, bio: u.bio, st: u.status,
          cst: u.customStatusText, ct: u.customTitle, av: u.avatarUrl, ac: u.avatarColor,
          bn: u.bannerUrl, bc: u.bannerColor, b: u.badges, ps: u.premiumStyle,
          ban: u.banned, blk: settings.blockedUsers.includes(u.id), on: isUserActuallyOnline(u)
        });
        if (__lastInfoPanelSig === 'u:' + userSig) return;
        __lastInfoPanelSig = 'u:' + userSig;
        const b = u.badges || {};
        const isPrem = hgIsPremium(b);
        const pStyle = isPrem ? (u.premiumStyle || {}) : {};
        const pTheme = isPrem ? (PREMIUM_CARD_THEMES[pStyle.cardTheme] || PREMIUM_CARD_THEMES.default) : PREMIUM_CARD_THEMES.default;
        const hasCustomTheme = isPrem && pStyle.cardTheme && pStyle.cardTheme !== 'default';
        const st = getUserDisplayStatus(u);
        const isBlocked = settings.blockedUsers.includes(u.id);

        c.className = 'flex-1 overflow-y-auto custom-scroll pb-5 space-y-3';
        c.innerHTML = `
          <div class="relative">
            ${renderUserBannerBoxHtml(u, 'h-28')}
            <div class="px-4 flex items-end justify-between -mt-10 relative z-10">
              <div class="relative inline-block">
                ${avatarBoxHtml(u, 'w-20 h-20 rounded-full text-2xl')}
                <span title="${st.label}" class="w-5 h-5 rounded-full ${st.dot} border-[3px] border-[#141318] absolute bottom-0.5 right-0.5"></span>
              </div>
              ${u.id !== currentUserId ? `
                <div class="hg-actions flex items-center gap-1.5 pb-1">
                  <button onclick="startDm('${u.id}'); closeInfoPanel();" title="Написать в ЛС" class="px-3 py-1.5 rounded-full hg-accent-bg text-white text-xs font-semibold transition">Написать</button>
                  ${window.HGF ? window.HGF.profileBtn(u.id) : ''}
                  <button onclick="startCall('${u.id}')" title="Позвонить" class="p-2 rounded-full bg-[#383a40] hover:bg-[#43464d] text-[#dbdee1] flex items-center justify-center transition"><svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h2.8l1.5 4-1.9 1.3a11 11 0 005.2 5.2l1.3-1.9 4 1.5v2.8a2 2 0 01-2.2 2A15.5 15.5 0 014.6 5.7a2 2 0 012-2.2z"/></svg></button>
                </div>
              ` : `
                <button onclick="closeInfoPanel(); openSettingsModal('profile');" class="px-3 py-1.5 rounded-full bg-[#383a40] hover:bg-[#43464d] text-white text-xs font-semibold transition mb-1">Редактировать</button>
              `}
            </div>
          </div>

          <div class="mx-3 p-3.5 rounded-2xl space-y-3 transition" style="${hasCustomTheme ? `background-color:${pTheme.cardBg} !important; border: 1.5px solid ${pTheme.border} !important;` : 'background-color:var(--md-s2);'}">
            <div>
              <div class="font-bold text-base text-white flex items-center gap-1.5 flex-wrap leading-tight">
                <span>${hgNameHtml(u)}</span>
                ${renderBadges(b, false)}
              </div>
              <div class="text-xs text-[#938f99] font-medium mt-0.5">${escapeHtml(u.username)}</div>
              <div class="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-[#dbdee1]">
                <span class="w-2 h-2 rounded-full ${st.dot}"></span>
                <span>${st.label}</span>
                ${u.customStatusText ? `<span class="text-[#938f99]">• ${escapeHtml(u.customStatusText)}</span>` : ''}
              </div>
              ${(u.customTitle || (isPrem && pStyle.profileBadgeText)) ? `
                <div class="mt-2 flex flex-wrap gap-1.5">
                  ${(isPrem && pStyle.profileBadgeText) ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold" style="background-color:${pTheme.badgeBg} !important; color:${pTheme.badgeText} !important;"> ${escapeHtml(pStyle.profileBadgeText)}</span>` : ''}
                  ${u.customTitle ? `<span class="inline-block px-2 py-0.5 rounded-full bg-[#7965e8]/20 text-[#949cf7] text-[11px] font-semibold">${escapeHtml(u.customTitle)}</span>` : ''}
                </div>
              ` : ''}
            </div>

            ${u.bio ? `
              <div class="pt-2.5 border-t border-white/10">
                <div class="text-[10px] font-bold uppercase tracking-wider text-[#938f99] mb-1">Обо мне</div>
                <p class="text-xs text-[#dbdee1] leading-relaxed whitespace-pre-wrap break-words">${escapeHtml(u.bio)}</p>
              </div>
            ` : ''}

            ${u.banned ? `<div class="pt-2 border-t border-white/10 text-xs font-bold text-[#b3261e]"> Аккаунт заблокирован</div>` : ''}
          </div>

          ${u.id !== currentUserId ? `
            <div class="mx-3">
              <button onclick="toggleBlockUser('${u.id}')" class="w-full py-2 px-3 rounded-lg bg-[#141318] hover:bg-[#383a40] text-xs font-semibold text-left flex items-center justify-between transition ${isBlocked ? 'text-[#23a559]' : 'text-[#b3261e]'}">
                <span>${isBlocked ? 'Разблокировать пользователя' : 'Заблокировать (в чёрный список)'}</span>
                <span>${isBlocked ? '' : ''}</span>
              </button>
            </div>
          ` : ''}

          ${isAdmin() ? `
            <div class="mx-3 p-3 rounded-lg bg-[#141318] border border-[#7965e8]/40 space-y-2.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-[#949cf7]">Управление администратора</div>
              <div class="grid grid-cols-2 gap-1.5">
                <button onclick="adminToggleBadge('${u.id}','verified')" class="px-2 py-1.5 rounded text-[11px] font-semibold ${b.verified ? 'bg-sky-500 text-white' : 'bg-[#211f26] text-[#dbdee1] hover:bg-[#383a40]'}"> Галочка</button>
                <button onclick="adminToggleBadge('${u.id}','scam')" class="px-2 py-1.5 rounded text-[11px] font-semibold ${b.scam ? 'bg-[#b3261e] text-white' : 'bg-[#211f26] text-[#dbdee1] hover:bg-[#383a40]'}">SCAM</button>
              </div>
              ${u.role !== 'admin' ? `
                <button onclick="adminToggleBan('${u.id}')" class="w-full py-1.5 rounded text-xs font-bold ${u.banned ? 'bg-[#23a559] text-white' : 'bg-[#b3261e]/20 text-[#b3261e] hover:bg-[#b3261e]/30'}">${u.banned ? 'Разбанить' : 'Забанить аккаунт'}</button>
              ` : ''}
            </div>
          ` : ''}
        `;
      } else {
        const chat = chatsMap[infoTarget.id];
        if (!chat) return;
        const chatSig = JSON.stringify({
          id: chat.id, t: chat.title, h: chat.handle, d: chat.description,
          av: chat.avatarUrl, m: chat.members, a: chat.admins, mu: chat.muted,
          pub: chat.isPublic, ao: chat.adminsOnly, sp: chat.signPosts, sm: chat.slowModeSec,
          ic: chat.inviteCode, mode: infoPanelMode, mut: isChatMutedByUser(chat.id)
        });
        if (__lastInfoPanelSig === 'c:' + chatSig && c.querySelector('input:focus, textarea:focus')) return;
        if (__lastInfoPanelSig === 'c:' + chatSig) return;
        __lastInfoPanelSig = 'c:' + chatSig;
        c.className = 'flex-1 overflow-y-auto custom-scroll p-4 space-y-4';
        const canManage = isChatAdmin(chat);
        const owner = isChatOwner(chat);
        const isSys = isSystemChat(chat);
        const isMem = isChatMember(chat);
        const memberIds = isSys ? Object.keys(usersMap) : (chat.members || []);
        const memberObjs = memberIds.map(id => usersMap[id]).filter(Boolean);

        const showMembersTab = !isSys || (chat.type === 'group' && canManage);
        const showEditTab = !isSys && canManage;
        const navHtml = showMembersTab ? `
          <div class="grid ${showEditTab ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-lg bg-[#141318]">
            <button onclick="setInfoPanelMode('overview')" class="py-1.5 rounded text-[11px] font-semibold transition ${infoPanelMode === 'overview' ? 'hg-accent-bg text-white' : 'text-[#938f99]'}">Инфо</button>
            <button onclick="setInfoPanelMode('members')" class="py-1.5 rounded text-[11px] font-semibold transition ${infoPanelMode === 'members' ? 'hg-accent-bg text-white' : 'text-[#938f99]'}">Участники (${memberObjs.length})</button>
            ${showEditTab ? `<button onclick="setInfoPanelMode('edit')" class="py-1.5 rounded text-[11px] font-semibold transition ${infoPanelMode === 'edit' ? 'hg-accent-bg text-white' : 'text-[#938f99]'}">Настройки</button>` : ''}
          </div>
        ` : '';

        if (showMembersTab && infoPanelMode === 'members') {
          c.innerHTML = `
            ${navHtml}
            ${canManage ? `
              <div class="hg-invite">
                ${window.HGF ? window.HGF.inviteSelect(chat) : '<input id="addMemberInput" type="text" class="flex-1 px-3 py-2 rounded bg-[#141318] text-xs" />'}
                <button onclick="addMemberByUsername('${chat.id}')" class="hg-btn pri">Пригласить</button>
              </div>
            ` : ''}
            <div class="space-y-2">
              ${memberObjs.slice().sort((x, y) => ((chat.ownerId === y.id) - (chat.ownerId === x.id)) || (((chat.admins || []).includes(y.id)) - ((chat.admins || []).includes(x.id))) || String(x.displayName).localeCompare(String(y.displayName))).map(m => {
                const mOwner = chat.ownerId === m.id;
                const mAdmin = Array.isArray(chat.admins) && chat.admins.includes(m.id);
                const mMuted = Array.isArray(chat.muted) && chat.muted.includes(m.id);
                const roleTag = mOwner ? '<span class="hg-role own">Владелец</span>' : mAdmin ? '<span class="hg-role adm">Админ</span>' : '';
                const canAct = canManage && !mOwner && !ADMIN_IDS.includes(m.id) && m.id !== currentUserId;
                const mOpen = (window.__hgMemOpen || {})[m.id] ? 'open' : '';
                return `
                  <div class="hg-mem">
                    <div class="hg-mem-top" onclick="openUserProfile('${m.id}')">
                      ${avatarBoxHtml(m, 'w-11 h-11 rounded-full text-sm flex-shrink-0')}
                      <div class="hg-mem-info">
                        <div class="hg-mem-name"><span class="n">${escapeHtml(m.displayName)}</span>${renderBadges(m.badges, true)}${roleTag}</div>
                        <div class="hg-mem-sub">${escapeHtml(m.username)}${mMuted ? ' · в муте' : ''}</div>
                      </div>
                      <button class="hg-mem-at" title="Упомянуть" onclick="event.stopPropagation(); mentionParticipantInComposer('${escapeHtml(m.username)}')"></button>
                    </div>
                    ${canAct ? `
                      <details class="hg-mem-manage" ${mOpen} ontoggle="(window.__hgMemOpen=window.__hgMemOpen||{})['${m.id}']=this.open">
                        <summary><span>Управление</span><span></span></summary>
                        <div>
                          ${(owner || isAdmin()) ? `<button onclick="chatToggleAdmin('${chat.id}','${m.id}')" class="hg-btn sm">${mAdmin ? 'Снять админа' : 'Сделать админом'}</button>` : ''}
                          ${chat.type === 'group' ? `
                            <select id="muteDur_${m.id}">
                              <option value="0">Навсегда</option>
                              <option value="300">5 мин</option>
                              <option value="3600">1 час</option>
                              <option value="86400">24 часа</option>
                            </select>
                            <input id="muteReason_${m.id}" type="text" placeholder="Причина" />
                            <button onclick="chatMuteWithOptions('${chat.id}','${m.id}')" class="hg-btn sm">${mMuted ? 'Обновить / снять мут' : 'Мут'}</button>
                          ` : ''}
                          <button onclick="chatKickMember('${chat.id}','${m.id}')" class="hg-btn sm dng">Исключить</button>
                        </div>
                      </details>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `;
          return;
        }

        if (!isSys && infoPanelMode === 'edit' && canManage) {
          c.innerHTML = `
            ${navHtml}
            <div class="space-y-3">
              <div class="flex items-center gap-3">
                ${avatarBoxHtml(chat, 'w-14 h-14 rounded-full text-xl')}
                <div class="space-y-1.5">
                  <input id="editChatAvatarInput" type="file" accept="image/*" class="hidden" onchange="chatHandleEditAvatar(event, '${chat.id}')" />
                  <button onclick="chatTriggerEditAvatar()" class="px-3 py-1.5 rounded hg-accent-bg text-white text-xs font-bold">Сменить фото</button>
                  ${chat.avatarUrl ? `<button onclick="dbUpdate('hg_chats','${chat.id}',{avatarUrl:''})" class="block text-[11px] text-red-400 hover:underline">Удалить фото</button>` : ''}
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-[#938f99] mb-1">Название</label>
                <input id="editChatTitle" type="text" maxlength="48" value="${escapeHtml(chat.title)}" class="w-full px-3 py-2 rounded bg-[#141318] text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-[#938f99] mb-1">Публичный @тег</label>
                <input id="editChatHandle" type="text" maxlength="25" value="${escapeHtml(chat.handle || '')}" placeholder="@tag" class="w-full px-3 py-2 rounded bg-[#141318] text-xs focus:outline-none" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-[#938f99] mb-1">Описание</label>
                <textarea id="editChatDesc" rows="2" maxlength="200" class="w-full px-3 py-2 rounded bg-[#141318] text-xs resize-none focus:outline-none">${escapeHtml(chat.description || '')}</textarea>
              </div>
              <button onclick="saveChatSettings('${chat.id}')" class="w-full py-2.5 rounded hg-accent-bg text-white text-xs font-bold">Сохранить</button>
              <div class="pt-3 border-t border-[#141318] space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold">Публичный (виден в поиске)</span>
                  <button type="button" role="switch" aria-checked="${!!chat.isPublic}" onclick="chatToggleField('${chat.id}','isPublic')" class="hg-switch"></button>
                </div>
                ${chat.type === 'channel' ? `
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold">Подписывать посты автором</span>
                    <button type="button" role="switch" aria-checked="${chat.signPosts !== false}" onclick="chatToggleField('${chat.id}','signPosts')" class="hg-switch"></button>
                  </div>
                ` : `
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold">Только админы могут писать</span>
                    <button type="button" role="switch" aria-checked="${!!chat.adminsOnly}" onclick="chatToggleField('${chat.id}','adminsOnly')" class="hg-switch"></button>
                  </div>
                  <div class="space-y-1.5">
                    <div class="text-xs font-semibold">Медленный режим</div>
                    <div class="flex flex-wrap gap-1">
                      ${SLOW_MODE_OPTIONS.map(o => `<button onclick="chatSetSlowMode('${chat.id}',${o.sec})" class="px-2 py-1 rounded text-[10px] font-semibold ${(chat.slowModeSec || 0) === o.sec ? 'hg-accent-bg text-white' : 'bg-[#141318]'}">${o.label}</button>`).join('')}
                    </div>
                  </div>
                `}
              </div>
              ${(owner || isAdmin()) ? `
                <div class="pt-3 border-t border-[#141318]">
                  <button onclick="deleteCustomChat('${chat.id}')" class="w-full py-2.5 rounded bg-red-500/15 text-red-400 text-xs font-bold">Удалить ${chat.type === 'channel' ? 'канал' : 'группу'}</button>
                </div>
              ` : ''}
            </div>
          `;
          return;
        }

        c.innerHTML = `
          ${navHtml}
          <div class="text-center pt-2">
            ${avatarBoxHtml(chat, 'w-20 h-20 mx-auto rounded-full text-2xl mb-3')}
            <div class="font-bold text-lg flex items-center justify-center gap-1.5 flex-wrap">${escapeHtml(chat.title)}${renderBadges(chat.badges, false)}</div>
            <div class="text-xs hg-accent-text font-medium mt-0.5">${chat.type === 'channel' ? 'Канал' : 'Группа'}${chat.handle ? ' • @' + escapeHtml(chat.handle) : ''}</div>
            <div class="text-[11px] text-[#938f99] mt-1">${chat.type === 'channel' ? 'Подписчиков' : 'Участников'}: ${memberObjs.length} • ${chat.isPublic !== false ? 'Публичный' : 'Приватный'}</div>
            ${chat.slowModeSec > 0 ? `<div class="mt-1.5 inline-block px-2 py-0.5 rounded hg-accent-soft hg-accent-text text-[10px] font-bold">Slow Mode: ${chat.slowModeSec}с</div>` : ''}
            ${chat.description ? `<p class="mt-3 p-3 rounded-lg bg-[#141318] text-xs text-[#dbdee1] text-left">${escapeHtml(chat.description)}</p>` : ''}
          </div>
          ${(!isSys && chat.inviteCode && (isMem || canManage)) ? `
            <div class="p-3 rounded-lg bg-[#141318] space-y-2">
              <div class="text-[10px] font-bold uppercase tracking-wider text-[#938f99]">Код приглашения</div>
              <div class="flex items-center justify-between gap-2">
                <code class="text-sm font-bold tracking-wider hg-accent-text">${escapeHtml(chat.inviteCode)}</code>
                <div class="flex gap-1">
                  <button onclick="copyInviteCode('${escapeHtml(chat.inviteCode)}')" class="px-2.5 py-1 rounded hg-accent-bg text-white text-[11px] font-bold">Копировать</button>
                  ${canManage ? `<button onclick="regenerateInviteCode('${chat.id}')" title="Сбросить код" class="px-2 py-1 rounded bg-[#211f26] text-[11px]"></button>` : ''}
                </div>
              </div>
            </div>
          ` : ''}
          ${(!isSys && !isMem) ? `
            <button onclick="joinChatById('${chat.id}')" class="w-full py-2.5 rounded hg-accent-bg text-white text-xs font-bold">${chat.type === 'channel' ? 'Подписаться на канал' : 'Вступить в группу'}</button>
          ` : ''}
          <button onclick="toggleMuteChat('${chat.id}')" class="w-full py-2 rounded bg-[#141318] hover:bg-[#383a40] text-xs font-semibold transition">
            ${isChatMutedByUser(chat.id) ? `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 21h4"/></svg> Включить уведомления чата` : `<svg class="w-4 h-4 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5.4A6 6 0 0118 11v4M6 9v7.5l-1.5 2h12M10 21h4M4 4l16 16"/></svg> Заглушить уведомления чата`}
          </button>
          ${(!isSys && isMem && !owner) ? `
            <button onclick="leaveChat('${chat.id}')" class="w-full py-2 rounded bg-red-500/15 text-red-400 text-xs font-semibold">${chat.type === 'channel' ? 'Отписаться от канала' : 'Выйти из группы'}</button>
          ` : ''}
        `;
      }
    }

    const SETTINGS_TABS = [
      { id: 'profile',       label: 'Профиль',      icon: 'M12 11.5a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c0-3.5 3.4-5.8 7.5-5.8s7.5 2.3 7.5 5.8' },
      { id: 'appearance',    label: 'Оформление',   icon: 'M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2-.5-1 0-2 1.5-2h2a3 3 0 003-3c0-6-4-11-8-11zM7.5 11h.01M10 7.5h.01M15 7.5h.01' },
      { id: 'chats',         label: 'Чаты и ввод',  icon: 'M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4 3.5V17H5a2 2 0 01-2-2V7a2 2 0 012-2z' },
      { id: 'notifications', label: 'Уведомления',  icon: 'M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 21h4' },
      { id: 'privacy',       label: 'Приватность',  icon: 'M5 11V8a7 7 0 0114 0v3M5.5 11h13a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19.5v-7A1.5 1.5 0 015.5 11zM12 15v2.5' },
      { id: 'data',          label: 'Данные',       icon: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6' }
    ];

    window.openSettingsModal = function(tab) {
      if (tab) settingsTab = tab;
      document.getElementById('settingsModal').classList.remove('hidden');
      renderSettingsModal();
    };

    window.closeSettingsModal = function() {
      document.getElementById('settingsModal').classList.add('hidden');
    };

    window.setSettingsTab = function(tab) {
      settingsTab = tab;
      renderSettingsModal(true);
    };

    function syncSettingsSwitch(key) {
      const body = document.getElementById('settingsBody');
      if (!body) return;
      const checked = !!settings[key];
      body.querySelectorAll(`[data-hg-setting-switch="${CSS.escape(String(key))}"]`).forEach(el => el.setAttribute('aria-checked', String(checked)));
    }
    let __hgSettingsRenderFrame = 0;
    function scheduleSettingsRender() {
      if (__hgSettingsRenderFrame) return;
      __hgSettingsRenderFrame = requestAnimationFrame(() => {
        __hgSettingsRenderFrame = 0;
        const modal = document.getElementById('settingsModal');
        if (modal && !modal.classList.contains('hidden')) renderSettingsModal(true);
      });
    }
    window.toggleSetting = function(key) {
      settings[key] = !settings[key];
      saveSettings();
      syncSettingsSwitch(key);
    };

    window.setSetting = function(key, val) {
      settings[key] = val;
      saveSettings();
      syncSettingsSwitch(key);
      scheduleSettingsRender();
    };

    function switchRow(key, title, desc) {
      const checked = !!settings[key];
      return `
        <div class="flex items-center justify-between gap-4 py-3 border-b border-slate-200/80 dark:border-[#2e2b28] last:border-b-0">
          <div class="min-w-0">
            <div class="text-sm font-semibold">${title}</div>
            ${desc ? `<div class="text-xs text-slate-500 dark:text-[#8d887c] mt-0.5">${desc}</div>` : ''}
          </div>
          <button type="button" role="switch" data-hg-setting-switch="${key}" aria-checked="${checked}" onclick="toggleSetting('${key}')" class="hg-switch"></button>
        </div>
      `;
    }

    let __lastSettingsRenderSig = '';
    function renderSettingsModal(force = false) {
      const u = getCurrentUser();
      if (!u) return;
      const settingsBodyEl = document.getElementById('settingsBody');
      if (!force && settingsBodyEl && settingsBodyEl.querySelector('input:focus, textarea:focus, select:focus')) {
        return;
      }
      const snapSig = JSON.stringify({
        tab: settingsTab,
        u: {
          dn: u.displayName, in: u.initials, bio: u.bio, st: u.status, cst: u.customStatusText,
          av: u.avatarUrl, ac: u.avatarColor, bn: u.bannerUrl, bc: u.bannerColor, b: u.badges, ps: u.premiumStyle
        },
        s: {
          th: settings.theme, ac: settings.accent, cm: settings.compactMode, rm: settings.reduceMotion,
          se: settings.sendOnEnter, ae: settings.autoEmoticons, ts: settings.showTimestamps,
          rr: settings.showReadReceipts, ga: settings.showGroupAvatars, qr: settings.quickReaction,
          snd: settings.soundEnabled, vol: settings.soundVolume, tst: settings.toastEnabled,
          dnd: settings.dndMode, hp: settings.hidePreviews, pin: !!settings.pinCode, pt: settings.pinTimeoutSec,
          blk: settings.blockedUsers, hid: settings.hiddenChats
        },
        selRest: Array.from(selectedRestoreChats)
      });
      if (!force && __lastSettingsRenderSig === snapSig) return;
      __lastSettingsRenderSig = snapSig;

      const tabsEl = document.getElementById('settingsTabs');
      const settingsTabsMarkup = SETTINGS_TABS.map(t => {
        const active = t.id === settingsTab;
        return `
          <button onclick="setSettingsTab('${t.id}')" class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition text-left ${active ? 'hg-accent-bg text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#2b2930]'}">
            <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${t.icon}"/></svg>
            <span>${t.label}</span>
          </button>
        `;
      }).join('');
      const currentSettingsUser = getCurrentUser();
      if (currentSettingsUser && typeof hgIsPremium === 'function' && hgIsPremium(currentSettingsUser.badges)) {
        tabsEl.innerHTML = settingsTabsMarkup + `<button type="button" onclick="window.hgOpenCreatorStudio && window.hgOpenCreatorStudio()" class="hg-settings-creator flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition text-left"><span aria-hidden="true">✦</span><span>Creator Studio</span></button>`;
      } else {
        tabsEl.innerHTML = settingsTabsMarkup;
      }

      const supportsCssMask = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('-webkit-text-security', 'disc');
      const secretInputType = supportsCssMask ? 'text' : 'password';
      const secretInputClass = supportsCssMask ? 'hg-secret-input' : '';

      if (settingsTab === 'profile') {
        const curStatus = u.status || 'online';
        const bannerColors = ['#7965e8', '#eb459e', '#23a559', '#f0b132', '#00a8fc', '#9b59b6', '#18181b'];
        const isPremUser = hgIsPremium(u.badges);
        settingsBodyEl.innerHTML = `
          <div class="space-y-5">
            <div class="rounded-2xl overflow-hidden bg-[#141318] border border-[#211f26]">
              ${renderUserBannerBoxHtml(u, 'h-28', 'group', `<button type="button" onclick="triggerBannerUpload()" class="opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition absolute top-2.5 right-2.5 z-10 px-3 py-1.5 rounded-full bg-black/70 text-white text-[11px] font-semibold">Сменить баннер</button>`)}
              <div class="px-4 pb-4">
                <div class="flex items-end justify-between -mt-10 mb-3 relative z-10">
                  <div onclick="triggerAvatarUpload()" title="Нажмите, чтобы загрузить аватарку" class="relative group cursor-pointer inline-block">
                    ${avatarBoxHtml(u, 'w-20 h-20 rounded-full text-2xl ')}
                    <div class="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[10px] font-bold uppercase">Фото</div>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <input id="avatarFileInput" type="file" accept="image/*" class="hidden" onchange="handleAvatarUpload(event)" />
                    <input id="bannerFileInput" type="file" accept="image/*" class="hidden" onchange="handleBannerUpload(event)" />
                    <button type="button" onclick="triggerAvatarUpload()" class="px-3 py-1.5 rounded hg-accent-bg text-white text-xs font-semibold">Аватар</button>
                    <button type="button" onclick="triggerBannerUpload()" class="px-3 py-1.5 rounded bg-[#383a40] hover:bg-[#43464d] text-white text-xs font-semibold">Баннер</button>
                    ${u.avatarUrl ? `<button type="button" onclick="removeCustomAvatar()" class="px-2.5 py-1.5 rounded bg-red-500/15 text-red-400 text-xs font-semibold"> Фото</button>` : ''}
                    ${(u.bannerUrl || u.bannerColor) ? `<button type="button" onclick="removeCustomBanner()" class="px-2.5 py-1.5 rounded bg-red-500/15 text-red-400 text-xs font-semibold"> Баннер</button>` : ''}
                  </div>
                </div>

                <div class="font-bold text-base text-white flex items-center gap-1.5 flex-wrap">${escapeHtml(u.displayName)}${renderBadges(u.badges, false)}</div>
                <div class="text-xs text-[#938f99] font-medium">${escapeHtml(u.username)}</div>
                <div class="text-xs text-[#dbdee1] mt-1.5">${escapeHtml(u.bio || 'Расскажите о себе...')}</div>

                <div class="flex items-center gap-2 pt-3 mt-3 border-t border-[#211f26]">
                  <span class="text-[11px] text-[#938f99] font-semibold">Цвет баннера:</span>
                  <div class="flex flex-wrap gap-1.5">
                    ${bannerColors.map(col => `
                      <button type="button" onclick="saveProfileBannerColor('${col}')" class="w-5 h-5 rounded-full border ${u.bannerColor === col && !u.bannerUrl ? 'border-white scale-110' : 'border-transparent'}" style="background:${col}"></button>
                    `).join('')}
                  </div>
                </div>
                <div class="pt-3 mt-3 border-t border-[#211f26] flex items-center justify-between gap-2 flex-wrap">
                  <span class="text-xs text-[#938f99]">${isPremUser ? 'Premium активен' : 'Реакции, режим призрака, невидимка, папки и многое другое'}</span>
                  <button type="button" onclick="closeSettingsModal(); openPremium();" class="px-3.5 py-1.5 rounded-full hg-accent-bg text-white text-xs font-bold transition">${isPremUser ? 'Дизайн Premium' : 'Открыть Premium'}</button>
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Личные данные</div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="sm:col-span-2">
                  <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">Отображаемое имя</label>
                  <input id="setProfName" type="text" value="${escapeHtml(u.displayName)}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">Инициалы (до 2 симв.)</label>
                  <input id="setProfInitials" type="text" maxlength="2" value="${escapeHtml(u.initials)}" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm uppercase focus:outline-none" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">О себе (био)</label>
                <textarea id="setProfBio" rows="2" maxlength="160" placeholder="Пара слов о вас..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm resize-none focus:outline-none">${escapeHtml(u.bio || '')}</textarea>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1">Статус-подпись (например: На учёбе)</label>
                <div class="flex gap-2">
                  <input id="setProfStatusText" type="text" maxlength="60" value="${escapeHtml(u.customStatusText || settings.customStatusText || '')}" placeholder="Короткий статус рядом с именем..." class="flex-1 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-xs focus:outline-none" />
                  <button type="button" onclick="saveCustomStatusText()" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-200 dark:hover:bg-[#322f2b] text-xs font-semibold">ОК</button>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1.5">Статус</label>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  ${Object.entries(STATUS_META).map(([k, st]) => `
                    <button type="button" onclick="saveUserStatus('${k}')" class="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition ${curStatus === k ? 'hg-accent-border hg-accent-soft' : 'border-slate-200 dark:border-[#49454f] hover:bg-slate-100 dark:hover:bg-[#2b2930]'}">
                      <span class="w-2.5 h-2.5 rounded-full ${st.dot}"></span>
                      <span class="truncate">${st.label}</span>
                    </button>
                  `).join('')}
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-500 dark:text-[#8d887c] mb-1.5">Цвет аватара <span class="font-normal opacity-75">(если фото не загружено)</span></label>
                <div class="flex flex-wrap gap-2">
                  ${AVATAR_GRADIENTS.map(g => `
                    <button type="button" onclick="saveAvatarColor('${g}')" class="w-9 h-9 rounded-xl ${g} flex items-center justify-center text-white text-xs font-bold transition ${u.avatarColor === g ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#141318] ring-slate-900 dark:ring-white' : 'opacity-80 hover:opacity-100'}">
                      ${u.avatarColor === g ? '' : ''}
                    </button>
                  `).join('')}
                </div>
              </div>

              <button onclick="saveProfileDetails()" class="px-5 py-2.5 rounded-xl hg-accent-bg text-white text-xs font-bold transition">Сохранить профиль</button>
            </div>

            <details class="hg-pw" ${window.__hgPwOpen ? 'open' : ''} ontoggle="window.__hgPwOpen=this.open"><summary><svg class="w-5 h-5 flex-shrink-0 opacity-70" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11V8a7 7 0 0114 0v3M5.5 11h13a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19.5v-7A1.5 1.5 0 015.5 11zM12 15v2.5"/></svg><div><div class="t">Пароль</div><div class="s">Нажмите, чтобы изменить пароль</div></div><svg class="chev w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg></summary>
<form autocomplete="off" onsubmit="event.preventDefault(); changeUserPassword();" class="space-y-3 pt-3">
              <input type="text" name="hg_decoy_user" autocomplete="username" tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;" />
              
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input id="setOldPass" type="${secretInputType}" name="hg_old_pass" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Текущий пароль" class="${secretInputClass} px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
                <input id="setNewPass" type="${secretInputType}" name="hg_new_pass" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Новый пароль (от 4 симв.)" class="${secretInputClass} px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-sm focus:outline-none" />
              </div>
              <button type="submit" class="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-100 dark:hover:bg-[#2b2930] text-xs font-semibold transition">Обновить пароль</button>
            </form></details>
          </div>
        `;
        return;
      }

      if (settingsTab === 'appearance') {
        const P = Object.assign({ theme: '', accent: '#6750a4', font: 15 }, (() => { try { return JSON.parse(localStorage.getItem('dc_prefs')) || {}; } catch (e) { return {}; } })());
        const seeds = ['#6750a4', '#006a6a', '#0b6bcb', '#386a20', '#a8452a', '#984061', '#7d5700'];
        const themes = [['', 'Тёмная'], ['ash', 'Графит'], ['onyx', 'AMOLED'], ['light', 'Светлая'], ['auto', 'Авто']];
        settingsBodyEl.innerHTML = `
          <div class="space-y-7">
            <section>
              <h3 class="m3h">Тема</h3>
              <div class="flex flex-wrap gap-2">${themes.map(([k, l]) => `<button type="button" onclick="m3Set('theme','${k}')" class="m3chip ${(P.theme || '') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
            </section>
            <section>
              <h3 class="m3h">Цвет темы</h3>
              <div class="flex flex-wrap items-center gap-3">
                ${seeds.map(c => `<button type="button" onclick="m3Set('accent','${c}')" class="m3sw ${P.accent === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}
                ${true ? `<input type="color" value="${P.accent}" onchange="m3Set('accent',this.value)" class="m3col" title="Свой цвет">` : `<button type="button" class="m3col lock" onclick="openPremium()" title="Любой цвет — в Premium"><svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.5L9.75 6.25L14.5 8L9.75 9.75L8 14.5L6.25 9.75L1.5 8L6.25 6.25L8 1.5Z"/></svg></button>`}
              </div>
            </section>
            <section>
              <h3 class="m3h">Размер текста сообщений: <span id="m3fv">${P.font}</span> px</h3>
              <input type="range" min="12" max="20" step="1" value="${P.font}" oninput="m3Font(this.value)" class="w-full">
            </section>
            <section>
              ${switchRow('compactMode', 'Компактный режим', 'Меньше отступов в списке чатов и между сообщениями')}
              ${switchRow('reduceMotion', 'Уменьшить анимации', 'Отключает плавные переходы')}
            </section>
          </div>
        `;
        return;
      }

      if (settingsTab === 'chats') {
        settingsBodyEl.innerHTML = `
          <div class="space-y-5">
            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f]">
              ${switchRow('sendOnEnter', 'Отправлять по Enter', 'Если выключено — отправка по Ctrl+Enter, а Enter делает перенос строки')}
              ${switchRow('autoEmoticons', 'Автозамена смайлов', 'Превращает :) в 😊, :( в 😢, <3 в ❤️, :fire: в 🔥 при отправке')}
              ${switchRow('showTimestamps', 'Показывать время сообщений', 'Отображает время отправки в пузырях и списке чатов')}
              ${switchRow('showReadReceipts', 'Сигнальная чёрточка прочтения', 'Точка (·) растягивается в полоску (—), когда собеседник прочитал сообщение')}
              ${switchRow('showGroupAvatars', 'Аватары в групповых чатах', 'Показывать мини-аватары отправителей рядом с сообщениями')}
              ${switchRow('autoFocusInput', 'Автофокус поля ввода', 'Сразу ставить курсор в поле текста при открытии чата')}
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f]">
              <div class="text-sm font-semibold mb-1">Быстрая реакция по двойному клику</div>
              <div class="text-xs text-slate-500 dark:text-[#8d887c] mb-3">Дважды кликните по любому сообщению, чтобы мгновенно поставить выбранный эмодзи</div>
              <div class="flex flex-wrap gap-2">
                ${QUICK_REACTIONS.map(em => `
                  <button onclick="setSetting('quickReaction','${em}')" class="w-10 h-10 rounded-xl text-lg flex items-center justify-center border transition ${settings.quickReaction === em ? 'hg-accent-border hg-accent-soft' : 'border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930]'}">${em}</button>
                `).join('')}
              </div>
            </div>
            ${window.HGF ? window.HGF.foldersHtml() : ''}
          </div>
        `;
        return;
      }

      if (settingsTab === 'notifications') {
        settingsBodyEl.innerHTML = `
          <div class="space-y-5">
            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f]">
              ${switchRow('soundEnabled', 'Звуки сообщений', 'Воспроизводить мягкий сигнал при отправке и получении сообщений')}
              ${switchRow('toastEnabled', 'Всплывающие уведомления', 'Показывать системные плашки в правом верхнем углу')}
              ${switchRow('dndMode', 'Режим «Не беспокоить»', 'Временно заглушает все звуки и обычные уведомления')}
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="flex items-center justify-between text-xs font-semibold">
                <span>Громкость звуков</span>
                <span class="hg-accent-text">${settings.soundVolume}%</span>
              </div>
              <input type="range" min="0" max="100" step="5" value="${settings.soundVolume}" oninput="setSetting('soundVolume', Number(this.value))" class="w-full accent-[#7965e8]" />
              <div class="flex gap-2 pt-1">
                <button onclick="testNotificationSound('send')" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930] text-xs font-semibold transition">Проверить (отправка)</button>
                <button onclick="testNotificationSound('receive')" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930] text-xs font-semibold transition">Проверить (входящее)</button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (settingsTab === 'privacy') {
        const blockedList = settings.blockedUsers.map(id => usersMap[id]).filter(Boolean);
        settingsBodyEl.innerHTML = `
          <div class="space-y-5">
            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f]">
              ${switchRow('hidePreviews', 'Скрывать текст в списке чатов', 'Вместо последнего сообщения слева будет отображаться «Сообщение скрыто»')}
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <div class="text-sm font-semibold">PIN-блокировка экрана</div>
                  <div class="text-xs text-slate-500 dark:text-[#8d887c] mt-0.5">${settings.pinCode
                    ? ((Number(settings.pinTimeoutSec) || 0) === 0
                        ? 'Код-пароль активен. Запрашивается при каждом входе/перезагрузке.'
                        : `Код-пароль активен. Повторный ввод раз в ${(PIN_TIMEOUT_OPTIONS.find(o => o.sec === Number(settings.pinTimeoutSec))?.label || '').toLowerCase()}.`)
                    : 'Защитите мессенджер 4-значным кодом доступа.'}</div>
                </div>
                ${settings.pinCode ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-500">Вкл</span>` : ''}
              </div>
              <div class="flex flex-wrap gap-2">
                <input id="setPinInput" type="${secretInputType}" name="hg_pin_code" autocomplete="off" inputmode="numeric" maxlength="4" placeholder="4 цифры (напр. 1234)" class="${secretInputClass} w-44 px-3.5 py-2 rounded-xl bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#49454f] text-sm tracking-widest focus:outline-none" />
                <button onclick="savePinCode()" class="px-4 py-2 rounded-xl hg-accent-bg text-white text-xs font-bold transition">${settings.pinCode ? 'Изменить PIN' : 'Установить PIN'}</button>
                ${settings.pinCode ? `
                  <button onclick="lockScreenNow()" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] text-xs font-semibold hover:bg-slate-200/60 dark:hover:bg-[#2b2930] transition">Заблокировать</button>
                  <button onclick="removePinCode()" class="px-3.5 py-2 rounded-xl bg-red-500/10 text-red-500 text-xs font-semibold hover:bg-red-500/20 transition">Отключить</button>
                ` : ''}
              </div>
              ${settings.pinCode ? `
                <div class="pt-2.5 border-t border-slate-200/80 dark:border-[#49454f] space-y-2">
                  <div class="text-xs font-semibold">Частота запроса PIN-кода</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${PIN_TIMEOUT_OPTIONS.map(o => `
                      <button type="button" onclick="setPinTimeout(${o.sec})" class="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${(Number(settings.pinTimeoutSec) || 0) === o.sec ? 'hg-accent-border hg-accent-soft hg-accent-text' : 'border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930]'}">${o.label}</button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="flex items-center justify-between">
                <div class="text-sm font-semibold">Чёрный список (${blockedList.length})</div>
                <span class="text-[11px] text-slate-500 dark:text-[#8d887c]">Блокировка доступна в профиле пользователя</span>
              </div>
              ${blockedList.length ? `
                <div class="space-y-2">
                  ${blockedList.map(bu => `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#49454f]">
                      <div class="flex items-center gap-2.5 min-w-0">
                        ${avatarBoxHtml(bu, 'w-8 h-8 rounded-lg text-xs')}
                        <div class="min-w-0">
                          <div class="text-xs font-semibold truncate">${escapeHtml(bu.displayName)}</div>
                          <div class="text-[11px] text-slate-500 dark:text-[#8d887c]">${escapeHtml(bu.username)}</div>
                        </div>
                      </div>
                      <button onclick="toggleBlockUser('${bu.id}')" class="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-semibold hover:bg-emerald-500/25 transition">Убрать</button>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="text-xs text-slate-500 dark:text-[#8d887c]">Список пуст.</div>`}
            </div>
          </div>
        `;
        return;
      }

      if (settingsTab === 'data') {
        const usersCount = Object.keys(usersMap).length;
        const chatsCount = Object.keys(chatsMap).length;
        const msgsCount = messagesList.length;
        settingsBodyEl.innerHTML = `
          <div class="space-y-5">
            <div class="grid grid-cols-3 gap-2.5">
              <div class="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-center">
                <div class="font-display text-2xl font-extrabold hg-accent-text">${usersCount}</div>
                <div class="text-[11px] text-slate-500 dark:text-[#8d887c] mt-0.5">Пользователей</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-center">
                <div class="font-display text-2xl font-extrabold hg-accent-text">${chatsCount}</div>
                <div class="text-[11px] text-slate-500 dark:text-[#8d887c] mt-0.5">Чатов</div>
              </div>
              <div class="p-3.5 rounded-2xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] text-center">
                <div class="font-display text-2xl font-extrabold hg-accent-text">${msgsCount}</div>
                <div class="text-[11px] text-slate-500 dark:text-[#8d887c] mt-0.5">Сообщений</div>
              </div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-2.5">
              <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Режим синхронизации</div>
              <div class="text-sm font-semibold">${useCloud ? ' База данных MySQL (Джино • api.php)' : ' Локальное хранилище браузера'}</div>
              <div class="text-xs text-slate-500 dark:text-[#8d887c]">Приложение ID: <code class="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">${escapeHtml(appId)}</code></div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Скрытые (удалённые из списка) чаты</div>
                ${(() => {
                  const hIds = getAllHiddenChatIds();
                  if (!hIds.length) return '';
                  const allSel = selectedRestoreChats.size === hIds.length;
                  return `<button type="button" onclick="toggleSelectAllRestoreChats()" class="text-[11px] font-semibold hg-accent-text hover:underline">${allSel ? 'Снять выделение' : 'Выбрать все (' + hIds.length + ')'}</button>`;
                })()}
              </div>
              ${(() => {
                const hIds = getAllHiddenChatIds();
                if (!hIds.length) {
                  return `<div class="text-xs text-slate-500 dark:text-[#8d887c]">Нет скрытых чатов, групп или каналов.</div>`;
                }
                return `
                  <div class="max-h-48 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                    ${hIds.map(id => {
                      const ch = chatsMap[id];
                      const meta = getChatMeta(ch);
                      const checked = selectedRestoreChats.has(id);
                      const kindLabel = ch.type === 'dm' ? 'Личный чат' : (ch.type === 'channel' ? 'Канал' : 'Группа');
                      return `
                        <div onclick="toggleRestoreChatSelect('${id}')" class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl cursor-pointer border transition ${checked ? 'hg-accent-border hg-accent-soft' : 'bg-white dark:bg-[#141318] border-slate-200 dark:border-[#49454f] hover:bg-slate-50 dark:hover:bg-[#2b2930]'}">
                          <div class="flex items-center gap-2.5 min-w-0">
                            ${avatarBoxHtml(meta, 'w-8 h-8 rounded-lg text-xs')}
                            <div class="min-w-0">
                              <div class="text-xs font-semibold truncate">${escapeHtml(meta.title)}</div>
                              <div class="text-[10px] text-slate-500 dark:text-[#8d887c] truncate">${kindLabel}</div>
                            </div>
                          </div>
                          <span class="w-5 h-5 rounded flex items-center justify-center text-xs font-bold flex-shrink-0 ${checked ? 'hg-accent-bg text-white' : 'border border-slate-400 dark:border-[#5a564b]'}">${checked ? '' : ''}</span>
                        </div>
                      `;
                    }).join('')}
                  </div>
                  <div class="flex flex-wrap gap-2 pt-1">
                    <button type="button" onclick="restoreSelectedHiddenChats()" class="px-4 py-2 rounded-xl hg-accent-bg text-white text-xs font-bold transition ${selectedRestoreChats.size === 0 ? 'opacity-50' : ''}">Восстановить выбранные${selectedRestoreChats.size > 0 ? ' (' + selectedRestoreChats.size + ')' : ''}</button>
                    <button type="button" onclick="restoreHiddenChats()" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930] text-xs font-semibold transition">Восстановить все</button>
                  </div>
                `;
              })()}
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-2.5">
              <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Правовая информация и авторы</div>
              <div class="flex flex-col gap-2 pt-1 text-xs font-semibold">
                <a href="#" onclick="event.preventDefault();openLegalInfo('privacy')" class="hg-accent-text hover:underline">
                  Политика конфиденциальности HYPERMES 
                </a>
                <a href="#" onclick="event.preventDefault();openLegalInfo('authors')" class="hg-accent-text hover:underline">
                  Информация о владельце мессенджера HYPERMES 
                </a>
              </div>
            </div>

            <div class="p-4 rounded-2xl bg-slate-100/70 dark:bg-[#262421] border border-slate-200 dark:border-[#49454f] space-y-3">
              <div class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8d887c]">Экспорт и сброс</div>
              <div class="flex flex-wrap gap-2">
                <button onclick="exportChatsJson()" class="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#49454f] hover:bg-slate-200/60 dark:hover:bg-[#2b2930] text-xs font-semibold transition">Скачать экспорт чатов (.json)</button>
                <button onclick="resetAllSettings()" class="px-4 py-2.5 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 text-xs font-bold transition">Сбросить настройки по умолчанию</button>
              </div>
            </div>
          </div>
        `;
      }
    }

    window.saveProfileDetails = async function() {
      const name = document.getElementById('setProfName').value.trim();
      const initials = document.getElementById('setProfInitials').value.trim().toUpperCase().slice(0, 2);
      const bio = document.getElementById('setProfBio').value.trim();
      if (!name) { showToast('Имя не может быть пустым', 'error'); return; }
      await dbUpdate('hg_users', currentUserId, {
        displayName: name,
        initials: initials || name.slice(0, 2).toUpperCase(),
        bio
      });
      showToast('Профиль обновлён', 'success');
    };

    window.saveUserStatus = async function(status) {
      await dbUpdate('hg_users', currentUserId, { status });
      showToast(`Статус: ${STATUS_META[status]?.label || status}`, 'success');
    };

    window.saveAvatarColor = async function(avatarColor) {
      await dbUpdate('hg_users', currentUserId, { avatarColor });
      showToast('Цвет аватара обновлён', 'success');
    };

    window.triggerAvatarUpload = function() {
      const inp = document.getElementById('avatarFileInput');
      if (inp) {
        inp.value = '';
        inp.click();
      }
    };

    window.handleAvatarUpload = function(e) {
      const file = e.target?.files?.[0];
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        showToast('Выберите файл изображения (JPG, PNG, WebP)', 'error');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        showToast('Файл слишком большой (макс. 15 МБ)', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = function(ev) {
        const img = new Image();
        img.onload = async function() {
          try {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');

            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
            await dbUpdate('hg_users', currentUserId, { avatarUrl: dataUrl });
            showToast('Аватарка загружена!', 'success');
          } catch (err) {
            console.error(err);
            showToast('Не удалось обработать изображение', 'error');
          }
        };
        img.onerror = function() {
          showToast('Не удалось прочитать изображение', 'error');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };

    window.removeCustomAvatar = async function() {
      await dbUpdate('hg_users', currentUserId, { avatarUrl: '' });
      showToast('Фото удалено, возвращены инициалы');
    };

    window.triggerBannerUpload = function() {
      const inp = document.getElementById('bannerFileInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.handleBannerUpload = function(e) {
      const file = e.target?.files?.[0];
      if (!file || !file.type?.startsWith('image/')) {
        showToast('Выберите изображение для баннера', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = function(ev) {
        const img = new Image();
        img.onload = async function() {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 760;
            canvas.height = 260;
            const ctx = canvas.getContext('2d');
            const scale = Math.max(760 / img.width, 260 / img.height);
            const w = img.width * scale, h = img.height * scale;
            ctx.drawImage(img, (760 - w) / 2, (260 - h) / 2, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
            try { localStorage.setItem('dc_banner_' + currentUserId, dataUrl); } catch (err) {}
            if (usersMap[currentUserId]) {
              usersMap[currentUserId].bannerUrl = dataUrl;
              usersMap[currentUserId].bannerColor = '';
            }
            renderIfLoggedIn();
            await dbUpdate('hg_users', currentUserId, { bannerUrl: dataUrl, bannerColor: '' });
            showToast('Баннер профиля обновлён!', 'success');
          } catch (err) {
            console.warn('Banner save error:', err);
            showToast('Не удалось сохранить баннер', 'error');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };

    window.saveProfileBannerColor = async function(color) {
      localStorage.setItem('dc_banner_' + currentUserId, color);
      await dbUpdate('hg_users', currentUserId, { bannerColor: color, bannerUrl: '' });
      showToast('Цвет баннера обновлён', 'success');
    };

    window.removeCustomBanner = async function() {
      localStorage.removeItem('dc_banner_' + currentUserId);
      await dbUpdate('hg_users', currentUserId, { bannerUrl: '', bannerColor: '' });
      showToast('Баннер сброшен');
    };

    window.changeUserPassword = async function() {
      const u = getCurrentUser();
      const oldP = document.getElementById('setOldPass').value;
      const newP = document.getElementById('setNewPass').value;
      let ok = false;
      if (u.passHash) ok = (await hashPassword(oldP, u.salt || '')) === u.passHash;
      else if (u.password) ok = u.password === oldP;
      if (!ok) { showToast('Текущий пароль неверен', 'error'); return; }
      if (newP.length < 4) { showToast('Новый пароль должен быть не короче 4 символов', 'error'); return; }
      const salt = newSalt();
      await dbUpdate('hg_users', currentUserId, { passHash: await hashPassword(newP, salt), salt, password: '' });
      document.getElementById('setOldPass').value = '';
      document.getElementById('setNewPass').value = '';
      showToast('Пароль успешно изменён', 'success');
    };

    window.testNotificationSound = function(kind) {
      const prevDnd = settings.dndMode;
      const prevEn = settings.soundEnabled;
      settings.dndMode = false;
      settings.soundEnabled = true;
      playSound(kind);
      settings.dndMode = prevDnd;
      settings.soundEnabled = prevEn;
    };

    window.savePinCode = function() {
      const val = document.getElementById('setPinInput').value.trim();
      if (!/^\d{4}$/.test(val)) {
        showToast('PIN должен состоять ровно из 4 цифр', 'error');
        return;
      }
      settings.pinCode = val;
      markPinUnlockedNow();
      saveSettings();
      renderSettingsModal();
      showToast('PIN-код установлен', 'success');
    };

    window.setPinTimeout = function(sec) {
      settings.pinTimeoutSec = Number(sec) || 0;
      if (settings.pinTimeoutSec > 0) markPinUnlockedNow();
      saveSettings();
      renderSettingsModal();
      const lbl = PIN_TIMEOUT_OPTIONS.find(o => o.sec === settings.pinTimeoutSec)?.label || '';
      showToast(`Запрос PIN: ${lbl.toLowerCase()}`, 'success');
    };

    window.removePinCode = function() {
      settings.pinCode = '';
      clearPinUnlockState();
      saveSettings();
      renderSettingsModal();
      showToast('PIN-блокировка отключена');
    };

    window.exportChatsJson = function() {
      const payload = {
        exportedAt: new Date().toISOString(),
        account: getCurrentUser()?.username,
        chats: Object.values(chatsMap).filter(c => c.type !== 'dm' || (c.participants || []).includes(currentUserId)),
        messages: messagesList
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hypermes-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Экспорт чатов скачан', 'success');
    };

    window.resetAllSettings = function() {
      settings = { ...DEFAULT_SETTINGS, blockedUsers: [] };
      saveSettings();
      renderSettingsModal();
      showToast('Настройки сброшены по умолчанию', 'success');
    };

    window.openAdminModal = function() {
      if (!isAdmin()) return;
      document.getElementById('adminModal').classList.remove('hidden');
      renderAdminModal();
    };

    window.closeAdminModal = function() {
      document.getElementById('adminModal').classList.add('hidden');
    };

    window.setAdminTab = function(tab) {
      adminTab = tab;
      [['adminTabUsers', 'users'], ['adminTabChats', 'chats'], ['adminTabBroadcast', 'broadcast']].forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.className = tab === key
          ? 'px-3.5 py-2 rounded-xl text-xs font-semibold hg-accent-bg text-white'
          : 'px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 dark:text-[#8d887c] hover:bg-slate-100 dark:hover:bg-[#2b2930]';
      });
      renderAdminModal();
    };

    function renderAdminModal() {
      const adminBodyEl = document.getElementById('adminModalBody');
      if (adminTab === 'chats') {
        const list = Object.values(chatsMap).filter(c => c.type === 'group' || c.type === 'channel');
        adminBodyEl.innerHTML = `
          <div class="space-y-2.5">
            ${list.map(c => {
              const b = c.badges || {};
              return `
                <div class="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-[#2b2930] border border-slate-200 dark:border-[#49454f] space-y-2.5">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-2.5 min-w-0">
                      ${avatarBoxHtml(c, 'w-10 h-10 rounded-xl text-xs')}
                      <div class="min-w-0">
                        <div class="font-semibold text-sm flex items-center gap-1 truncate">${escapeHtml(c.title)}${renderBadges(b, true)}</div>
                        <div class="text-xs text-slate-500 dark:text-[#8d887c]">${c.type === 'channel' ? 'Канал' : 'Группа'}${c.handle ? ' • @' + escapeHtml(c.handle) : ''} • Участников: ${getChatMemberCount(c)}</div>
                      </div>
                    </div>
                    ${!isSystemChat(c) ? `<button onclick="deleteCustomChat('${c.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-500/15 text-red-500">Удалить</button>` : '<span class="px-2.5 py-1 rounded-lg hg-accent-soft hg-accent-text text-[11px] font-bold">Системный</span>'}
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <button onclick="adminToggleChatBadge('${c.id}','verified')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${b.verified ? 'bg-sky-500 text-white border-sky-500' : 'border-slate-300 dark:border-[#403b36]'}"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Галочка</span></button>
                    <button onclick="adminToggleChatBadge('${c.id}','scam')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${b.scam ? 'bg-red-500 text-white border-red-500' : 'border-slate-300 dark:border-[#403b36]'}"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9.5 16.5h-19zM12 10v4.5M12 17.5v.01"/></svg><span>SCAM</span></button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
        return;
      }

      if (adminTab === 'broadcast') {
        adminBodyEl.innerHTML = `
          <div class="space-y-3">
            <div class="p-3 rounded-2xl hg-accent-soft border hg-accent-border text-xs"> Сообщение будет опубликовано от имени <b>Hypermes</b> в канале «Новости HYPERMES».</div>
            <textarea id="broadcastInput" rows="4" placeholder="Введите текст новости или объявления..." class="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#262421] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"></textarea>
            <button onclick="sendAdminBroadcast()" class="w-full py-3 rounded-xl hg-accent-bg text-white font-semibold text-sm">Опубликовать в Новости</button>
          </div>
        `;
        return;
      }

      const q = adminSearch.toLowerCase();
      const users = Object.values(usersMap).filter(u =>
        u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
      );

      adminBodyEl.innerHTML = `
        <input type="text" value="${escapeHtml(adminSearch)}" oninput="window.setAdminSearch(this.value)" placeholder="Поиск пользователя по имени или @нику..." class="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#262421] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60" />
        <div class="space-y-2.5">
          ${users.map(u => {
            const b = u.badges || {};
            return `
              <div class="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-[#2b2930] border border-slate-200 dark:border-[#49454f] space-y-2.5">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2.5">
                    ${avatarBoxHtml(u, 'w-10 h-10 rounded-xl text-xs')}
                    <div>
                      <div class="font-semibold text-sm flex items-center gap-1">${escapeHtml(u.displayName)}${renderBadges(b, true)}</div>
                      <div class="text-xs text-slate-500 dark:text-[#8d887c]">${escapeHtml(u.username)}</div>
                    </div>
                  </div>
                  ${u.role !== 'admin' ? `
                    <button onclick="adminToggleBan('${u.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${u.banned ? 'bg-emerald-500 text-white' : 'bg-red-500/15 text-red-500'}">${u.banned ? `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M8 11V7.5a4 4 0 017.6-1.7M6 11h12a1.5 1.5 0 011.5 1.5v7A1.5 1.5 0 0118 21H6a1.5 1.5 0 01-1.5-1.5v-7A1.5 1.5 0 016 11zM12 15v2.4"/></svg> Разбанить` : `<svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8"/></svg> Бан`}</button>
                  ` : '<span class="px-2.5 py-1 rounded-lg hg-accent-soft hg-accent-text text-[11px] font-bold">Админ</span>'}
                </div>

                <div class="flex flex-wrap gap-1.5">
                  <button onclick="adminToggleBadge('${u.id}','verified')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${b.verified ? 'bg-sky-500 text-white border-sky-500' : 'border-slate-300 dark:border-[#403b36]'}"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Галочка</span></button>
                  <button onclick="adminToggleBadge('${u.id}','scam')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${b.scam ? 'bg-red-500 text-white border-red-500' : 'border-slate-300 dark:border-[#403b36]'}"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9.5 16.5h-19zM12 10v4.5M12 17.5v.01"/></svg><span>SCAM</span></button>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-semibold ${hgIsPremium(b) ? 'hg-accent-text' : ''}"> Premium${hgIsPremium(b) ? (b.premiumUntil ? ' до ' + new Date(b.premiumUntil).toLocaleDateString('ru-RU') : ' навсегда') : ''}</span>
                  <button onclick="adminSetPremium('${u.id}',30)" class="adm-prem-b">+30 дней</button>
                  <button onclick="adminSetPremium('${u.id}',365)" class="adm-prem-b">+1 год</button>
                  <button onclick="adminSetPremium('${u.id}',0)" class="adm-prem-b">Навсегда</button>
                  <button onclick="adminSetPremium('${u.id}',-1)" class="adm-prem-b off">Снять</button>
                </div>

                <div class="flex gap-2">
                  <input id="title_${u.id}" type="text" value="${escapeHtml(u.customTitle || '')}" placeholder="Кастомный титул (например: VIP Партнер)" class="flex-1 px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#141318] border border-slate-200 dark:border-[#49454f] focus:outline-none" />
                  <button onclick="adminSaveTitle('${u.id}')" class="px-3 py-1.5 rounded-xl hg-accent-bg text-white text-xs font-semibold">ОК</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    window.setAdminSearch = function(val) {
      adminSearch = val;
      renderAdminModal();
    };

    window.adminToggleChatBadge = async function(chatId, badgeKey) {
      if (!isAdmin() || !chatsMap[chatId]) return;
      const badges = { ...(chatsMap[chatId].badges || {}) };
      badges[badgeKey] = !badges[badgeKey];
      await dbUpdate('hg_chats', chatId, { badges });
      showToast('Значок чата обновлён', 'success');
    };

    window.adminSetPremium = async function(userId, days) {
      if (!isAdmin() || !usersMap[userId]) return;
      const badges = { ...(usersMap[userId].badges || {}) };
      if (days === -1) { delete badges.premium; delete badges.premiumUntil; }
      else {
        badges.premium = true;
        const base = (badges.premiumUntil && badges.premiumUntil > Date.now()) ? badges.premiumUntil : Date.now();
        badges.premiumUntil = days === 0 ? 0 : base + days * 86400000;
      }
      await dbUpdate('hg_users', userId, { badges });
      showToast(days === -1 ? 'Premium снят' : 'Premium выдан', 'success');
    };

    window.adminToggleBadge = async function(userId, badgeKey) {
      if (!isAdmin() || !usersMap[userId]) return;
      const badges = { ...(usersMap[userId].badges || {}) };
      badges[badgeKey] = !badges[badgeKey];
      await dbUpdate('hg_users', userId, { badges });
      showToast('Статус значка обновлен', 'success');
    };

    window.adminToggleBan = async function(userId) {
      if (!isAdmin() || !usersMap[userId] || usersMap[userId].role === 'admin') return;
      const banned = !usersMap[userId].banned;
      await dbUpdate('hg_users', userId, { banned });
      showToast(banned ? 'Пользователь заблокирован ' : 'Пользователь разблокирован ', banned ? 'error' : 'success');
    };

    window.adminSaveTitle = async function(userId) {
      if (!isAdmin()) return;
      const val = document.getElementById('title_' + userId).value.trim();
      await dbUpdate('hg_users', userId, { customTitle: val });
      showToast('Титул обновлен', 'success');
    };

    window.sendAdminBroadcast = async function() {
      if (!isAdmin()) return;
      const text = document.getElementById('broadcastInput').value.trim();
      if (!text) return;
      const id = 'm_news_' + Date.now();
      await dbSet('hg_messages', id, {
        id,
        chatId: 'news_channel',
        senderId: 'hypergram',
        text,
        replyToId: null,
        reactions: {},
        timestamp: Date.now(),
        readBy: ['hypergram']
      });
      closeAdminModal();
      selectChat('news_channel');
      showToast('Новость опубликована! ', 'success');
    };

    window.toggleTheme = function() {
      settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
      saveSettings();
    };

    window.openDrawer = function() {
      document.getElementById('drawerOverlay').classList.remove('hidden');
      document.getElementById('mainDrawer').classList.remove('-translate-x-full');
    };

    window.closeDrawer = function() {
      document.getElementById('drawerOverlay').classList.add('hidden');
      document.getElementById('mainDrawer').classList.add('-translate-x-full');
    };

    window.toggleEmojiPopover = function(e) {
      e.stopPropagation();
      document.getElementById('emojiPopover').classList.toggle('hidden');
    };

    window.insertEmoji = function(emoji) {
      const input = document.getElementById('messageInput');
      input.value += emoji;
      input.focus();
    };

    document.getElementById('emojiGrid').innerHTML = EMOJIS.map(e =>
      `<button type="button" onclick="insertEmoji('${e}')" class="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#49454f]">${e}</button>`
    ).join('');

    const msgInputEl = document.getElementById('messageInput');
    msgInputEl.addEventListener('input', () => {
      if (msgInputEl.value.trim().length > 0) notifyTyping(true);
      else notifyTyping(false);
    });
    msgInputEl.addEventListener('blur', () => notifyTyping(false));
    msgInputEl.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && (item.type.startsWith('image/') || item.type.startsWith('video/'))) {
          const f = item.getAsFile();
          if (f) { e.preventDefault(); attachMediaFile(f); break; }
        }
      }
    });
    const chatAreaEl = document.getElementById('chatArea');
    chatAreaEl.addEventListener('dragover', (e) => { e.preventDefault(); });
    chatAreaEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (f && (f.type.startsWith('image/') || f.type.startsWith('video/'))) attachMediaFile(f);
    });
    function handleLeaveSite() {
      notifyTyping(false);
      updateMyPresence(false, true);
    }
    window.addEventListener('beforeunload', handleLeaveSite);
    window.addEventListener('pagehide', handleLeaveSite);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        notifyTyping(false);
        updateMyPresence(false, true);
        syncPushPresenceState();
      } else {
        updateMyPresence(true, true);
        syncPushPresenceState();
        if (currentUserId && settings.pinCode && (Number(settings.pinTimeoutSec) || 0) > 0 && isPinRequiredNow(currentUserId)) {
          lockScreenNow(false);
        } else {
          markActiveChatAsRead();
        }
      }
    });
    window.addEventListener('focus', () => {
      updateMyPresence(true, false);
      markActiveChatAsRead();
    });
    document.getElementById('chatArea').addEventListener('pointerdown', () => markActiveChatAsRead());
    ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, touchPinActivity, { passive: true }));

    setInterval(() => {
      if (!currentUserId) return;
      if (!document.hidden) {
        updateMyPresence(true, false);
      }
      const timeoutSec = Number(settings.pinTimeoutSec) || 0;
      const pinScreen = document.getElementById('pinLockScreen');
      if (settings.pinCode && timeoutSec > 0 && pinScreen && pinScreen.classList.contains('hidden')) {
        if ((Date.now() - lastUserActivityAt) >= timeoutSec * 1000) {
          lockScreenNow(true);
        }
      }
      updateActiveChatHeaderStatus();
      renderChatList();
      /* rightInfoPanel updates reactively on data snapshots without 1.5s DOM rebuild flicker */
    }, 1500);

    msgInputEl.addEventListener('keydown', (e) => {
      if (settings.sendOnEnter) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      } else {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          sendMessage();
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!document.getElementById('pinLockScreen').classList.contains('hidden')) {
        if (/^\d$/.test(e.key)) pinPress(e.key);
        else if (e.key === 'Backspace') pinBackspace();
        return;
      }
      if (e.key === 'Escape') {
        document.getElementById('chatContextMenu')?.classList.add('hidden');
        closeForwardModal();
        closePollModal();
        closeConfirmChatModal();
        closeMediaLightbox();
        closeCreateChatModal();
        closeSettingsModal();
        closeAdminModal();
        closeDrawer();
        if (inChatSearchOpen) toggleChatSearch(false);
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#msgContextMenu')) document.getElementById('msgContextMenu').classList.add('hidden');
      if (!e.target.closest('#chatContextMenu')) document.getElementById('chatContextMenu')?.classList.add('hidden');
      if (!e.target.closest('#emojiPopover') && !e.target.closest('#btnEmoji')) document.getElementById('emojiPopover').classList.add('hidden');
    });

    let __lastAttachToggleAt = 0;
    window.toggleAttachPopover = function(e) {
      if (e) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      }
      const now = Date.now();
      if (now - __lastAttachToggleAt < 120) return;
      __lastAttachToggleAt = now;
      document.getElementById('emojiPopover')?.classList.add('hidden');
      const pop = document.getElementById('attachPlusPopover');
      if (pop) pop.classList.toggle('hidden');
    };
    window.closeAttachPopover = function() {
      document.getElementById('attachPlusPopover')?.classList.add('hidden');
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#attachPlusPopover') && !e.target.closest('#btnAttachPlus')) {
        document.getElementById('attachPlusPopover')?.classList.add('hidden');
      }
    });

    window.triggerChatDocSelect = function() {
      const inp = document.getElementById('docFileInput');
      if (inp) { inp.value = ''; inp.click(); }
    };

    window.handleChatDocSelect = async function(e) {
      const file = e.target?.files?.[0];
      if (!file || !activeChatId || !currentUserId) return;
      if (file.size > 700 * 1024) {
        showToast('Максимальный размер файла — 700 КБ', 'error');
        return;
      }
      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) { if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error'); return; }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const id = 'm_doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        await dbSet('hg_messages', id, {
          id,
          chatId: activeChatId,
          senderId: currentUserId,
          text: '',
          fileAttachment: { name: file.name, url: dataUrl, sizeLabel: formatFileSize(file.size) },
          replyToId: replyToMsgId,
          reactions: {},
          timestamp: Date.now(),
          readBy: [currentUserId],
          views: chat?.type === 'channel' ? [currentUserId] : []
        });
        cancelReply();
        playSound('send');
        triggerPushWorkerForMessage(id);
        showToast('Файл отправлен', 'success');
      } catch (err) {
        showToast('Не удалось отправить файл', 'error');
      }
    };

    window.sendStickerMsg = async function(sticker) {
      document.getElementById('emojiPopover')?.classList.add('hidden');
      if (!activeChatId || !currentUserId) return;
      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) { if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error'); return; }
      const id = 'm_stk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      await dbSet('hg_messages', id, {
        id,
        chatId: activeChatId,
        senderId: currentUserId,
        text: '',
        sticker,
        replyToId: replyToMsgId,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chat?.type === 'channel' ? [currentUserId] : []
      });
      cancelReply();
      playSound('send');
      triggerPushWorkerForMessage(id);
    };

    window.openCodeSnippetModal = async function() {
      const code = await window.hgM3Prompt({
        title: 'Вставить блок кода',
        desc: 'Фрагмент будет отправлен с моноширинным форматированием',
        placeholder: '// Вставьте код сюда...',
        multiline: true,
        confirmText: 'Отправить'
      });
      if (!code || !code.trim() || !activeChatId || !currentUserId) return;
      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) { if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error'); return; }
      const id = 'm_code_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      await dbSet('hg_messages', id, {
        id,
        chatId: activeChatId,
        senderId: currentUserId,
        text: '',
        codeBlock: code.slice(0, 2000),
        replyToId: replyToMsgId,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chat?.type === 'channel' ? [currentUserId] : []
      });
      cancelReply();
      playSound('send');
      triggerPushWorkerForMessage(id);
    };

    window.sendMyContactCard = async function() {
      const cur = getCurrentUser();
      if (!cur || !activeChatId) return;
      const chat = chatsMap[activeChatId];
      const perm = canWriteToChat(chat);
      if (!perm.ok) { if (perm.reason && perm.reason !== 'NOT_MEMBER') showToast(perm.reason, 'error'); return; }
      const id = 'm_card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      await dbSet('hg_messages', id, {
        id,
        chatId: activeChatId,
        senderId: currentUserId,
        text: '',
        contactCard: {
          id: cur.id,
          displayName: cur.displayName,
          username: cur.username,
          initials: cur.initials
        },
        replyToId: replyToMsgId,
        reactions: {},
        timestamp: Date.now(),
        readBy: [currentUserId],
        views: chat?.type === 'channel' ? [currentUserId] : []
      });
      cancelReply();
      playSound('send');
      triggerPushWorkerForMessage(id);
      showToast('Визитка профиля отправлена', 'success');
    };

    applySettings();
    probeStorage();
    prefillLastLogin();
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = document.getElementById('hgBoot'); if (b) b.remove(); }));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        const appEl = document.getElementById('app');
        if (appEl) appEl.style.height = window.visualViewport.height + 'px';
        const mc = document.getElementById('messagesContainer');
        if (mc && activeChatId) mc.scrollTop = mc.scrollHeight;
      });
    }
    // Если есть сохранённая сессия — ждём восстановления дольше и НЕ блокируем повторные попытки
    const __savedSess = readJson(SESSION_KEY, null);
    const __hasSavedSession = !!(__savedSess && __savedSess.userId);
    setTimeout(() => {
      if (!currentUserId) {
        if (!__hasSavedSession) sessionRestoreDone = true;
        hideSessionLoader(true);
      }
    }, __hasSavedSession ? 20000 : 2200);

    // Read-only bridge for global search and the activity center.
    Object.defineProperties(window.__hgx, {
      users: { configurable: true, get: () => usersMap },
      messagesList: { configurable: true, get: () => messagesList },
      postsList: { configurable: true, get: () => postsList },
      activeChatId: { configurable: true, get: () => activeChatId },
      openChat: { configurable: true, value: (id) => {
        if (!id || !chatsMap[id]) return false;
        window.selectChat(id);
        return true;
      }}
    });

    initBackend();
  