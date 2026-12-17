
    (function () {
      window.__hgBootErrors = window.__hgBootErrors || [];
      function recordBootErr(msg) {
        window.__hgBootErrors.push('[' + new Date().toLocaleTimeString() + '] ' + msg);
        var cnt = document.getElementById('hgLoaderErrCount');
        var box = document.getElementById('hgLoaderErrorsBox');
        var st = document.getElementById('hgLoaderStatusText');
        if (cnt) cnt.textContent = String(window.__hgBootErrors.length);
        if (box) box.textContent = window.__hgBootErrors.join('\n\n');
        if (st) st.textContent = 'Обнаружена ошибка при запуске — нажмите «Показать ошибки»';
      }
      window.addEventListener('error', function (e) {
        recordBootErr((e && e.message ? e.message : 'Script error') + (e && e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : ''));
      });
      window.addEventListener('unhandledrejection', function (e) {
        var r = e && e.reason;
        recordBootErr('Promise: ' + (r && r.message ? r.message : String(r || 'Unknown rejection')));
      });
      window.__toggleLoaderErrors = function () {
        var box = document.getElementById('hgLoaderErrorsBox');
        if (!box) return;
        box.style.display = (box.style.display === 'none' || !box.style.display) ? 'block' : 'none';
      };
      window.__forceOpenAuthFromLoader = function () {
        var l = document.getElementById('sessionLoader');
        var a = document.getElementById('authScreen');
        if (window.__hgLoggedIn) return;
        if (l) { l.classList.add('hidden'); l.style.setProperty('display', 'none', 'important'); }
        if (a) { a.classList.remove('hidden'); a.style.setProperty('display', 'flex', 'important'); }
      };
      var __hasSess = false;
      try { var __s0 = JSON.parse(localStorage.getItem('hyperchat_session_v1') || 'null'); __hasSess = !!(__s0 && __s0.userId); } catch (e) {}
      setTimeout(function () {
        var appEl = document.getElementById('app');
        if (window.__hgLoggedIn) return;
        if (!appEl || appEl.classList.contains('hidden')) {
          window.__forceOpenAuthFromLoader();
        }
      }, __hasSess ? 20000 : 2500);
    })();
  