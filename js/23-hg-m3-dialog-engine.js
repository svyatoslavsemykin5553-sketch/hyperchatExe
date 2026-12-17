
(function () {
  let resolver = null;
  let mode = 'alert';

  window.closeHgM3Dialog = function (result) {
    const modal = document.getElementById('hgM3Dialog');
    if (modal) modal.classList.add('hidden');
    if (resolver) {
      const fn = resolver;
      resolver = null;
      fn(result);
    }
  };

  function openDialog(opts) {
    return new Promise((resolve) => {
      if (resolver) { try { resolver(null); } catch (e) {} }
      resolver = resolve;
      mode = opts.mode || 'alert';

      const modal = document.getElementById('hgM3Dialog');
      const titleEl = document.getElementById('hgM3DialogTitle');
      const descEl = document.getElementById('hgM3DialogDesc');
      const wrapEl = document.getElementById('hgM3DialogInputWrap');
      const taEl = document.getElementById('hgM3DialogTextarea');
      const inEl = document.getElementById('hgM3DialogInput');
      const actEl = document.getElementById('hgM3DialogActions');

      titleEl.textContent = opts.title || 'Hypermes';
      if (opts.desc) {
        descEl.textContent = opts.desc;
        descEl.classList.remove('hidden');
      } else {
        descEl.textContent = '';
        descEl.classList.add('hidden');
      }

      if (mode === 'prompt') {
        wrapEl.classList.remove('hidden');
        if (opts.multiline) {
          taEl.classList.remove('hidden');
          inEl.classList.add('hidden');
          taEl.value = opts.defaultValue || '';
          taEl.placeholder = opts.placeholder || '';
          setTimeout(() => taEl.focus(), 30);
        } else {
          inEl.classList.remove('hidden');
          taEl.classList.add('hidden');
          inEl.value = opts.defaultValue || '';
          inEl.placeholder = opts.placeholder || '';
          setTimeout(() => inEl.focus(), 30);
        }
      } else {
        wrapEl.classList.add('hidden');
      }

      actEl.innerHTML = '';
      if (mode !== 'alert') {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'hg-m3-btn-text';
        cancelBtn.textContent = opts.cancelText || 'Отмена';
        cancelBtn.onclick = () => window.closeHgM3Dialog(mode === 'confirm' ? false : null);
        actEl.appendChild(cancelBtn);
      }

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = opts.danger ? 'hg-m3-btn-danger' : 'hg-m3-btn-fill';
      okBtn.textContent = opts.confirmText || 'ОК';
      okBtn.onclick = () => {
        if (mode === 'prompt') {
          const val = opts.multiline ? taEl.value : inEl.value;
          window.closeHgM3Dialog(val);
        } else {
          window.closeHgM3Dialog(true);
        }
      };
      actEl.appendChild(okBtn);

      modal.classList.remove('hidden');
    });
  }

  window.hgM3Alert = (opts) => openDialog(Object.assign({ mode: 'alert' }, typeof opts === 'string' ? { desc: opts } : opts));
  window.hgM3Confirm = (opts) => openDialog(Object.assign({ mode: 'confirm' }, typeof opts === 'string' ? { desc: opts } : opts));
  window.alert = (m) => { window.hgM3Alert(String(m)); };
  window.hgM3Prompt = (opts) => openDialog(Object.assign({ mode: 'prompt' }, typeof opts === 'string' ? { title: opts } : opts));
})();
