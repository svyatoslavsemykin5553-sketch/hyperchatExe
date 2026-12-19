(function(){
const $=id=>document.getElementById(id),H=()=>window.__hg,X=()=>window.hgx;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const day=t=>new Date(Number(t)).toLocaleDateString('ru-RU');
const prem=()=>{try{return !!(H()&&H().isPremium())}catch(e){return false}};

/* ---------- иконки ---------- */
const IC={
 star:'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z',
 eyeOff:'M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.8 9.8 0 0112 5c5 0 9 4 10 7a11 11 0 01-3.2 4.4M6.1 6.1A11 11 0 002 12c1 3 5 7 10 7a9.7 9.7 0 004-.9',
 timer:'M12 8v5l3 2M9 2h6M12 21a8 8 0 100-16 8 8 0 000 16z',
 ghost:'M5 21V11a7 7 0 0114 0v10l-2.5-2-2 2-2.5-2-2.5 2-2-2zM9.5 11h.01M14.5 11h.01',
 smile:'M12 21a9 9 0 100-18 9 9 0 000 18zM8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01',
 palette:'M12 3a9 9 0 100 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A3.6 3.6 0 0021 9.8C21 6 17 3 12 3zM7.5 12h.01M10 8h.01M14 8h.01',
 image:'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
 card:'M3 6h18v12H3zM8 11a2 2 0 100-4 2 2 0 000 4zM5.5 16c.5-2 5-2 5 0M14 10h4M14 14h4',
 folder:'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
 search:'M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z',
 download:'M12 4v11M7 11l5 5 5-5M5 20h14',
 text:'M4 6h16M4 12h16M4 18h10',
 badge:'M12 2.8l2.3 1.9 3-.1 1 2.8 2.5 1.7-.8 2.9.8 2.9-2.5 1.7-1 2.8-3-.1L12 21.2l-2.3-1.9-3 .1-1-2.8-2.5-1.7.8-2.9-.8-2.9 2.5-1.7 1-2.8 3 .1zM8.5 12.2l2.5 2.5 4.5-4.7',
 chart:'M4 19V5M4 19h17M8 16v-5M13 16V7M18 16v-8'
};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;

/* ---------- реакции ---------- */
const FREE_R=['❤️','🔥','👍','😂','⚡','💯','👎','😮','😢','🙏','🎉','👏'];
const PREM_R=['🥰','😍','🤩','😭','🤯','🥳','😎','🫡','💔','🤝','💀','👀','✨','🌹','🍀','🏆','💎','👑','🚀','🫶','😈','🤡','🧠','🦄'];
window.hgGhostOn=()=>{try{return prem()&&!!X().settings().ghostTyping}catch(e){return false}};
window.hgReactPicker=function(ev,msgId){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  const old=$('hgReactPicker');if(old){old.remove();if(old.dataset.msg===msgId)return}
  const p=document.createElement('div');p.id='hgReactPicker';p.dataset.msg=msgId;
  const on=prem();
  p.innerHTML='<div class="rp-h">Реакции</div><div class="rp-g">'+FREE_R.map(e=>`<button type="button" data-e="${e}">${e}</button>`).join('')+'</div>'
    +'<div class="rp-h">Premium'+(on?'':'<a data-up="1">Открыть</a>')+'</div><div class="rp-g">'+PREM_R.map(e=>`<button type="button" data-e="${e}" class="${on?'':'lock'}" data-p="1">${e}</button>`).join('')+'</div>';
  document.body.appendChild(p);
  const r=(ev&&ev.currentTarget&&ev.currentTarget.getBoundingClientRect)?ev.currentTarget.getBoundingClientRect():{left:innerWidth/2,right:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2};
  const w=p.offsetWidth,h=p.offsetHeight;
  p.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';
  p.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-h-8))+'px';
  p.onclick=e=>{
    e.stopPropagation();
    if(e.target.closest('[data-up]')){p.remove();return window.openPremium()}
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.p&&!on){p.remove();window.showToast('Эти реакции доступны в Premium','error');return window.openPremium()}
    p.remove();window.toggleReaction(msgId,b.dataset.e);
  };
  setTimeout(()=>{const off=e=>{if(!p.contains(e.target)){p.remove();document.removeEventListener('pointerdown',off,true)}};document.addEventListener('pointerdown',off,true)},0);
};

/* ---------- «О себе» до 500 символов ---------- */
setInterval(()=>{if(!prem())return;const b=$('setProfBio');if(b&&b.maxLength!==500)b.maxLength=500},1500);

