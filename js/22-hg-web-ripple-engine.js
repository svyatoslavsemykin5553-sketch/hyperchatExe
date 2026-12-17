
(function () {
  function spawnRipple(target, clientX, clientY) {
    if (!target || document.body.classList.contains('hg-no-anim')) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const size = Math.max(rect.width, rect.height) * 2.1;
    const x = (typeof clientX === 'number' && clientX > 0) ? (clientX - rect.left) : rect.width / 2;
    const y = (typeof clientY === 'number' && clientY > 0) ? (clientY - rect.top) : rect.height / 2;
    const wave = document.createElement('span');
    wave.className = 'hg-ripple-wave';
    wave.style.width = size + 'px';
    wave.style.height = size + 'px';
    wave.style.left = x + 'px';
    wave.style.top = y + 'px';
    target.appendChild(wave);
    setTimeout(function () { wave.remove(); }, 580);
  }

  document.addEventListener('pointerdown', function (e) {
    const el = e.target.closest('button, [role="button"], .hg-chat-row, .cm-item, .dcb, .m3chip, .m3sw, .hg-tg-wave');
    if (!el || el.disabled) return;
    // Avoid breaking overflow:visible containers
    const id = el.id || '';
    if (id.endsWith('Popover') || id.endsWith('Menu') || id === 'moodPop' || id === 'chatColorPop') return;
    spawnRipple(el, e.clientX, e.clientY);
  }, { passive: true });
})();
