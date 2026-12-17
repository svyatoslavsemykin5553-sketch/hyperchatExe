
    try {
      var s = JSON.parse(localStorage.getItem('hyperchat_session_v1') || 'null');
      if (s && s.userId) {
        document.getElementById('sessionLoader').classList.remove('hidden');
        document.getElementById('authScreen').classList.add('hidden');
      }
    } catch (e) {}
  