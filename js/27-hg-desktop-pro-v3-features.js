
(function () {
  // === 1. ARCHIVE CHATS ===
  const ARCHIVE_KEY = 'hg_archived_chats_v1';
  window.__hgViewingArchive = false;

  window.getArchivedChatIds = function () {
    try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]'); } catch (e) { return []; }
  };
  window.isChatArchived = function (chatId) {
    return window.getArchivedChatIds().includes(chatId);
  };
  window.toggleArchiveView = function (flag) {
    window.__hgViewingArchive = typeof flag === 'boolean' ? flag : !window.__hgViewingArchive;
    if (window.renderChatList) window.renderChatList();
  };
  window.ctxChatToggleArchive = function () {
    document.getElementById('chatContextMenu')?.classList.add('hidden');
    // Read title or find active hovered chat id from context menu
    const titleText = document.getElementById('chatCtxTitle')?.textContent?.trim() || '';
    const rows = Array.from(document.querySelectorAll('#chatList .hg-chat-row'));
    const matchedRow = rows.find(r => (r.querySelector('.font-semibold')?.textContent || '').includes(titleText));
    const onclickAttr = matchedRow ? (matchedRow.getAttribute('onclick') || '') : '';
    const m = onclickAttr.match(/handleChatRowClick\(event,\s*'([^']+)'\)/);
    const targetId = m ? m[1] : null;
    if (!targetId) return;
    const list = new Set(window.getArchivedChatIds());
    if (list.has(targetId)) {
      list.delete(targetId);
      if (window.showToast) window.showToast('Чат возвращён из архива', 'success');
    } else {
      list.add(targetId);
      if (window.showToast) window.showToast('Чат перемещён в архив ', 'info');
    }
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(Array.from(list)));
    if (window.renderChatList) window.renderChatList();
  };

  // === 2. CHAT GALLERY (Медиа / Файлы / Ссылки / Голосовые) ===
  window.openChatGallery = function (tab = 'media') {
    const modal = document.getElementById('hgChatGalleryModal');
    const body = document.getElementById('hgChatGalleryBody');
    if (!modal || !body) return;
    modal.classList.remove('hidden');

    ['media', 'files', 'links', 'voice'].forEach(t => {
      const btn = document.getElementById('galTab_' + t);
      if (!btn) return;
      btn.className = t === tab
        ? 'px-3.5 py-1.5 rounded-xl text-xs font-bold hg-accent-bg text-white transition'
        : 'px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:bg-white/5 transition';
    });

    const curChatId = window.activeChatId;
    const rawMsgs = Array.isArray(window.__rawMsgs) ? window.__rawMsgs : [];
    const chatMsgs = rawMsgs.filter(m => m.chatId === curChatId);

    if (tab === 'media') {
      const mediaItems = chatMsgs.filter(m => m.media && m.media.url);
      if (!mediaItems.length) {
        body.innerHTML = `<div class="text-center py-12 text-xs text-slate-400">В этом чате пока нет фото и видео</div>`;
        return;
      }
      body.innerHTML = `<div class="grid grid-cols-3 sm:grid-cols-4 gap-2">${mediaItems.map(m => {
        const isVid = m.media.type === 'video';
        return `
          <div onclick="window.closeChatGallery(); window.openMsgMediaById('${m.id}')" class="aspect-square rounded-xl overflow-hidden bg-black/40 border border-white/10 relative cursor-pointer group">
            ${isVid
              ? `<video src="${m.media.url}" muted class="w-full h-full object-cover"></video><span class="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold"> Видео</span>`
              : `<img src="${m.media.url}" alt="" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition" />`}
          </div>
        `;
      }).join('')}</div>`;
      return;
    }

    if (tab === 'files') {
      const fileItems = chatMsgs.filter(m => (m.fileAttachment && m.fileAttachment.url) || m.codeBlock);
      if (!fileItems.length) {
        body.innerHTML = `<div class="text-center py-12 text-xs text-slate-400">В этом чате пока нет файлов и сниппетов кода</div>`;
        return;
      }
      body.innerHTML = `<div class="space-y-2">${fileItems.map(m => {
        const name = m.fileAttachment?.name || 'Фрагмент кода';
        const size = m.fileAttachment?.sizeLabel || 'Код';
        return `
          <div onclick="window.closeChatGallery(); ${m.fileAttachment ? `window.openMsgMediaById('${m.id}')` : `window.scrollToMsg('${m.id}')`}" class="p-3 rounded-xl bg-slate-100 dark:bg-[#262421] hover:bg-slate-200 dark:hover:bg-[#322f2b] flex items-center justify-between gap-3 cursor-pointer transition">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-9 h-9 rounded-lg hg-accent-bg text-white flex items-center justify-center text-sm flex-shrink-0"></span>
              <div class="min-w-0">
                <div class="text-xs font-bold truncate">${name.replace(/</g,'&lt;')}</div>
                <div class="text-[11px] text-slate-400">${size} • Нажмите для просмотра</div>
              </div>
            </div>
            ${m.fileAttachment ? `<button type="button" onclick="event.stopPropagation(); window.downloadMsgMediaById('${m.id}')" class="px-2.5 py-1 rounded-lg hg-accent-bg text-white text-xs font-bold"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button>` : ''}
          </div>
        `;
      }).join('')}</div>`;
      return;
    }

    if (tab === 'links') {
      const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
      const links = [];
      chatMsgs.forEach(m => {
        const matches = (m.text || '').match(urlRegex);
        if (matches) {
          matches.forEach(u => links.push({ url: u, msgId: m.id, ts: m.timestamp }));
        }
      });
      if (!links.length) {
        body.innerHTML = `<div class="text-center py-12 text-xs text-slate-400">Ссылок в этом чате пока не найдено</div>`;
        return;
      }
      body.innerHTML = `<div class="space-y-2">${links.reverse().map(l => `
        <div class="p-3 rounded-xl bg-slate-100 dark:bg-[#262421] flex items-center justify-between gap-2">
          <a href="${l.url}" target="_blank" rel="noopener" class="text-xs font-semibold text-sky-400 hover:underline truncate flex-1">${l.url}</a>
          <button type="button" onclick="window.closeChatGallery(); window.scrollToMsg('${l.msgId}')" class="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold flex-shrink-0">К сообщению</button>
        </div>
      `).join('')}</div>`;
      return;
    }

    if (tab === 'voice') {
      const voices = chatMsgs.filter(m => m.voice && m.voice.url);
      if (!voices.length) {
        body.innerHTML = `<div class="text-center py-12 text-xs text-slate-400">Голосовых сообщений в этом чате пока нет</div>`;
        return;
      }
      body.innerHTML = `<div class="space-y-2">${voices.map(m => `
        <div class="p-3 rounded-xl bg-slate-100 dark:bg-[#262421] flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <button type="button" onclick="window.__hgPlayVoice && window.__hgPlayVoice(this, '${m.id}')" class="w-8 h-8 rounded-full hg-accent-bg text-white flex items-center justify-center"><svg class="w-3.5 h-3.5 inline-block flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.6v12.8a.7.7 0 001.07.6l10.1-6.4a.7.7 0 000-1.2L9.07 5a.7.7 0 00-1.07.6z"/></svg></button>
            <div class="text-xs font-semibold">Голосовое (${m.voice.durationSec || 1} сек.)</div>
          </div>
          <button type="button" onclick="window.closeChatGallery(); window.scrollToMsg('${m.id}')" class="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold">В чат</button>
        </div>
      `).join('')}</div>`;
    }
  };

  window.closeChatGallery = function () {
    document.getElementById('hgChatGalleryModal')?.classList.add('hidden');
  };

  // === 3. CUSTOM STICKERS & EMOJIS + GIF SEARCH ===
  const CUSTOM_STICKERS_KEY = 'hg_custom_stickers_v1';
  const CUSTOM_EMOJIS_KEY = 'hg_custom_emojis_v1';

  window.switchEmojiTab = function (tab) {
    ['emoji', 'stickers', 'gif'].forEach(t => {
      const btn = document.getElementById('epTab' + t.charAt(0).toUpperCase() + t.slice(1));
      const pane = document.getElementById('epPane' + t.charAt(0).toUpperCase() + t.slice(1));
      if (btn) btn.classList.toggle('active', t === tab);
      if (pane) pane.classList.toggle('hidden', t !== tab);
    });
    if (tab === 'stickers') window.renderCustomStickers();
    if (tab === 'gif') window.searchHgGifs('');
  };

  window.renderCustomEmojis = function () {
    const grid = document.getElementById('customEmojiGrid');
    if (!grid) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(CUSTOM_EMOJIS_KEY) || '[]'); } catch (e) {}
    if (!list.length) {
      grid.innerHTML = `<span class="text-[11px] text-slate-400">Добавьте любимые эмодзи кнопкой «+ Добавить»</span>`;
      return;
    }
    grid.innerHTML = list.map(em => `
      <button type="button" onclick="const i=document.getElementById('messageInput'); if(i){i.value+='${em}'; i.focus();}" class="p-1 rounded-lg hover:bg-white/10 transition">${em}</button>
    `).join('');
  };

  window.addCustomEmojiPrompt = function () {
    const val = prompt('Вставьте один или несколько эмодзи (например: 🦊, 🍕, 🎸):');
    if (!val || !val.trim()) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(CUSTOM_EMOJIS_KEY) || '[]'); } catch (e) {}
    const chars = Array.from(val.trim()).filter(c => c.trim());
    list = Array.from(new Set([...list, ...chars])).slice(0, 28);
    localStorage.setItem(CUSTOM_EMOJIS_KEY, JSON.stringify(list));
    window.renderCustomEmojis();
  };

  window.renderCustomStickers = function () {
    const listEl = document.getElementById('customStickersList');
    if (!listEl) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(CUSTOM_STICKERS_KEY) || '[]'); } catch (e) {}
    if (!list.length) {
      listEl.innerHTML = `<div class="col-span-4 text-center py-2 text-[11px] text-slate-400">Нет загруженных стикеров</div>`;
      return;
    }
    listEl.innerHTML = list.map((src, idx) => `
      <div class="relative group aspect-square rounded-xl bg-black/25 p-1 flex items-center justify-center">
        <img src="${src}" alt="Sticker" onclick="window.sendStickerMsg && window.sendStickerMsg('${src}')" class="w-full h-full object-contain cursor-pointer rounded-lg" />
        <button type="button" onclick="window.deleteCustomSticker(${idx})" class="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] items-center justify-center"></button>
      </div>
    `).join('');
  };

  window.triggerCustomStickerUpload = function () {
    const inp = document.getElementById('customStickerInput');
    if (inp) { inp.value = ''; inp.click(); }
  };

  window.handleCustomStickerUpload = function (e) {
    const file = e.target?.files?.[0];
    if (!file || !file.type?.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 256; canvas.height = 256;
        const ctx = canvas.getContext('2d');
        const scale = Math.min(256 / img.width, 256 / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (256 - w) / 2, (256 - h) / 2, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        let list = [];
        try { list = JSON.parse(localStorage.getItem(CUSTOM_STICKERS_KEY) || '[]'); } catch (err) {}
        list.unshift(dataUrl);
        list = list.slice(0, 16);
        localStorage.setItem(CUSTOM_STICKERS_KEY, JSON.stringify(list));
        window.renderCustomStickers();
        if (window.showToast) window.showToast('Свой стикер добавлен!', 'success');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.deleteCustomSticker = function (idx) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(CUSTOM_STICKERS_KEY) || '[]'); } catch (e) {}
    list.splice(idx, 1);
    localStorage.setItem(CUSTOM_STICKERS_KEY, JSON.stringify(list));
    window.renderCustomStickers();
  };

  // GIF Search (Tenor public endpoint + curated fallback library)
  const CURATED_GIFS = [
    { tag: 'привет hello', url: 'https://media.tenor.com/2roX3uxz_68AAAAM/cat-wave.gif' },
    { tag: 'кот cat смех', url: 'https://media.tenor.com/1iS2f0h3-4wAAAAM/cat-typing.gif' },
    { tag: 'огонь fire круто', url: 'https://media.tenor.com/8V7g4p9X5ZAAAAAM/fire-lit.gif' },
    { tag: 'палец вверх ok лайк', url: 'https://media.tenor.com/0AVbKGY_MxMAAAAM/thumbs-up-ok.gif' },
    { tag: 'праздник party салют', url: 'https://media.tenor.com/J9c9f3f8Z8AAAAAM/celebrate-party.gif' },
    { tag: 'шок facepalm мем', url: 'https://media.tenor.com/3f4g5h6j7k8AAAAM/facepalm-picard.gif' }
  ];

  let gifSearchTimer = null;
  window.searchHgGifs = function (query) {
    const grid = document.getElementById('hgGifGrid');
    if (!grid) return;
    clearTimeout(gifSearchTimer);
    const q = (query || '').trim();
    gifSearchTimer = setTimeout(async () => {
      let results = [];
      if (q) {
        try {
          const resp = await fetch(`https://g.tenor.com/v1/search?q=${encodeURIComponent(q)}&key=LIVDSRZULELA&limit=10&media_filter=minimal`);
          if (resp.ok) {
            const json = await resp.json();
            results = (json.results || []).map(r => ({
              url: r.media?.[0]?.tinygif?.url || r.media?.[0]?.gif?.url || ''
            })).filter(x => x.url);
          }
        } catch (e) {}
      }
      if (!results.length) {
        results = CURATED_GIFS.filter(g => !q || g.tag.includes(q.toLowerCase()));
      }
      grid.innerHTML = results.map(g => `
        <div onclick="window.sendStickerMsg && window.sendStickerMsg('${g.url}')" class="aspect-video rounded-xl overflow-hidden bg-black/30 cursor-pointer hover:opacity-90 transition">
          <img src="${g.url}" alt="GIF" loading="lazy" class="w-full h-full object-cover" />
        </div>
      `).join('') || `<div class="col-span-2 text-center py-4 text-xs text-slate-400">Ничего не найдено</div>`;
    }, 260);
  };

  setTimeout(() => window.renderCustomEmojis && window.renderCustomEmojis(), 800);

  // === 4. WINDOWS NOTIFICATION WITH INLINE QUICK REPLY ===
  let qrTargetChatId = null;
  let qrHideTimer = null;

  window.closeWinQuickReplyToast = function () {
    qrTargetChatId = null;
    clearTimeout(qrHideTimer);
    document.getElementById('hgWinQuickReplyToast')?.classList.add('hidden');
  };

  window.triggerDesktopQuickReplyToast = function (info) {
    if (!info || !info.chatId) return;
    if (info.timestamp && Date.now() - info.timestamp > 120000) return;
    const isWindowUnfocused = document.hidden || !document.hasFocus();
    const isOtherChat = info.chatId !== window.activeChatId;
    if (!isWindowUnfocused && !isOtherChat) return;

    // 1. Trigger native Windows Notification via Electron (and Web Notification fallback)
    if (window.hgDesktop && window.hgDesktop.showNativeNotification) {
      window.hgDesktop.showNativeNotification({
        chatId: info.chatId,
        title: info.senderName || 'HYPERMES',
        body: info.text || 'Новое сообщение'
      });
    } else if (isWindowUnfocused && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(info.senderName || 'HYPERMES', { body: info.text || 'Новое сообщение' });
        n.onclick = () => { window.focus(); if (window.selectChat) window.selectChat(info.chatId); };
      } catch (e) {}
    }

    // 2. Show interactive Quick-Reply floating toast inside app
    const box = document.getElementById('hgWinQuickReplyToast');
    const senderEl = document.getElementById('hgWinQrSender');
    const textEl = document.getElementById('hgWinQrText');
    const inpEl = document.getElementById('hgWinQrInput');
    if (!box || !senderEl || !textEl || !inpEl) return;

    qrTargetChatId = info.chatId;
    senderEl.textContent = info.senderName || 'Сообщение';
    textEl.textContent = info.text || '';
    inpEl.value = '';
    box.classList.remove('hidden');

    clearTimeout(qrHideTimer);
    qrHideTimer = setTimeout(() => {
      if (document.activeElement !== inpEl) {
        window.closeWinQuickReplyToast();
      }
    }, 9000);
  };

  window.submitWinQuickReply = async function () {
    const inpEl = document.getElementById('hgWinQrInput');
    const txt = (inpEl?.value || '').trim();
    const targetChat = qrTargetChatId;
    if (!txt || !targetChat) return;
    window.closeWinQuickReplyToast();
    if (window.selectChat) window.selectChat(targetChat);
    setTimeout(() => {
      const mainInp = document.getElementById('messageInput');
      if (mainInp && window.sendMessage) {
        mainInp.value = txt;
        window.sendMessage();
      }
    }, 80);
  };

  // Native notification reply is handled by unified controller below
})();
