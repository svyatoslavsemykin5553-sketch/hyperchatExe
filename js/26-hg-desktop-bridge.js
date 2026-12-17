
(function () {
  const isDesk = !!(window.hgDesktop && window.hgDesktop.isDesktop);
  const SIDEBAR_WIDTH_KEY = 'hg_desktop_sidebar_w_v1';

  // 1. Smooth draggable sidebar resizer (works both on Desktop & Web)
  function initSidebarResizer() {
    const sidebar = document.getElementById('leftSidebar');
    if (!sidebar || document.getElementById('hgSidebarResizer')) return;

    const handle = document.createElement('div');
    handle.id = 'hgSidebarResizer';
    handle.title = 'Потяните, чтобы изменить ширину панели (двойной клик — сброс)';
    sidebar.appendChild(handle);

    function applySidebarWidth(px) {
      if (window.innerWidth < 768) {
        sidebar.style.width = '';
        sidebar.style.minWidth = '';
        document.body.classList.remove('hg-desktop-mini');
        return;
      }
      if (px < 185) {
        document.body.classList.add('hg-desktop-mini');
        sidebar.style.width = '78px';
        sidebar.style.minWidth = '78px';
      } else {
        document.body.classList.remove('hg-desktop-mini');
        const clamped = Math.max(240, Math.min(540, Math.round(px)));
        sidebar.style.width = clamped + 'px';
        sidebar.style.minWidth = clamped + 'px';
      }
    }

    const savedW = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY) || 0);
    if (savedW > 0 && window.innerWidth >= 768) {
      applySidebarWidth(savedW);
    }

    let dragging = false;
    handle.addEventListener('pointerdown', (e) => {
      if (window.innerWidth < 768) return;
      dragging = true;
      sidebar.classList.add('hg-resizing');
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = sidebar.getBoundingClientRect();
      const newW = e.clientX - rect.left;
      applySidebarWidth(newW);
    });

    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      sidebar.classList.remove('hg-resizing');
      const finalW = document.body.classList.contains('hg-desktop-mini') ? 78 : Math.round(sidebar.getBoundingClientRect().width);
      try { localStorage.setItem(SIDEBAR_WIDTH_KEY, String(finalW)); } catch (err) {}
    };
    handle.addEventListener('pointerup', stopDrag);
    handle.addEventListener('pointercancel', stopDrag);

    handle.addEventListener('dblclick', () => {
      document.body.classList.remove('hg-desktop-mini');
      sidebar.style.width = '340px';
      sidebar.style.minWidth = '340px';
      try { localStorage.setItem(SIDEBAR_WIDTH_KEY, '340'); } catch (err) {}
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth < 768) {
        sidebar.style.width = '';
        sidebar.style.minWidth = '';
        document.body.classList.remove('hg-desktop-mini');
      } else {
        const w = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY) || 0);
        if (w > 0) applySidebarWidth(w);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebarResizer);
  } else {
    initSidebarResizer();
  }

  // Always-on-top pin button removed as requested

  // 3. Ctrl+K Quick Switcher
  window.openHgQuickSwitcher = function () {
    const modal = document.getElementById('hgQuickSwitcher');
    const inp = document.getElementById('hgQuickSwitchInput');
    if (!modal || !inp) return;
    modal.classList.add('open');
    inp.value = '';
    window.renderHgQuickSwitcher('');
    setTimeout(() => inp.focus(), 20);
  };

  window.closeHgQuickSwitcher = function () {
    document.getElementById('hgQuickSwitcher')?.classList.remove('open');
  };

  window.renderHgQuickSwitcher = function (q) {
    const list = document.getElementById('hgQuickSwitchList');
    if (!list) return;
    const query = (q || '').trim().toLowerCase();
    const items = [
      { label: 'Лента постов HYPERMES', sub: 'Открыть общую ленту', run: () => window.openFeedView && window.openFeedView() },
      { label: 'Избранное', sub: 'Личные заметки', run: () => window.openSavedMessagesChat && window.openSavedMessagesChat() },
      { label: 'Настройки', sub: 'Профиль, оформление, приватность', run: () => window.openSettingsModal && window.openSettingsModal('profile') }
    ];

    document.querySelectorAll('#chatList .hg-chat-row').forEach(row => {
      const title = row.querySelector('.font-semibold')?.textContent?.trim() || 'Чат';
      const sub = row.querySelector('.text-\[12px\]')?.textContent?.trim() || '';
      items.push({
        label: '' + title,
        sub,
        run: () => row.click()
      });
    });

    const filtered = items.filter(it => !query || it.label.toLowerCase().includes(query) || it.sub.toLowerCase().includes(query));
    list.innerHTML = filtered.slice(0, 12).map((it, idx) => `
      <button type="button" data-qs-idx="${idx}" class="w-full px-3 py-2 rounded-xl hover:bg-white/10 text-left flex items-center justify-between gap-2 transition">
        <span class="text-xs font-semibold truncate">${it.label}</span>
        <span class="text-[11px] text-[#938f99] truncate max-w-[150px]">${it.sub}</span>
      </button>
    `).join('') || `<div class="text-center py-4 text-xs text-[#938f99]">Ничего не найдено</div>`;

    list.querySelectorAll('button[data-qs-idx]').forEach((btn, i) => {
      btn.onclick = () => {
        window.closeHgQuickSwitcher();
        filtered[i].run();
      };
    });
  };

  // 4. Sync unread count to Windows tray & taskbar
  let lastBadgeCount = -1;
  function syncDesktopTrayBadge() {
    if (!isDesk || !window.hgDesktop.setUnreadCount) return;
    let total = 0;
    document.querySelectorAll('#chatList .hg-accent-bg').forEach(el => {
      const n = parseInt((el.textContent || '').replace('+', ''), 10);
      if (!isNaN(n)) total += n;
    });
    if (total !== lastBadgeCount) {
      lastBadgeCount = total;
      window.hgDesktop.setUnreadCount(total);
    }
  }
  setInterval(syncDesktopTrayBadge, 1500);

  // 5. Clipboard screenshot paste (Ctrl+V) into chat
  document.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (!file) continue;
        e.preventDefault();
        if (file.type && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
          if (window.handleChatMediaSelect) window.handleChatMediaSelect({ target: { files: [file] } });
        } else {
          if (window.handleChatDocSelect) window.handleChatDocSelect({ target: { files: [file] } });
        }
        break;
      }
    }
  });

  // 6. Drag & Drop files onto Desktop window
  let dragCounter = 0;
  const dropOverlay = document.getElementById('hgDropOverlay');
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      dragCounter++;
      dropOverlay?.classList.add('active');
    }
  });
  window.addEventListener('dragleave', () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay?.classList.remove('active');
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
    }
  });
  window.addEventListener('drop', (e) => {
    dragCounter = 0;
    dropOverlay?.classList.remove('active');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    e.preventDefault();
    const file = files[0];
    if (file.type && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      if (window.handleChatMediaSelect) window.handleChatMediaSelect({ target: { files: [file] } });
    } else {
      if (window.handleChatDocSelect) window.handleChatDocSelect({ target: { files: [file] } });
    }
  });

  // 7. Desktop shortcuts: Ctrl+K Quick Switcher, Ctrl+L Lock PIN, Alt+Up/Down switch chats, Esc close switcher
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const qs = document.getElementById('hgQuickSwitcher');
      if (qs && qs.classList.contains('open')) window.closeHgQuickSwitcher();
      else window.openHgQuickSwitcher();
      return;
    }
    if (e.key === 'Escape') {
      const qs = document.getElementById('hgQuickSwitcher');
      if (qs && qs.classList.contains('open')) {
        window.closeHgQuickSwitcher();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      if (window.lockScreenNow) {
        e.preventDefault();
        window.lockScreenNow();
      }
      return;
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const rows = Array.from(document.querySelectorAll('#chatList .hg-chat-row'));
      if (!rows.length) return;
      e.preventDefault();
      const curIdx = rows.findIndex(r => r.classList.contains('hg-chat-active'));
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + rows.length) % rows.length;
      rows[nextIdx].click();
    }
  });

  // 8. Electron IPC handlers: Global Mic Mute, System Lock auto-PIN, Auto-Updater
  if (isDesk && window.hgDesktop.onEvent) {
    window.hgDesktop.onEvent((channel, payload) => {
      if (channel === 'hg:toggle-mute') {
        if (window.toggleCallMute) window.toggleCallMute();
      } else if (channel === 'hg:system-lock') {
        if (window.lockScreenNow) window.lockScreenNow();
      } else if (channel === 'hg:update-status') {
        const banner = document.getElementById('hgUpdateBanner');
        const titleEl = document.getElementById('hgUpdateTitle');
        const descEl = document.getElementById('hgUpdateDesc');
        const btn = document.getElementById('hgUpdateActionBtn');
        if (!banner || !payload) return;
        if (payload.state === 'available') {
          titleEl.textContent = `Обновление v${payload.version || ''}`;
          descEl.textContent = 'Скачивается в фоне...';
          btn.classList.add('hidden');
          banner.classList.add('show');
        } else if (payload.state === 'progress') {
          descEl.textContent = `Загружено ${Math.round(payload.percent || 0)}%...`;
          banner.classList.add('show');
        } else if (payload.state === 'downloaded') {
          titleEl.textContent = `Обновление v${payload.version || ''} готово`;
          descEl.textContent = 'Нажмите, чтобы перезапустить и установить';
          btn.classList.remove('hidden');
          btn.onclick = () => window.hgDesktop.installUpdate && window.hgDesktop.installUpdate();
          banner.classList.add('show');
        }
      }
    });
  }

  if ('Notification' in window && Notification.permission === 'default') {
    setTimeout(() => { try { Notification.requestPermission(); } catch (e) {} }, 2000);
  }
})();