/* ---------- окно Premium ---------- */
let info=null,plan='',error='',busy=false;
const box='';
function plansCalc(){
  const list=(info&&info.plans)||[];
  const num=x=>{const v=parseFloat(String(x.price||'').replace(',','.').replace(/[^\d.]/g,''));return isFinite(v)&&v>0?v:0};
  const cur=(String(list.find(x=>x.price)?.price||'').replace(/[\d\s.,]/g,'').trim())||'₽';
  const per=x=>num(x)&&x.days?num(x)/(x.days/30):0;
  const base=Math.max(...list.map(per),0);
  return list.map(x=>({...x,per:per(x),cur,save:base&&per(x)&&per(x)<base*0.97?Math.round((1-per(x)/base)*100):0}));
}
function features(f,p){
  return [
   ['smile','24 эксклюзивные реакции','Расширенный набор реакций на сообщения: от 🥰 и 🤯 до 👑 и 🦄. Без Premium доступны только 12 базовых.',1,''],
   ['ghost','Режим призрака','Пишите, не показывая собеседникам «печатает…». Включается одним переключателем.',1,''],
   ['eyeOff','Невидимка','Заходите в сеть незаметно и скрывайте время последнего визита, скрывается на сервере.',0,''],
   ['timer','Исчезающие сообщения','Сообщения самоудаляются через заданное время — без следов в переписке.',0,''],
   ['palette','Ник, который выделяет','Свой цвет имени, переливающийся градиент и эмодзи-статус рядом с ником. Видно всем.',0,''],
   ['image','Анимированные аватар и баннер','GIF, анимированный WebP и APNG вместо статичных картинок.',0,''],
   ['card','Карточка профиля','Тема карточки и собственная надпись-бейдж в профиле.',0,''],
   ['folder','Папки и закрепы','Разложите чаты по папкам и закрепите нужные наверху списка.',0,`${f.folders}→${p.folders} папок`],
   ['chart','Creator Studio','Статистика ваших каналов: подписчики, публикации, просмотры и реакции в одном месте.',0,''],
   ['search','Поиск по всем чатам','Находите сообщения сразу во всех переписках, а не только в открытом чате.',0,''],
   ['download','Сохранение переписки','Выгрузка любого чата в текстовый файл в один клик.',0,''],
   ['text','Длинное «О себе»','Расскажите о себе подробнее: 500 символов вместо 160.',1,'500 симв.'],
   ['badge','Значок Premium','Фиолетовая звезда рядом с именем в чатах и профиле.',0,'']
  ];
}
function view(){
  const u=(H()&&H().user())||{},b=u.badges||{},on=!!(window.hgIsPremium&&window.hgIsPremium(b));
  const f=(info&&info.free)||{folders:2,pins:3},p=(info&&info.prem)||{folders:20,pins:20};
  const left=on&&b.premiumUntil?Math.max(0,Math.ceil((b.premiumUntil-Date.now())/864e5)):0;
  const pending=((info&&info.mine)||[]).find(r=>r.status==='pending'),last=((info&&info.mine)||[])[0];
  const plans=plansCalc();
  const pill=on?`<div class="pm2-pill">${svg('star').replace('<svg','<svg style="width:15px;height:15px;fill:currentColor;stroke:none"')}${b.premiumUntil?'Активен до '+day(b.premiumUntil)+' · осталось '+left+' дн.':'Активен навсегда'}</div>`:'';
  const feats=features(f,p).map(x=>`<div class="pm2-f"><div class="pm2-ic">${svg(x[0])}</div><div class="pm2-ft"><b>${esc(x[1])}${x[3]?'<span class="pm2-new">NEW</span>':''}</b><span class="d">${esc(x[2])}</span></div>${x[4]?`<div class="pm2-cmp">${esc(x[4])}</div>`:''}</div>`).join('');
  let buy='';
  if(!info)buy=`<div class="pm2-card">${error?esc(error):'Загружаем тарифы…'}</div>`;
  else if(pending)buy=`<div class="pm2-card"><b>Заявка на проверке</b><div style="color:var(--md-osv)">Отправлена ${day(pending.created_at)}, срок ${esc(pending.days)} дн. Администратор подтвердит оплату вручную.</div><button type="button" class="pm2-ghost" data-act="cancel">Отозвать заявку</button></div>`;
  else buy=`${last&&last.status==='rejected'?`<div class="pm2-card" style="margin-bottom:10px;color:var(--md-er)">Прошлая заявка отклонена${last.reason?': '+esc(last.reason):''}</div>`:''}
    <div class="pm2-plans" style="margin-top:6px">${plans.map(x=>`<button type="button" class="pm2-plan ${plan===x.key?'on':''}" data-id="${esc(x.key)}">${x.save?`<span class="pm2-save">Выгода ${x.save}%</span>`:''}<span class="t">${esc(x.title)}</span><span class="p">${x.price?esc(x.price):'—'}</span><span class="m">${x.per&&x.days>31?'≈ '+Math.round(x.per)+' '+esc(x.cur)+' / мес':(x.days+' дн.')}</span></button>`).join('')}</div>
    ${info.payText?`<div class="pm2-card" style="margin-top:12px;white-space:pre-wrap">${esc(info.payText)}</div>`:''}
    <div class="pm2-card" style="margin-top:10px"><b>Подтверждение оплаты</b><textarea id="pmNote" rows="2" maxlength="400" placeholder="Как оплатили: имя отправителя или номер перевода"></textarea></div>`;
  const ghost=!!(X()&&X().settings().ghostTyping);
  const tune=on?`<div class="pm2-sec"><div class="pm2-h">Настройки Premium</div>
    <div class="pm2-card"><div class="pm2-row"><div><b>Режим призрака</b><div style="color:var(--md-osv);font-size:12.5px">Не показывать, что вы печатаете</div></div><button type="button" class="pm2-sw" role="switch" aria-checked="${ghost}" aria-label="Режим призрака" data-act="ghost"></button></div></div>
    <div class="pm2-card"><button type="button" class="pm2-ghost" data-act="creator">Открыть Creator Studio</button>${window.hgStyleControls?window.hgStyleControls(true):''}<button type="button" class="pm2-ghost" data-act="search">Поиск по всем чатам</button>
    <div style="margin-top:10px;color:var(--md-osv);font-size:12.5px">Закрепить чат или добавить в папку: правый клик по чату, на телефоне — долгое нажатие. Сохранить переписку: то же меню.</div></div></div>`:'';
  const cta=(!info||pending)?'':`<button type="button" class="pm2-cta" data-act="send" ${busy?'disabled':''}>${on?'Продлить Premium':'Оформить Premium'}</button><div class="pm2-note">Оплата подтверждается администратором вручную, обычно быстро</div>`;
  return `<div class="pm2"><button type="button" class="pm2-x" data-act="close" aria-label="Закрыть"></button>
   <div class="pm2-body">
    <div class="pm2-hero"><div class="pm2-star"><svg viewBox="0 0 24 24"><path d="${IC.star}"/></svg></div><div class="pm2-title">HYPERMES Premium</div><div class="pm2-sub">${on?'Спасибо, что поддерживаете проект!':'Больше возможностей, больше самовыражения, больше приватности'}</div>${pill}</div>
    ${tune}
    <div class="pm2-sec"><div class="pm2-h">Что входит</div><div class="pm2-feats">${feats}</div></div>
    <div class="pm2-sec"><div class="pm2-h">${on?'Продлить подписку':'Выберите тариф'}</div>${buy}</div>
    <div style="height:8px"></div>
   </div>${cta?`<div class="pm2-foot">${cta}</div>`:''}</div>`;
}
const draw=()=>{const m=$('pmModal');if(!m)return;const ta=$('pmNote'),v=ta?ta.value:'',foc=ta&&document.activeElement===ta;
  if(window.HGDom&&window.HGDom.morph)window.HGDom.morph(m,view());else m.innerHTML=view();
  const n=$('pmNote');if(n&&v){n.value=v;if(foc)n.focus()}};
