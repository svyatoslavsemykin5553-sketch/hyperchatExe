
        document.getElementById('pinKeypad')?.addEventListener('click', function (e) {
          const btn = e.target.closest('button');
          if (!btn) return;
          if (btn.dataset.pin && window.pinPress) window.pinPress(btn.dataset.pin);
          else if (btn.dataset.pinAction === 'clear' && window.pinClear) window.pinClear();
          else if (btn.dataset.pinAction === 'back' && window.pinBackspace) window.pinBackspace();
        });
      