
    (function () {
      try {
        var t = (JSON.parse(localStorage.getItem('hyperchat_settings_v1') || '{}')).theme || 'dark';
        document.documentElement.style.background = t === 'dark' ? '#121110' : '#f1f5f9';
      } catch (e) { document.documentElement.style.background = '#121110'; }
      setTimeout(function () { var b = document.getElementById('hgBoot'); if (b) b.remove(); }, 2500);
    })();
  