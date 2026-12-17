(function(){
const LS=localStorage,K='dc_accounts',S='hyperchat_session_v1',P='dc_prefs';
const J=(k,d)=>{try{return JSON.parse(LS.getItem(k))||d}catch(e){return d}};
const prefs=Object.assign({theme:'',accent:'#6750a4',font:15,compact:false},J(P,{}));
const $=s=>document.querySelector(s),el=(h)=>{const d=document.createElement('div');d.innerHTML=h.trim();return d.firstChild};
const IC={upd:'<path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>',home:'<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',feed:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.4 2.7a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.4-1a7 7 0 002 1.2L10 21h4l.4-2.7a7 7 0 002-1.2l2.4 1 2-3.4-2-1.5c.1-.4.2-.8.2-1.2z"/>',plus:'<path d="M12 5v14M5 12h14"/>',cam:'<path d="M3 7h12v10H3zM15 11l6-3v8l-6-3"/>',mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',scr:'<rect x="3" y="4" width="18" height="12"/><path d="M8 20h8M12 16v4"/>',end:'<path d="M3 15c5-5 13-5 18 0l-3 3-3-2v-2a10 10 0 00-6 0v2l-3 2z"/>'};
const svg=n=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`;
function applyPrefs(){
  document.body.classList.remove('dc-ash','dc-onyx','dc-light');
  if(prefs.theme)document.body.classList.add('dc-'+prefs.theme);
  document.documentElement.style.setProperty('--hg-accent',prefs.accent);
  document.documentElement.style.setProperty('--hg-accent-hover',prefs.accent+'cc');
  document.documentElement.style.setProperty('--hg-accent-soft',prefs.accent+'29');
  document.documentElement.style.setProperty('--hg-msg-font',prefs.font+'px');
  document.body.classList.toggle('hg-compact',!!prefs.compact);
  LS.setItem(P,JSON.stringify(prefs));
}
const uid=()=>(J(S,null)||{}).userId;
const bannerKey=u=>'dc_banner_'+u;

function track(){
  const u=uid(),n=$('#bottomUserName'),a=$('#bottomUserAvatar');
  if(!u||!n||!n.textContent.trim())return;
  let list=J(K,[]);const name=n.textContent.trim(),h=($('#bottomUserHandle')||{}).textContent||'';
  const bg=a?getComputedStyle(a).backgroundColor:'#7965e8',img=a&&a.querySelector('img')?a.querySelector('img').src:'';
  const rec={userId:u,name,handle:h,bg,img,ini:name.slice(0,2).toUpperCase()};
  const i=list.findIndex(x=>x.userId===u);
  if(i>=0){if(JSON.stringify(list[i])===JSON.stringify(rec))return;list[i]=rec}else if(list.length<3)list.push(rec);else return;
  LS.setItem(K,JSON.stringify(list));renderRail();
}
function avatarHtml(r){return r.img?`<img src="${r.img}" style="width:100%;height:100%;object-fit:cover">`:`<span style="background:${r.bg};width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff">${r.ini}</span>`}
function switchTo(id){
  if(typeof window.switchAccountInstant==='function'){window.switchAccountInstant(id);return;}
  const s=J(S,{})||{};if(s.userId===id)return;
  const v=JSON.stringify({userId:id,loginAt:Date.now(),lastSeen:Date.now()});
  LS.setItem(S,v);try{sessionStorage.setItem(S,v)}catch(e){}
  LS.setItem('hyperchat_last_login_v1',id);location.reload();
}
async function addAccount(){
  if(J(K,[]).length>=3){
    if(window.hgM3Alert)return window.hgM3Alert({title:'Лимит аккаунтов',desc:'Можно добавить максимум 3 аккаунта для быстрого переключения.'});
    return;
  }
  const ok = window.hgM3Confirm
    ? await window.hgM3Confirm({title:'Добавить аккаунт',desc:'Откроется QR-код. Отсканируйте его в приложении на Android под другим аккаунтом — он сохранится в левой панели.',confirmText:'Продолжить'})
    : true;
  if(!ok)return;
  track();
  LS.setItem('dc_pending_add','1');
  LS.removeItem('hyperchat_last_login_v1');
  try{sessionStorage.removeItem('hyperchat_last_login_v1')}catch(e){}
  if(window.logout)window.logout();
}
async function removeAccount(id){
  if(id===uid()){
    if(window.hgM3Alert)return window.hgM3Alert({title:'Активный аккаунт',desc:'Нельзя убрать активный аккаунт — сначала переключитесь на другой.'});
    return;
  }
  LS.setItem(K,JSON.stringify(J(K,[]).filter(x=>x.userId!==id)));renderRail(true);
}
let __lastRailSig='';
function renderRail(force){
  let r=$('#dcRail');if(!r){r=el('<nav id="dcRail"></nav>');$('#app').prepend(r);__lastRailSig='';}
  const list=J(K,[]),cur=uid();
  const feedOn = !$('#feedContainer')?.classList.contains('hidden');
  const sig = JSON.stringify(list)+'|'+cur+'|'+(feedOn?1:0);
  if(!force && sig===__lastRailSig)return;
  __lastRailSig=sig;
  r.innerHTML=`<button class="dcb ${!feedOn?'on':''}" title="Чаты" id="dcHome">${!feedOn?'<span class="dcpill"></span>':''}${svg('home')}</button><button class="dcb ${feedOn?'on':''}" title="Лента постов" id="dcFeed">${feedOn?'<span class="dcpill"></span>':''}${svg('feed')}</button><div class="dcsep"></div>`;
  list.forEach(a=>{
    const b=el(`<button class="dcb ${a.userId===cur?'on':''}" title="${String(a.name).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";")} ${String(a.handle).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";")} (ПКМ — убрать)">${a.userId===cur?'<span class="dcpill"></span>':''}${avatarHtml(a)}</button>`);
    b.onclick=()=>switchTo(a.userId);
    b.oncontextmenu=async e=>{e.preventDefault();const ok=window.hgM3Confirm?await window.hgM3Confirm({title:'Убрать аккаунт?',desc:'Убрать '+a.name+' из списка быстрого переключения?',confirmText:'Убрать',danger:true}):true;if(ok)removeAccount(a.userId)};
    r.appendChild(b);
  });
  if(list.length<3){const b=el('<button class="dcb dcadd" title="Добавить аккаунт">'+svg('plus')+'</button>');b.onclick=addAccount;r.appendChild(b)}
  const sp=el('<div style="flex:1"></div>');r.appendChild(sp);
  const ub=el('<button class="dcb" id="dcUpd" title="Обновления HYPERMES">'+svg('upd')+'</button>');
  ub.onclick=()=>{if(window.openHgUpdateModal){window.openHgUpdateModal();if(window.runManualUpdateCheck)window.runManualUpdateCheck();}};
  r.appendChild(ub);
  if(window.hgSyncUpdBtn)window.hgSyncUpdBtn();
  const g=el('<button class="dcb" title="Профиль и настройки">'+svg('gear')+'</button>');g.onclick=()=>{if(window.openSettingsModal)window.openSettingsModal('profile');else openDc();};r.appendChild(g);
  $('#dcHome').onclick=()=>{if(window.selectChat)window.selectChat(window.activeChatId||'global_chat');const b=$('#btnMobileBack');if(b)b.click()};
  $('#dcFeed').onclick=()=>{if(window.openFeedView)window.openFeedView()};
  window.dcUpdateRailActive=()=>renderRail(true);
}
function modal(html){
  const m=el('<div class="dcm"><div class="dcc">'+html+'</div></div>');
  m.onclick=e=>{if(e.target===m)m.remove()};document.body.appendChild(m);return m;
}
function profileCard(){
  const n=($('#chatHeaderTitle')||{}).textContent||'',st=($('#chatHeaderStatus')||{}).textContent||'';
  const av=$('#chatHeaderAvatar'),u=uid(),bn=LS.getItem(bannerKey(u))||'';
  const m=modal(`<div class="dcbanner relative overflow-hidden" style="${!bn.startsWith('data:') && bn ? `background-color:${bn} !important` : ''}">${bn.startsWith('data:') ? `<img src="${bn}" class="absolute inset-0 w-full h-full object-cover" />` : ''}</div>
  <div style="padding:0 20px 20px"><div style="width:84px;height:84px;margin-top:-42px;border:6px solid var(--dc-2);overflow:hidden;border-radius:50%" id="dcPAv"></div> <h2 style="font-size:20px;font-weight:800;margin-top:8px">${n}</h2><div style="color:var(--dc-m);font-size:13px">${st}</div>
  <div class="dcrow"><button class="dcbtn" id="dcMsg">Сообщение</button><button class="dcbtn g" id="dcCallBtn">Звонок</button></div></div>`);
  if(av)m.querySelector('#dcPAv').appendChild(av.cloneNode(true));
  m.querySelector('#dcMsg').onclick=()=>m.remove();
  m.querySelector('#dcCallBtn').onclick=()=>{m.remove();startCall()};
}
function openDc(){
  const u=uid(),cols=['#6750a4','#006a6a','#0b6bcb','#386a20','#a8452a','#984061','#7d5700'];
  const m=modal(`<div style="padding:20px"><h2 style="font-size:20px;font-weight:800">Настройки</h2>
  <h3 class="dcl">Тема</h3><div class="dcrow" id="dcT"></div>
  <h3 class="dcl">Цвет темы (Material You)</h3><div class="dcrow" id="dcA"></div><div class="dcrow"><input type="color" id="dcAc" value="${prefs.accent}" style="width:48px;height:32px;padding:0"></div>
  <h3 class="dcl">Размер текста сообщений: <span id="dcFv">${prefs.font}</span>px</h3><input type="range" min="12" max="20" value="${prefs.font}" id="dcF" style="width:100%">
  <label class="dcrow"><input type="checkbox" id="dcC" ${prefs.compact?'checked':''}> Компактный режим</label>
  <h3 class="dcl">Баннер профиля</h3><div class="dcbanner" id="dcBp" style="border-radius:8px"></div> <div class="dcrow" id="dcBc"></div><div class="dcrow"><button class="dcbtn g" id="dcBu">Загрузить картинку</button><button class="dcbtn g" id="dcBr">Сбросить</button><input type="file" accept="image/*" id="dcBf" hidden></div> <p style="font-size:12px;color:var(--dc-m)">Баннер сохраняется и синхронизируется с профилем.</p>
  <div class="dcrow"><button class="dcbtn" id="dcPrf">Мой профиль</button><button class="dcbtn g" id="dcSet">Настройки мессенджера</button></div></div>
  <style>.dcl{margin:16px 0 4px;font-size:12px;text-transform:uppercase;font-weight:700;color:var(--dc-m)}</style>`);
  const T=[['','Тёмная'],['ash','Графит'],['onyx','AMOLED'],['light','Светлая'],['auto','Авто']];
  T.forEach(([k,l])=>{const b=el(`<button class="dcbtn ${prefs.theme===k?'':'g'}">${l}</button>`);b.onclick=()=>{prefs.theme=k;applyPrefs();m.remove();openDc()};m.querySelector('#dcT').appendChild(b)});
  cols.forEach(c=>{const s=el(`<div class="dcsw" style="background:${c};border-color:${prefs.accent===c?'var(--md-os)':'transparent'}"></div>`);s.onclick=()=>{prefs.accent=c;applyPrefs();m.remove();openDc()};m.querySelector('#dcA').appendChild(s)});
  m.querySelector('#dcAc').oninput=e=>{prefs.accent=e.target.value;applyPrefs()};
  m.querySelector('#dcF').oninput=e=>{prefs.font=+e.target.value;m.querySelector('#dcFv').textContent=prefs.font;applyPrefs()};
  m.querySelector('#dcC').onchange=e=>{prefs.compact=e.target.checked;applyPrefs()};
  const setB=v=>{
    LS.setItem(bannerKey(u),v);
    if(u && window.dbUpdate){
      if(v.startsWith('data:') || /^https?:\/\//i.test(v)) window.dbUpdate('hg_users',u,{bannerUrl:v,bannerColor:''}).catch(()=>{});
      else window.dbUpdate('hg_users',u,{bannerColor:v,bannerUrl:''}).catch(()=>{});
    }
    const p=m.querySelector('#dcBp');
    if(v.startsWith('data:')){p.style.cssText='position:relative;overflow:hidden;border-radius:12px;';p.innerHTML=`<img src="${v}" class="w-full h-full object-cover block" />`;}else{p.innerHTML='';p.style.cssText=`background-color:${v||prefs.accent}!important;border-radius:12px`;}
  };
  setB(LS.getItem(bannerKey(u))||'');
  cols.forEach(c=>{const s=el(`<div class="dcsw" style="background:${c}"></div>`);s.onclick=()=>setB(c);m.querySelector('#dcBc').appendChild(s)});
  m.querySelector('#dcBu').onclick=()=>m.querySelector('#dcBf').click();
  m.querySelector('#dcBr').onclick=()=>setB('');
  m.querySelector('#dcBf').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image(),r=new FileReader();r.onload=()=>{im.onload=()=>{const c=document.createElement('canvas');c.width=680;c.height=240;c.getContext('2d').drawImage(im,0,0,680,240);setB(c.toDataURL('image/jpeg',.8))};im.src=r.result};r.readAsDataURL(f)};
  m.querySelector('#dcPrf').onclick=()=>{m.remove();profileCard()};
  m.querySelector('#dcSet').onclick=()=>{m.remove();window.openSettingsModal&&window.openSettingsModal('profile')};
}

function hook(){
  const t=$('#chatHeaderTitle');if(t&&!t.dataset.dc){t.dataset.dc=1;t.style.cursor='pointer';t.onclick=()=>{window.openChatInfoPanel&&window.openChatInfoPanel()}}
}
function init(){
  const f=document.createElement('link');f.rel='stylesheet';f.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';document.head.appendChild(f);
  applyPrefs();
  let tm=null;
  const run=()=>{tm=null;const a=$('#app');if(!a||a.classList.contains('hidden'))return;if(!$('#dcRail'))renderRail();hook();track()};
  const mo=new MutationObserver(()=>{if(tm)return;tm=setTimeout(run,400)});
  mo.observe($('#app')||document.body,{attributes:true,attributeFilter:['class']});
  const nm=$('#bottomUserName');if(nm)mo.observe(nm,{childList:true,characterData:true,subtree:true});
  setInterval(run,4000);
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
  