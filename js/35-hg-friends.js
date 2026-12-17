(function(){
const st={friends:[],incoming:[],outgoing:[]};
let again=false,sig='',q='',busy=false,loaded=false,tab='online',owner='';
function own(){const id=meId();if(id!==owner){owner=id;sig='';q='';Object.assign(st,{friends:[],incoming:[],outgoing:[]});}return id}
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const users=()=>(window.hgx&&window.hgx.users())||{};
const meId=()=>{const u=window.__hg&&window.__hg.user();return u?u.id:''};
const api=p=>window.hgApi.request(p);
const toast=(t,k)=>window.showToast&&window.showToast(t,k||'info');
const nm=id=>{const u=users()[id];return u?u.displayName:id};
function redraw(){
  drawModal();
  if(window.hgRerenderInfo)window.hgRerenderInfo();
}

function ensureModal(){
  let m=document.getElementById('hgFriendsModal');if(m)return m;
  m=document.createElement('div');m.id='hgFriendsModal';
  m.innerHTML='<div class="box"><div class="hd"><b>Друзья</b><button class="cl" type="button" aria-label="Закрыть" onclick="HGF.close()"></button></div><div class="bd" id="hgFriendsBody"></div></div>';
  m.addEventListener('mousedown',e=>{if(e.target===m)window.HGF.close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&m.classList.contains('open'))window.HGF.close()});
  document.body.appendChild(m);return m;
}
function drawModal(){
  const m=document.getElementById('hgFriendsModal');if(!m||!m.classList.contains('open'))return;
  const body=document.getElementById('hgFriendsBody');
  const old=document.getElementById('hgFrSearch');const v=old?old.value:'';const focus=old&&document.activeElement===old;
  body.innerHTML=window.HGF.render();
  const n=document.getElementById('hgFrSearch');if(n&&v){n.value=v;if(focus)n.focus()}
}
async function refresh(force){
  const who=own();if(!who)return;if(busy){if(force)again=true;return}busy=true;
  try{
    const r=await api({action:'friends'});
    if(meId()!==who)return;
    const next={friends:r.friends||[],incoming:r.incoming||[],outgoing:r.outgoing||[]};
    const s=JSON.stringify(next);
    window.hgFriendNotify(meId(),next.incoming);
    if(s!==sig||force){sig=s;Object.assign(st,next);loaded=true;redraw();}
  }catch(e){}finally{busy=false;if(again){again=false;refresh(true)}}
}
async function act(action,id,okText){
  try{const r=await api({action,user:id});if(okText)toast(action==='friend_request'&&r.status==='friends'?'Теперь вы друзья':okText,'success');}
  catch(e){toast(e&&e.message?e.message:'Не получилось','error')}
  await refresh(true);
}
function userRow(id,right){
  const u=users()[id]||{id,displayName:id,username:'@'+id,initials:'?'};
  return `<div class="hg-row">
    <div onclick="HGF.close();openUserProfile('${esc(id)}')" style="cursor:pointer">${window.__hgAvatar?window.__hgAvatar(u):''}</div>
    <div class="grow"><div class="nm">${esc(u.displayName)}</div><div class="sb">${esc(u.username||'')}</div></div>${right}</div>`;
}
window.HGF={
  open:()=>{ensureModal().classList.add('open');drawModal();refresh(true)},
  close:()=>{const m=document.getElementById('hgFriendsModal');if(m)m.classList.remove('open')},
  isFriend:id=>(own(),st.friends.includes(id)),
  state:()=>st,
  refresh,
  count:()=>st.incoming.length,
  add:async id=>{await act('friend_request',id,'Заявка отправлена')},
  accept:async id=>{await act('friend_accept',id,'Теперь вы друзья')},
  remove:async id=>{await act('friend_remove',id)},
  removeAsk:async id=>{if(await window.hgM3Confirm({title:'Удалить из друзей?',desc:nm(id)+' пропадёт из списка друзей.',confirmText:'Удалить',danger:true}))await act('friend_remove',id,'Удалён из друзей')},
  addByName:async()=>{
    const inp=document.getElementById('hgFrSearch');if(!inp)return;
    const raw=inp.value.trim().replace(/^@+/,'').toLowerCase().replace(/[^a-z0-9_а-яё]/gi,'');
    if(!raw)return;
    const id=Object.keys(users()).find(k=>k.toLowerCase()===raw);
    if(!id){toast('Пользователь не найден','error');return}
    if(id===meId()){toast('Это ваш аккаунт','error');return}
    inp.value='';q='';await act('friend_request',id,'Заявка отправлена');
  },
  inviteSelect:chat=>{
    const mem=new Set(chat.members||[]);
    const opts=st.friends.filter(id=>!mem.has(id)&&users()[id]);
    if(!opts.length)return '<select id="addMemberInput" disabled class="hg-invite-sel"><option>Нет друзей для приглашения</option></select>';
    return '<select id="addMemberInput">'+opts.map(id=>`<option value="${esc(id)}">${esc(users()[id].displayName)} · ${esc(users()[id].username||id)}</option>`).join('')+'</select>';
  },
  profileBtn:id=>{
    if(id===meId())return '';
    if(st.friends.includes(id))return `<button onclick="HGF.removeAsk('${esc(id)}')" title="Удалить из друзей" class="hg-btn sm">В друзьях </button>`;
    if(st.outgoing.includes(id))return `<button onclick="HGF.remove('${esc(id)}')" title="Отменить заявку" class="hg-btn sm">Заявка отправлена</button>`;
    if(st.incoming.includes(id))return `<button onclick="HGF.accept('${esc(id)}')" class="hg-btn sm pri">Принять заявку</button>`;
    return `<button onclick="HGF.add('${esc(id)}')" class="hg-btn sm pri">+ В друзья</button>`;
  },
  render:()=>{
    const all=st.friends.filter(id=>users()[id]),inc=st.incoming.filter(id=>users()[id]),out=st.outgoing.filter(id=>users()[id]);
    const on=id=>{const u=users()[id];return !!u.isOnline&&Date.now()+(window.hgSkew||0)-(u.lastSeenAt||0)<30000};
    const online=all.filter(on);
    const tabs=[['online','В сети'],['all','Все'],['pending','Ожидание'],['add','Добавить в друзья']];
    const bar=`<div class="hg-frtabs" role="tablist">${tabs.map(([k,l])=>`<button type="button" role="tab" aria-selected="${tab===k}" class="hg-btn sm ${tab===k?'pri':''}" onclick="HGF.tab('${k}')">${l}${k==='pending'&&inc.length?' · '+inc.length:''}</button>`).join('')}</div>`;
    const friend=id=>userRow(id,`<span class="hg-frst ${on(id)?'on':''}">${on(id)?'В сети':'Не в сети'}</span><button class="hg-btn sm" onclick="HGF.close();startDm('${esc(id)}')">Написать</button><button class="hg-x" title="Удалить из друзей" onclick="HGF.removeAsk('${esc(id)}')"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`);
    const card=(title,rows,empty)=>`<div class="hg-card"><h4>${title} · ${rows.length}</h4>${rows.join('')||`<div class="hg-empty">${empty}</div>`}</div>`;
    let body;
    if(tab==='add')body=`<div class="hg-card"><h4>Добавить в друзья</h4><div style="display:flex;gap:8px"><input id="hgFrSearch" class="hg-in" placeholder="@username" autocomplete="off" onkeydown="if(event.key==='Enter')HGF.addByName()"><button class="hg-btn pri" onclick="HGF.addByName()">Отправить заявку</button></div><div class="sb" style="font-size:11.5px;opacity:.6;margin-top:8px">Введите имя пользователя. Приглашать в группы и каналы можно только друзей.</div></div>`;
    else if(tab==='pending')body=card('Входящие',inc.map(id=>userRow(id,`<button class="hg-btn sm pri" onclick="HGF.accept('${esc(id)}')">Принять</button><button class="hg-btn sm" onclick="HGF.remove('${esc(id)}')">Отклонить</button>`)),'Новых заявок нет.')+card('Исходящие',out.map(id=>userRow(id,`<button class="hg-btn sm" onclick="HGF.remove('${esc(id)}')">Отменить</button>`)),'Вы никому не отправляли заявок.');
    else if(tab==='online')body=card('В сети',online.map(friend),'Сейчас никого из друзей нет в сети.');
    else body=card('Все друзья',all.map(friend),'Пока никого. Откройте «Добавить в друзья».');
    return `<div id="hgFrBox" class="space-y-5">${bar}${body}</div>`;
  },
  tab:k=>{tab=k;drawModal()},
  _q:v=>{q=v}
};
document.head.insertAdjacentHTML('beforeend','<style>.hg-frtabs{display:flex;gap:6px;flex-wrap:wrap}.hg-frst{font-size:11px;opacity:.55;white-space:nowrap}.hg-frst.on{color:#3ba55d;opacity:1}#chatFilterTabs{scrollbar-width:none!important}#chatFilterTabs::-webkit-scrollbar{display:none!important}</style>');
/* долгое нажатие или правый клик по вкладке — убрать её */
document.addEventListener('contextmenu',async e=>{
  const b=e.target.closest&&e.target.closest('#chatFilterTabs>.hg-ftab'),k=b&&((b.getAttribute('onclick')||'').match(/setChatFilter\('([^']+)'\)/)||[])[1];
  if(!k||k==='all'||k==='new')return;
  e.preventDefault();e.stopPropagation();
  if(k.startsWith('f:'))await window.HGF.delFolder(k.slice(2));
  else if(await window.hgM3Confirm({title:'Убрать вкладку «'+b.textContent.trim()+'»?',desc:'Вернуть можно в настройках чатов.',confirmText:'Убрать'}))window.HGF.toggleTab(k);
  window.hgx.setFilter(window.hgx.filter());
},true);
/* настройки папок и вкладок */
const FIXED=[['dm','Личные'],['group','Группы'],['channel','Каналы']];
window.HGF.foldersHtml=()=>{
  const S=window.hgx.settings(),hidden=S.hiddenFilters||[],list=S.chatFolders||[];
  return `<div class="hg-card"><h4>Вкладки над списком чатов</h4>
    ${FIXED.filter(([k])=>!hidden.includes(k)).map(([k,l])=>`<div class="hg-row"><div class="grow nm">${l}</div><button type="button" class="hg-x" title="Удалить вкладку" onclick="HGF.toggleTab('${k}')"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}
    ${FIXED.filter(([k])=>hidden.includes(k)).map(([k,l])=>`<button type="button" class="hg-btn sm" style="margin:6px 6px 0 0" onclick="HGF.toggleTab('${k}')">+ ${l}</button>`).join('')}
    <div class="sb" style="font-size:11.5px;opacity:.6;margin-top:6px">Удалённые вкладки можно добавить заново. Вкладка «Все» остаётся всегда.</div></div>
  <div class="hg-card"><h4>Мои папки · ${list.length}</h4>
    ${list.length?list.map(f=>`<div class="hg-row"><div class="grow"><div class="nm">${esc(f.name)}</div><div class="sb">Чатов: ${(f.chats||[]).length}</div></div><button class="hg-x" title="Удалить папку" onclick="HGF.delFolder('${esc(f.id)}')"></button></div>`).join(''):'<div class="hg-empty">Папок пока нет.</div>'}
    <div style="display:flex;gap:8px;margin-top:10px"><input id="hgNewFolderName" class="hg-in" maxlength="20" placeholder="Название новой папки" onkeydown="if(event.key==='Enter')HGF.addFolder()"><button class="hg-btn pri" onclick="HGF.addFolder()">Добавить</button></div>
    ${list.length?'<button class="hg-btn" style="margin-top:10px" onclick="closeSettingsModal();hgEditFolders()">Выбрать чаты для папок…</button>':''}
  </div>`;
};
window.HGF.toggleTab=k=>{
  const S=window.hgx.settings(),h=new Set(S.hiddenFilters||[]);
  h.has(k)?h.delete(k):h.add(k);S.hiddenFilters=[...h];
  const cur=window.hgx.filter();if(h.has(cur))window.hgx.setFilter('all');
  window.hgx.save();window.setSettingsTab('chats');
};
window.HGF.delFolder=async id=>{
  const S=window.hgx.settings(),f=(S.chatFolders||[]).find(x=>x.id===id);if(!f)return;
  if(!await window.hgM3Confirm({title:'Удалить папку «'+f.name+'»?',desc:'Сами чаты останутся.',confirmText:'Удалить',danger:true}))return;
  S.chatFolders=S.chatFolders.filter(x=>x.id!==id);
  if(window.hgx.filter()==='f:'+id)window.hgx.setFilter('all');
  window.hgx.save();window.setSettingsTab('chats');
};
window.HGF.addFolder=()=>{
  const inp=document.getElementById('hgNewFolderName');const name=(inp&&inp.value||'').trim();
  if(!name){inp&&inp.focus();return}
  const S=window.hgx.settings(),list=S.chatFolders||[];
  const prem=!!(window.__hg&&window.__hg.isPremium());
  const cap=prem?20:2;
  if(list.length>=cap){toast('Можно создать не больше '+cap+' папок'+(prem?'':' — больше в Premium'),'error');if(!prem&&window.openPremium)window.openPremium();return}
  S.chatFolders=[...list,{id:Date.now().toString(36),name,chats:[]}];
  window.hgx.save();window.setSettingsTab('chats');
};

/* выравнивание пунктов «Ещё» в настройках: инлайн-стили, чтобы не зависеть от чужого CSS */
function fixMore(){
  if(document.getElementById('settingsModal')?.classList.contains('hidden'))return;
  document.querySelectorAll('#hgMore button,#hgMore a').forEach(b=>{
    const S=(el,o)=>Object.entries(o).forEach(([k,v])=>el.style.setProperty(k,v,'important'));
    S(b,{display:'flex','align-items':'center','justify-content':'flex-start',gap:'10px','text-align':'left'});
    const kids=Array.from(b.children);
    kids.forEach((k,i)=>{
      if(i===0&&kids.length>1){S(k,{flex:'0 0 16px',width:'16px',height:'16px',display:'inline-flex','align-items':'center','justify-content':'center',margin:'0',padding:'0'})}
      else if(kids.length>1){S(k,{flex:'1 1 auto',width:'auto',display:'block','text-align':'left','justify-content':'flex-start',margin:'0',padding:'0'})}
    });
  });
}
setInterval(fixMore,800);
function badge(){
  const el=document.getElementById('hgFrBadge');if(!el)return;
  const n=st.incoming.length;el.textContent=n>9?'9+':n;el.style.display=n?'inline-flex':'none';
}
setInterval(badge,1000);
setInterval(()=>refresh(),8000);
setTimeout(()=>refresh(),2500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();