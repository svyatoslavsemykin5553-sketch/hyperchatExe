(function(){
const $=id=>document.getElementById(id),H=()=>window.__hg;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const day=t=>new Date(Number(t)).toLocaleDateString('ru-RU');
let info=null,plan='',error='';
const box='border:1px solid var(--md-olv);border-radius:16px;padding:14px;margin-top:12px';
const btn='width:100%;padding:12px;border:0;border-radius:999px;background:var(--md-p);color:var(--md-op);font-weight:700;margin-top:10px';
function view(){
  const u=(H()&&H().user())||{},b=u.badges||{},on=!!window.hgIsPremium?.(b);
  const f=info?.free||{folders:2,pins:3,templates:3},p=info?.prem||{folders:20,pins:20,templates:50};
  const rows=[['Папки чатов',f.folders,p.folders],['Закреплённые чаты',f.pins,p.pins],['Невидимка и скрытое время визита','—',''],['Исчезающие сообщения','—',''],['Анимированные аватар и баннер','—',''],['Цвет и переливающийся ник, видны всем','—',''],['Эмодзи-статус у имени','—',''],['Поиск по всем чатам','—',''],['Сохранение переписки в файл','—','']];
  const pending=(info?.mine||[]).find(r=>r.status==='pending'),last=(info?.mine||[])[0];
  let req;
  if(!info)req=`<div style="${box}">${error?esc(error):'Загружаем тарифы…'}</div>`;
  else if(pending)req=`<div style="${box}"><b>Заявка на проверке</b><div>Отправлена ${day(pending.created_at)}, срок ${esc(pending.days)} дн.</div><button type="button" data-act="cancel" style="${btn}">Отозвать заявку</button></div>`;
  else req=`${last?.status==='rejected'?`<div style="${box}">Прошлая заявка отклонена${last.reason?': '+esc(last.reason):''}</div>`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${(info.plans||[]).map(x=>`<button type="button" class="m3chip ${plan===x.key?'on':''}" data-id="${esc(x.key)}">${esc(x.title)}${x.price?', '+esc(x.price):''}</button>`).join('')}</div>
    ${info.payText?`<div style="${box};white-space:pre-wrap">${esc(info.payText)}</div>`:''}
    <textarea id="pmNote" rows="3" maxlength="400" placeholder="Как оплатили: имя отправителя или номер перевода" style="${box};width:100%;background:transparent;color:inherit"></textarea>
    <button type="button" data-act="send" style="${btn}">${on?'Продлить':'Отправить заявку'}</button>`;
  return `<div class="pm-card" style="display:block;width:min(440px,100%);max-height:90vh;overflow:auto;background:var(--md-s2);color:var(--md-os);border-radius:28px;padding:20px;font-size:13px">
    <div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:19px;font-weight:800">HYPERMES Premium</div><button type="button" data-act="close" aria-label="Закрыть" style="font-size:24px;padding:0 8px"></button></div>
    <div style="color:var(--md-osv)">${on?(b.premiumUntil?'Активен до '+day(b.premiumUntil):'Активен навсегда'):'Подписка не активна'}</div>
    <table style="width:100%;margin-top:12px;border-collapse:collapse"><tr><th></th><th style="padding:4px 8px">Обычный</th><th>Premium</th></tr>
    ${rows.map(r=>`<tr style="border-top:1px solid var(--md-olv)"><td style="padding:8px 0">${r[0]}</td><td style="text-align:center">${r[1]}</td><td style="text-align:center;font-weight:700;color:var(--md-p)">${r[2]}</td></tr>`).join('')}</table>
    ${window.hgStyleControls(on)}<button type="button" data-act="search" style="${btn}">Поиск по всем чатам</button>
    <div style="margin-top:12px;color:var(--md-osv)">Закрепить чат или добавить в папку: правый клик по чату, на телефоне долгое нажатие. Новая папка: «＋ Папка» над списком чатов.</div>
    ${req}</div>`;
}
const draw=()=>{const m=$('pmModal');if(m)window.HGDom.morph(m,view())};
async function load(){
  try{info=await window.hgApi.premiumInfo();plan=plan||info.plans?.[0]?.key||'';error=''}
  catch(e){error='Не удалось загрузить тарифы. Проверьте сеть и откройте окно снова.'}
  draw();
}
window.openPremium=function(){
  $('pmModal')?.remove();
  const m=document.createElement('div');m.id='pmModal';
  m.style.cssText='position:fixed;inset:0;z-index:420;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.5)';
  document.body.appendChild(m);draw();load();
  m.onclick=async e=>{
    const t=e.target.closest('button'),act=t?.dataset.act;
    if(e.target===m||act==='close')return m.remove();
    if(t?.dataset.id){plan=t.dataset.id;return draw()}
    if(t?.dataset.st){await H().saveStyle({[t.dataset.st]:t.dataset.v});return window.showToast('Сохранено','success')}
    if(act==='search')return window.hgSearchAll();
    if(!act||t.disabled)return;
    const note=($('pmNote')?.value||'').trim();
    if(act==='send'&&note.length<3)return window.showToast('Напишите, как вы оплатили (минимум 3 символа)','error');
    t.disabled=true;
    try{
      if(act==='send')await window.hgApi.premiumRequest(plan,note);else await window.hgApi.premiumCancel();
      window.showToast(act==='send'?'Заявка отправлена':'Заявка отозвана','success');await load();
    }catch(err){window.showToast(err?.message||'Не получилось, попробуйте ещё раз','error')}
    t.disabled=false;
  };
};

function drawer() {
  const nav = document.querySelector('#mainDrawer nav');
  if (!nav || $('drawerPremium')) return;
  const f = nav.querySelector('button');
  if (!f) return;
  const b = document.createElement('button');
  b.id = 'drawerPremium';
  b.type = 'button';
  b.className = f.className.replace('hidden', '');
  b.innerHTML = '<span class="inline-flex items-center justify-center w-5"><svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.5L9.75 6.25L14.5 8L9.75 9.75L8 14.5L6.25 9.75L1.5 8L6.25 6.25L8 1.5Z"/></svg></span><span>Premium</span>';
  b.onclick = () => {
    if (window.closeDrawer) window.closeDrawer();
    window.openPremium();
  };
  nav.insertBefore(b, nav.firstChild);
}
setInterval(drawer, 1500);
})();