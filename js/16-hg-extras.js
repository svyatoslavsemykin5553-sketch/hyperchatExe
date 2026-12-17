(function(){
const X=()=>window.hgx,S=()=>X().settings(),prem=()=>!!window.__hg?.isPremium();
const limit=()=>prem()?20:0;
const cap=free=>limit()||free;
function full(text){window.showToast(text,'error');if(!prem())window.openPremium()}
function togglePin(id){
  const p=S().pinnedChats||[];
  if(!p.includes(id)&&p.length>=cap(3))return full('Можно закрепить не больше '+cap(3)+' чатов');
  S().pinnedChats=p.includes(id)?p.filter(x=>x!==id):[...p,id];X().save();paint();
}
window.hgNewFolder=function(chatId){
  const list=S().chatFolders||[];
  if(list.length>=cap(2))return full('Можно создать не больше '+cap(2)+' папок');
  const d=document.createElement('div');
  d.style.cssText='position:fixed;inset:0;z-index:430;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.5)';
  d.innerHTML='<div style="width:min(340px,100%);padding:20px;border-radius:28px;background:var(--md-s3);color:var(--md-os)"><b>Новая папка</b><input maxlength="20" placeholder="Название" style="width:100%;margin:12px 0;padding:10px;border-radius:12px;border:1px solid var(--md-ol);background:transparent;color:inherit"><div style="display:flex;justify-content:flex-end;gap:16px"><button data-no>Отмена</button><button data-ok style="font-weight:700;color:var(--md-p)">Создать папку</button></div></div>';
  document.body.appendChild(d);const i=d.querySelector('input');i.focus();
  d.onclick=e=>{
    if(e.target===d||e.target.closest('[data-no]'))return d.remove();
    if(!e.target.closest('[data-ok]'))return;
    const name=i.value.trim();if(!name)return i.focus();
    const id=Date.now().toString(36);
    S().chatFolders=[...(S().chatFolders||[]),{id,name,chats:chatId?[chatId]:[]}];
    d.remove();X().save();X().setFilter('f:'+id);
  };
};
window.hgChatMenu=function(menu,chatId){
  let box=menu.querySelector('.hgx');
  if(!box){box=document.createElement('div');box.className='hgx';menu.appendChild(box)}
  box.textContent='';
  const add=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='display:block;width:100%;text-align:left;padding:10px 14px';
    b.onclick=()=>{menu.classList.add('hidden');fn()};box.appendChild(b)};
  add((S().pinnedChats||[]).includes(chatId)?'Открепить чат':'Закрепить чат',()=>togglePin(chatId));
  (S().chatFolders||[]).forEach(f=>add((f.chats.includes(chatId)?' ':'')+'Папка «'+f.name+'»',()=>{
    f.chats=f.chats.includes(chatId)?f.chats.filter(x=>x!==chatId):[...f.chats,chatId];X().save()}));
  add('Новая папка с этим чатом',()=>window.hgNewFolder(chatId));
  add('Поиск по всем чатам',()=>window.hgSearchAll());
  add('Сохранить переписку в файл',()=>window.hgExport(chatId));
  const cur=X().filter();
  if(cur.startsWith('f:'))add('Удалить открытую папку',()=>{S().chatFolders=S().chatFolders.filter(f=>'f:'+f.id!==cur);X().save();X().setFilter('all')});
  const top=parseFloat(menu.style.top)||0;
  menu.style.top=Math.max(12,Math.min(top,innerHeight-menu.offsetHeight-12))+'px';
};
const css=document.createElement('style');
function paint(){
  if(!X())return;
  if(!css.isConnected)document.head.appendChild(css);
  const q=v=>String(v).replace(/[^\w-]/g,'');
  let out=(S().pinnedChats||[]).map(id=>`#chatList [onclick*="handleChatRowClick"][onclick*="'${q(id)}'"]{box-shadow:inset 3px 0 0 var(--md-p)}`).join('');
  Object.values(X().users()).forEach(u=>{const c=u.premiumStyle?.nameColor;
    if(/^#[0-9a-f]{6}$/i.test(c||'')&&window.hgIsPremium(u.badges))out+=`span[onclick="openUserProfile('${q(u.id)}')"]{color:${c}!important}`});
  if(css.textContent!==out)css.textContent=out;
}
setInterval(paint,2000);
})();