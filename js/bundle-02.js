/* === 28-hg-update-modal-controller.js === */
try {

(function () {
  window.openHgUpdateModal = function () {
    const m = document.getElementById('hgUpdateModal');
    if (!m) return;
    m.classList.remove('hidden');
    if (window.hgDesktop && window.hgDesktop.getUpdateState) {
      window.hgDesktop.getUpdateState().then((st) => {
        if (st && window.applyDesktopUpdateUi) window.applyDesktopUpdateUi(st);
      }).catch(() => {});
    }
  };

  window.closeHgUpdateModal = function () {
    document.getElementById('hgUpdateModal')?.classList.add('hidden');
  };

  window.openReleasesPage = function () {
    const url = 'https://github.com/svyatoslavsemykin5553-sketch/hypermesExe/releases';
    if (window.hgDesktop && window.hgDesktop.openReleasesPage) {
      window.hgDesktop.openReleasesPage(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  };

  window.applyDesktopUpdateUi = function (info) {
    if (!info) return;
    const curEl = document.getElementById('hgCurVerBadge');
    const stateBadge = document.getElementById('hgUpdStateBadge');
    const txtEl = document.getElementById('hgUpdStatusText');
    const barEl = document.getElementById('hgUpdProgressBar');
    const installBtn = document.getElementById('hgBtnInstallReadyUpdate');
    const checkBtn = document.getElementById('hgBtnCheckUpdateNow');

    if (curEl && info.currentVersion) curEl.textContent = 'v' + info.currentVersion;
    if (txtEl && info.message) txtEl.textContent = info.message;

    const pct = Number(info.percent || 0);
    if (barEl) barEl.style.width = pct + '%';

    const labels = {
      idle: 'Ожидание',
      checking: 'Проверка...',
      available: 'Найдено!',
      downloading: `Загрузка ${pct}%`,
      downloaded: 'Готово к установке',
      'up-to-date': 'Актуальная версия',
      'dev-info': 'Режим разработки',
      error: 'Ошибка'
    };
    if (stateBadge) stateBadge.textContent = labels[info.state] || info.state || 'Статус';

    if (installBtn) {
      installBtn.classList.toggle('hidden', info.state !== 'downloaded');
    }
    if (checkBtn) {
      checkBtn.disabled = info.state === 'checking' || info.state === 'downloading';
      checkBtn.classList.toggle('opacity-60', checkBtn.disabled);
    }
    window.__hgUpdState = info.state;
    if (window.hgSyncUpdBtn) window.hgSyncUpdBtn();
  };

  // Индикатор на кнопке обновлений в рейле: точка = есть/скачивается обновление, вращение = идёт проверка
  window.hgSyncUpdBtn = function () {
    const st = window.__hgUpdState;
    const b = document.getElementById('dcUpd');
    if (b) {
      b.classList.toggle('has-upd', st === 'available' || st === 'downloading' || st === 'downloaded');
      b.classList.toggle('busy', st === 'checking' || st === 'downloading');
    }
  };
  if (window.hgDesktop) document.getElementById('drawerBtnUpdates')?.classList.remove('hidden');

  window.runManualUpdateCheck = async function () {
    window.applyDesktopUpdateUi({
      state: 'checking',
      percent: 15,
      message: 'Связываемся с GitHub Releases...'
    });
    if (window.hgDesktop && window.hgDesktop.checkForUpdates) {
      try {
        const res = await window.hgDesktop.checkForUpdates();
        if (res) window.applyDesktopUpdateUi(res);
      } catch (e) {
        window.applyDesktopUpdateUi({
          state: 'error',
          percent: 0,
          message: 'Не удалось выполнить проверку обновлений.'
        });
      }
    } else {
      window.applyDesktopUpdateUi({
        state: 'dev-info',
        percent: 100,
        message: 'Вы открыли веб-версию в браузере. В установленном HYPERMES.exe проверка идёт напрямую через GitHub.'
      });
    }
  };

  // Add subtle "Обновления" button in left sidebar footer/header so user can open Update Window anytime
  function injectUpdateTriggerButton() {
    return; // кнопка перенесена в боковой рейл (#dcUpd) и шторку (#drawerBtnUpdates)
    const topRight = document.querySelector('#leftSidebar > div:first-child > div:last-child');
    if (topRight && !document.getElementById('btnOpenUpdateModal')) {
      const btn = document.createElement('button');
      btn.id = 'btnOpenUpdateModal';
      btn.type = 'button';
      btn.title = 'Обновления HYPERMES';
      btn.className = 'p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#2b2930] text-slate-500 dark:text-[#938f99] hover:text-indigo-400 transition';
      btn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 11-2.3-5.4M19.5 4.5v4.5H15"/></svg>';
      btn.onclick = () => {
        window.openHgUpdateModal();
        window.runManualUpdateCheck();
      };
      topRight.prepend(btn);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectUpdateTriggerButton);
  } else {
    injectUpdateTriggerButton();
  }

  if (window.hgDesktop && window.hgDesktop.onEvent) {
    window.hgDesktop.onEvent((channel, payload) => {
      if (channel === 'hg:update-status') {
        window.applyDesktopUpdateUi(payload);
      } else if (channel === 'hg:open-update-modal') {
        window.openHgUpdateModal();
        if (payload) window.applyDesktopUpdateUi(payload);
      }
    });
  }
})();

;} catch (e) { console.error("28-hg-update-modal-controller.js", e); }
/* === 29-hg-desktop-voice-anim-controller.js === */
try {

(function () {
  const SEND_SVG = '<path d="M20.6 3.4L3.9 10.1a.8.8 0 00.05 1.5l4.5 1.6 1.7 5.3a.8.8 0 001.4.2l2.3-2.9 4.1 3a.8.8 0 001.3-.5L21.6 4.4a.8.8 0 00-1-1z"/>';
  const MIC_SVG = '<path d="M12 14.5a3.5 3.5 0 003.5-3.5V6a3.5 3.5 0 10-7 0v5a3.5 3.5 0 003.5 3.5zM6 10.5a1 1 0 012 0 4 4 0 008 0 1 1 0 012 0 6 6 0 01-5 5.92V20h2a1 1 0 110 2h-6a1 1 0 110-2h2v-3.58A6 6 0 016 10.5z"/>';

  let tenthsTimer = null;
  let recStartedMs = 0;

  function formatTenthsTimer(ms) {
    const totalTenths = Math.max(0, Math.floor(ms / 100));
    const tenths = totalTenths % 10;
    const totalSec = Math.floor(totalTenths / 10);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${tenths}`;
  }

  function setRecordingVisualState(active) {
    const wrap = document.getElementById('hgVoiceSendWrap');
    const lockPill = document.getElementById('voiceLockPill');
    const auraOuter = document.getElementById('voiceAuraOuter');
    const auraBlob = document.getElementById('voiceAuraBlob');
    const auraRipple = document.getElementById('voiceAuraRipple');
    const iconEl = document.getElementById('btnMainSendIcon');
    const timerEl = document.getElementById('voiceRecTimer');

    if (wrap) wrap.classList.toggle('is-recording', active);
    if (lockPill) lockPill.classList.toggle('hidden', !active);
    if (auraOuter) auraOuter.classList.toggle('hidden', !active);
    if (auraBlob) auraBlob.classList.toggle('hidden', !active);
    if (auraRipple) auraRipple.classList.toggle('hidden', !active);

    if (iconEl) {
      iconEl.innerHTML = active ? MIC_SVG : SEND_SVG;
    }

    if (active) {
      recStartedMs = Date.now();
      if (timerEl) timerEl.textContent = '00:00,0';
      if (tenthsTimer) clearInterval(tenthsTimer);
      tenthsTimer = setInterval(() => {
        const recBar = document.getElementById('voiceRecordingBar');
        if (!recBar || recBar.classList.contains('hidden')) {
          setRecordingVisualState(false);
          return;
        }
        const tEl = document.getElementById('voiceRecTimer');
        if (tEl) tEl.textContent = formatTenthsTimer(Date.now() - recStartedMs);

        // Mirror scale to outer organic blob
        if (auraBlob && auraOuter) {
          const curScale = parseFloat(auraBlob.style.getPropertyValue('--voice-scale') || '1') || 1;
          const outerScale = 1 + (curScale - 1) * 1.45;
          auraOuter.style.setProperty('--voice-outer-scale', outerScale.toFixed(3));
        }
      }, 90);
    } else {
      if (tenthsTimer) {
        clearInterval(tenthsTimer);
        tenthsTimer = null;
      }
      if (auraOuter) auraOuter.style.setProperty('--voice-outer-scale', '1');
    }
  }

  // Observe #voiceRecordingBar visibility changes so visual state is always 100% synchronized
  const observer = new MutationObserver(() => {
    const recBar = document.getElementById('voiceRecordingBar');
    if (!recBar) return;
    const isRec = !recBar.classList.contains('hidden');
    const wrap = document.getElementById('hgVoiceSendWrap');
    if (wrap && wrap.classList.contains('is-recording') !== isRec) {
      setRecordingVisualState(isRec);
    }
  });

  function initObserver() {
    const recBar = document.getElementById('voiceRecordingBar');
    if (recBar) {
      observer.observe(recBar, { attributes: true, attributeFilter: ['class'] });
    }
  }

  // Hover feedback on cancel button highlights the hint text in red
  document.addEventListener('mouseover', (e) => {
    if (e.target.closest && e.target.closest('.hg-rec-cancel')) {
      document.getElementById('voiceRecHint')?.classList.add('is-danger');
    }
  });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest && e.target.closest('.hg-rec-cancel')) {
      document.getElementById('voiceRecHint')?.classList.remove('is-danger');
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObserver);
  } else {
    initObserver();
  }
})();

;} catch (e) { console.error("29-hg-desktop-voice-anim-controller.js", e); }