async function load(){
  try{info=await window.hgApi.premiumInfo();plan=plan||(info.plans&&info.plans[0]&&info.plans[0].key)||'';error=''}
  catch(e){error='Не удалось загрузить тарифы. Проверьте сеть и откройте окно снова.'}
  draw();
}
window.hgOpenCreatorStudio=function(){
  if(!prem()){window.showToast('Creator Studio доступна в HYPERMES Premium','error');return window.openPremium()}
  const bridge=window.__hgx||{},uid=String(bridge.uid||'');
  const chats=Object.values(bridge.chats||{}).filter(c=>c&&c.type==='channel'&&(String(c.ownerId)===uid||(Array.isArray(c.admins)&&c.admins.map(String).includes(uid))));
  const posts=Array.isArray(bridge.postsList)?bridge.postsList:[];
  const countReactions=value=>{
    if(!value||typeof value!=='object')return 0;
    return Object.values(value).reduce((sum,v)=>sum+(Array.isArray(v)?v.length:(v&&typeof v==='object'?Object.keys(v).length:(v?1:0))),0);
  };
  const rows=chats.map(c=>{
    const ownPosts=posts.filter(p=>p&&String(p.channelId)===String(c.id));
    const views=ownPosts.reduce((n,p)=>n+(Array.isArray(p.views)?p.views.length:(Number(p.views)||0)),0);
    const reactions=ownPosts.reduce((n,p)=>n+countReactions(p.reactions),0);
    const members=Array.isArray(c.members)?c.members.length:0;
    return {name:c.title||'Канал без названия',id:c.id,members,posts:ownPosts.length,views,reactions};
  }).sort((a,b)=>b.views-a.views);
  const total=rows.reduce((a,r)=>({members:a.members+r.members,posts:a.posts+r.posts,views:a.views+r.views,reactions:a.reactions+r.reactions}),{members:0,posts:0,views:0,reactions:0});
  const modal=document.createElement('div');modal.id='hgCreatorStudio';
  const fmt=n=>Number(n||0).toLocaleString('ru-RU');
  modal.innerHTML=`<section class="hgc-box" role="dialog" aria-modal="true" aria-label="Creator Studio">
    <header class="hgc-head"><div><div class="hgc-kicker">HYPERMES PREMIUM</div><h2>Creator Studio</h2><p>Статистика ваших каналов</p></div><button type="button" data-close aria-label="Закрыть">×</button></header>
    <div class="hgc-body">
      <div class="hgc-stats"><div><b>${fmt(total.members)}</b><span>Подписчики</span></div><div><b>${fmt(total.posts)}</b><span>Публикации</span></div><div><b>${fmt(total.views)}</b><span>Просмотры</span></div><div><b>${fmt(total.reactions)}</b><span>Реакции</span></div></div>
      <div class="hgc-label">МОИ КАНАЛЫ</div>
      ${rows.length?rows.map(r=>`<article class="hgc-channel"><div class="hgc-channel-name">${esc(r.name)}</div><div class="hgc-channel-meta"><span>${fmt(r.members)} подписч.</span><span>${fmt(r.posts)} постов</span><span>${fmt(r.views)} просмотров</span><span>${fmt(r.reactions)} реакций</span></div><button type="button" data-open-channel="${esc(r.id)}">Открыть канал</button></article>`).join(''):'<div class="hgc-empty">Пока нет каналов, которыми вы владеете или управляете. Создайте канал или получите права администратора — статистика появится здесь.</div>'}
      <p class="hgc-footnote">Показатели рассчитаны по данным, доступным веб-версии. Просмотры суммируются по счётчикам публикаций; уникальный охват и динамика по дням пока не рассчитываются.</p>
    </div></section>`;
  document.body.appendChild(modal);
  modal.addEventListener('click',e=>{
    if(e.target===modal||e.target.closest('[data-close]'))return modal.remove();
    const b=e.target.closest('[data-open-channel]');if(b){const id=b.dataset.openChannel;modal.remove();bridge.openChat&&bridge.openChat(id)}
  });
  const key=e=>{if(e.key==='Escape'){modal.remove();document.removeEventListener('keydown',key)}};
  document.addEventListener('keydown',key);
};

