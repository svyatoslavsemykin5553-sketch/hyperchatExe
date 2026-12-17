
/* нет сети или сервер недоступен: запасная копия, чтобы приложение всё равно открывалось */
if (!window.HG) {
/* Общий код HYPERMES для веба, Android и компьютера */
window.HG = (() => {
  // отрисовка без мерцания: неизменившиеся элементы не пересоздаются
  function morph(el, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    const pool = new Map();
    el.childNodes.forEach(n => {
      if (n.__src === undefined) return;
      if (!pool.has(n.__src)) pool.set(n.__src, []);
      pool.get(n.__src).push(n);
    });
    let at = el.firstChild;
    Array.from(t.content.childNodes).forEach(fresh => {
      const src = fresh.nodeType === 1 ? fresh.outerHTML : fresh.textContent;
      const node = pool.get(src)?.shift() || fresh;
      node.__src = src;
      if (node === at) at = at.nextSibling;
      else el.insertBefore(node, at);
    });
    while (at) { const next = at.nextSibling; at.remove(); at = next; }
  }

  // очередь отправки: сообщение не теряется без сети и не дублируется (id тот же)
  function createOutbox({ request, uid, onReject }) {
    const KEY = 'hg_outbox_v1';
    let queue = [];
    try { queue = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
    let busy = false;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(queue)); } catch (e) {} };
    async function flush() {
      if (busy) return;
      busy = true;
      try {
        let item;
        while ((item = queue.find(q => q.owner === uid()))) {
          try { await request(item.payload); }
          catch (e) {
            if (/fetch|network|load failed|timeout|abort|перегружен|DB connection|HTTP (0|429|5\d\d)|connect|resolve host|Войдите в аккаунт заново/i.test(String(e && e.message))) break;
            onReject(e);
          }
          queue.splice(queue.indexOf(item), 1);
          save();
        }
      } finally { busy = false; }
    }
    setInterval(flush, 4000);
    window.addEventListener('online', flush);
    return {
      send(payload) { queue.push({ owner: uid(), payload }); save(); return flush(); },
      // неотправленные сообщения остаются на экране
      addPending(data) {
        queue.filter(q => q.owner === uid()).forEach(({ payload: p }) => {
          data.hg_messages = { ...data.hg_messages, [p.id]: { ...p.data, pending: true } };
        });
      }
    };
  }

  // синхронизация: long polling, приходят только изменения
  function createSync({ request, token, apply, render, writing, ready, outbox }) {
    let snap = null, seq = 0, owner = '', shown = '';
    async function sync(isInitial = false, wait = 0) {
      if (writing() && !isInitial) return;
      const now = token();
      if (now !== owner) { owner = now; snap = null; seq = 0; shown = ''; }
      const json = await request({ action: 'sync', since: (isInitial || !snap) ? 0 : seq, wait });
      if (token() !== now) return;
      if (json.now) window.hgSkew = json.now - Date.now();
      if (json.full || json.full === undefined) { snap = json.data; seq = json.seq || 0; }
      else if (snap && json.seq >= seq) {
        Object.entries(json.data || {}).forEach(([c, rows]) => { snap[c] = { ...snap[c], ...rows }; });
        (json.deleted || []).forEach(([c, id]) => { if (snap[c]) delete snap[c][id]; });
        seq = json.seq;
      }
      if (writing() && !isInitial) return;
      const copy = JSON.parse(JSON.stringify(snap));
      outbox.addPending(copy);
      const sig = JSON.stringify(copy).replace(/"lastSeenAt":(\d+)/g, (m, t) => 'seen' + Math.floor(t / 10000));
      if (!isInitial && sig === shown) return;
      shown = sig;
      apply(copy, isInitial);
      if (!isInitial) render();
    }
    // при сбоях пауза растёт (3 с → 30 с), чтобы не «долбить» перегруженный сервер
    let fails = 0;
    setTimeout(async function live() {
      let pause = 300;
      try {
        if (ready() && token()) { await sync(false, document.hidden ? 0 : 15); fails = 0; }
        else pause = 2000;
      } catch (e) { fails++; pause = Math.min(Math.round(3000 * Math.pow(1.7, fails - 1)), 30000); }
      setTimeout(live, document.hidden ? Math.max(10000, pause) : pause);
    }, 1000);
    // обычные обновления не накладываются друг на друга (live, возврат в приложение, запись)
    let flight = null;
    function syncCoalesced(isInitial = false, wait = 0) {
      if (isInitial || wait > 0) return sync(isInitial, wait);
      if (flight) return flight;
      flight = sync(false, 0).finally(() => { flight = null; });
      return flight;
    }
    return syncCoalesced;
  }
  return { morph, createOutbox, createSync };
})();
}
