/* подтверждения опасных действий и жалобы в админ-панели */
addEventListener('load', function () {
  var busy = 0;
  var ask = function (title) {
    return window.hgM3Confirm ? window.hgM3Confirm({ title: title, desc: 'Подтвердите действие.' }) : Promise.resolve(window.confirm(title));
  };
  // имя функции → вопрос (там, где приложение само не спрашивает)
  var list = {
    logout: 'Выйти из аккаунта?', unpinSpecificMessage: 'Открепить сообщение?', unpinCurrentChatMessage: 'Открепить сообщение?',
    ctxDelete: 'Удалить сообщение?', deleteFeedPost: 'Удалить пост?', chatKickMember: 'Исключить участника?',
    toggleBlockUser: 'Изменить блокировку пользователя?', adminToggleBan: 'Изменить бан пользователя?',
    removeCustomAvatar: 'Удалить аватарку?', removeCustomBanner: 'Удалить баннер?', removePinCode: 'Убрать PIN-код?',
    resetAllSettings: 'Сбросить все настройки?', resetCustomColorsOnly: 'Сбросить цвета?', deleteCustomSticker: 'Удалить стикер?'
  };
  Object.keys(list).forEach(function (name) {
    var fn = window[name];
    if (typeof fn !== 'function') return;
    window[name] = async function () {
      if (busy) return fn.apply(this, arguments);
      if (!(await ask(list[name]))) return;
      busy++;
      try { return await fn.apply(this, arguments); } finally { busy--; }
    };
  });

  var RU = { post: 'Пост', user: 'Пользователь', channel: 'Канал', group: 'Группа', spam: 'Спам', abuse: 'Оскорбления', violence: 'Насилие', adult: '18+', scam: 'Мошенничество', illegal: 'Незаконное', other: 'Другое' };
  var reports = [], first = true;
  var isAdmin = function () {
    return ['btnHeaderAdmin', 'drawerBtnAdmin'].some(function (id) { var e = document.getElementById(id); return e && !e.classList.contains('hidden'); });
  };
  var who = function (id) { var u = window.hgx && hgx.users()[id]; return u ? u.displayName || u.username : id; };
  var body = document.getElementById('adminModalBody'), last = document.getElementById('adminTabBroadcast');
  var panel = document.createElement('div'), tab = null;
  var make = function (tag, text, parent) { var e = document.createElement(tag); if (text) e.textContent = text; parent.append(e); return e; };

  function draw() {
    if (tab) tab.textContent = 'Жалобы' + (reports.length ? ' (' + reports.length + ')' : '');
    panel.textContent = '';
    if (!reports.length) make('p', 'Новых жалоб нет.', panel);
    reports.forEach(function (r) {
      var card = make('div', '', panel);
      card.style.cssText = 'border:1px solid #8886;border-radius:12px;padding:12px;margin-bottom:10px;overflow-wrap:anywhere';
      make('b', (RU[r.kind] || r.kind) + ' · ' + (RU[r.reason] || r.reason), card);
      make('div', 'От: ' + who(r.reporter) + ' · ' + new Date(+r.created_at).toLocaleString('ru'), card);
      make('div', 'На: ' + (r.kind === 'user' ? who(r.target) : r.target), card);
      if (r.note) make('div', '«' + r.note + '»', card);
      var btn = function (label, run) {
        var b = make('button', label, card);
        b.type = 'button'; b.style.cssText = 'margin:8px 8px 0 0;padding:7px 12px;border:1px solid #8886;border-radius:8px';
        b.onclick = run;
      };
      if (r.kind === 'post') btn('Удалить пост', function () { window.deleteFeedPost(r.target); });
      if (r.kind === 'user') btn('Бан / разбан', function () { window.adminToggleBan(r.target); });
      var close = async function (status) {
        if (!(await ask(status === 'done' ? 'Отметить жалобу решённой?' : 'Отклонить жалобу?'))) return;
        try { await hgApi.request({ action: 'report_resolve', id: r.id, status: status }); load(); }
        catch (e) { window.showToast && showToast('Не получилось: ' + e.message, 'error'); }
      };
      btn('Решено', function () { close('done'); });
      btn('Отклонить', function () { close('dismissed'); });
    });
  }

  async function load() {
    if (!window.hgApi || !isAdmin()) return;
    var res;
    try { res = await hgApi.request({ action: 'reports_list' }); } catch (e) { return; }
    reports = res.reports || [];
    var seen = [];
    try { seen = JSON.parse(localStorage.getItem('hg_seen_reports') || '[]'); } catch (e) {}
    var fresh = reports.filter(function (r) { return seen.indexOf(r.id) < 0; });
    if (fresh.length) {
      var text = 'Новые жалобы: ' + fresh.length + '. Откройте админ-панель.';
      window.showToast && showToast(text, 'success');
      if (window.hgDesktop) hgDesktop.showNativeNotification({ title: 'HYPERMES', body: text, senderName: 'HYPERMES', text: text });
      else if (window.Notification && Notification.permission === 'granted') try { new Notification('HYPERMES', { body: text }); } catch (e) {}
      localStorage.setItem('hg_seen_reports', JSON.stringify(seen.concat(fresh.map(function (r) { return r.id; })).slice(-500)));
    }
    draw();
  }

  if (body && last) {
    panel.style.cssText = 'display:none;overflow:auto;padding:16px;flex:1;min-height:0';
    body.after(panel);
    tab = document.createElement('button');
    tab.type = 'button'; tab.className = last.className; tab.textContent = 'Жалобы';
    last.after(tab);
    var show = function (on) { panel.style.display = on ? 'block' : 'none'; body.style.display = on ? 'none' : ''; };
    last.parentElement.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      show(b === tab);
      if (b === tab) { draw(); load(); }
    });
  }
  setTimeout(load, 5000);
  setInterval(load, 30000);
});