window.openPremium=function(){
  const old=$('pmModal');if(old)old.remove();
  const m=document.createElement('div');m.id='pmModal';document.body.appendChild(m);draw();load();
  const esc_=e=>{if(e.key==='Escape'){m.remove();document.removeEventListener('keydown',esc_)}};document.addEventListener('keydown',esc_);
  m.onclick=async e=>{
    const t=e.target.closest('button'),act=t&&t.dataset.act;
    if(e.target===m||act==='close')return m.remove();
    if(t&&t.dataset.id){plan=t.dataset.id;return draw()}
    if(t&&t.dataset.st){await H().saveStyle({[t.dataset.st]:t.dataset.v});return window.showToast('Сохранено','success')}
    if(act==='ghost'){const S=X().settings();S.ghostTyping=!S.ghostTyping;X().save();window.showToast(S.ghostTyping?'Режим призрака включён':'Режим призрака выключен','success');return draw()}
    if(act==='search')return window.hgSearchAll();
    if(act==='creator')return window.hgOpenCreatorStudio();
    if(!act||t.disabled)return;
    const note=(($('pmNote')||{}).value||'').trim();
    if(act==='send'&&note.length<3){const n=$('pmNote');if(n){n.scrollIntoView({block:'center',behavior:'smooth'});n.focus()}return window.showToast('Напишите, как вы оплатили (минимум 3 символа)','error')}
    busy=true;draw();
    try{
      if(act==='send')await window.hgApi.premiumRequest(plan,note);else await window.hgApi.premiumCancel();
      window.showToast(act==='send'?'Заявка отправлена':'Заявка отозвана','success');await load();
    }catch(err){window.showToast((err&&err.message)||'Не получилось, попробуйте ещё раз','error')}
    busy=false;draw();
  };
};
})();