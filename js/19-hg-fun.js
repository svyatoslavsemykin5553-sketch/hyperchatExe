(function(){
const EMOJI=['😎','🔥','👑','💎','🚀','⚡','🌙','🎮','🎧','❤️','🐱','🍀'];
const GRAD={fire:'#f97316,#ef4444,#facc15,#f97316',ocean:'#22d3ee,#6366f1,#34d399,#22d3ee',neon:'#e879f9,#22d3ee,#a3e635,#e879f9',gold:'#b45309,#fde68a,#f59e0b,#b45309'};
const prem=()=>!!window.__hg?.isPremium()||!!window.hgIsPremium?.(window.__hg?.user()?.badges);
const need=()=>{if(prem())return false;window.showToast('Эта функция доступна в Premium','error');window.openPremium();return true};
const css=document.createElement('style');
function paint(){
  const X=window.hgx;if(!X)return;if(!css.isConnected)document.head.appendChild(css);
  let out='@keyframes hgShine{to{background-position:300% 0}}';
  Object.values(X.users()).forEach(u=>{
    if(!window.hgIsPremium(u.badges))return;const st=u.premiumStyle||{},s=`span[onclick="openUserProfile('${String(u.id).replace(/[^\w-]/g,'')}')"]`;
    if(GRAD[st.grad])out+=`${s}{background:linear-gradient(90deg,${GRAD[st.grad]}) 0 0/300% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:hgShine 4s linear infinite}${s} .hg-pn-em{-webkit-text-fill-color:#fff}`;
    if(EMOJI.includes(st.emoji))out+=`${s}:not(:has(.hg-pn-em))::after{content:" ${st.emoji}";-webkit-text-fill-color:#fff}`;
  });
  if(css.textContent!==out)css.textContent=out;
}
setInterval(paint,2000);
function sheet(){
  const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:430;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.5)';
  d.onclick=e=>{if(e.target===d)d.remove()};document.body.appendChild(d);return d;
}
window.hgSearchAll=function(){
  if(need())return;$p();const d=sheet();
  d.innerHTML='<div style="width:min(440px,100%);max-height:85vh;display:flex;flex-direction:column;padding:16px;border-radius:28px;background:var(--md-s3);color:var(--md-os)"><input placeholder="Поиск по всем чатам" style="padding:10px 12px;border-radius:12px;border:1px solid var(--md-ol);background:transparent;color:inherit"><div style="overflow-y:auto;margin-top:8px"></div></div>';
  const i=d.querySelector('input'),out=d.querySelector('input+div');i.focus();
  i.oninput=()=>{
    const q=i.value.trim().toLowerCase();out.textContent='';if(q.length<2)return;
    const titles=new Map(window.hgx.chats().map(c=>[c.id,c.title]));
    const found=window.hgx.messages().filter(m=>titles.has(m.chatId)&&String(m.text||'').toLowerCase().includes(q)).slice(-50).reverse();
    if(!found.length)out.textContent='Ничего не найдено';
    found.forEach(m=>{const b=document.createElement('button');b.style.cssText='display:block;width:100%;text-align:left;padding:8px';
      b.textContent=titles.get(m.chatId)+': '+String(m.text).slice(0,120);
      b.onclick=()=>{d.remove();window.selectChat(m.chatId);setTimeout(()=>window.scrollToMsg?.(m.id),300)};out.appendChild(b)});
  };
};
const $p=()=>document.getElementById('pmModal')?.remove();
window.hgExport=function(chatId){
  if(need())return;
  const title=window.hgx.chats().find(c=>c.id===chatId)?.title||'chat',users=window.hgx.users();
  const text=window.hgx.messages().filter(m=>m.chatId===chatId&&!m.destroyAt).map(m=>`[${new Date(m.timestamp).toLocaleString('ru-RU')}] ${users[m.senderId]?.displayName||'Пользователь'}: ${m.text||'(вложение)'}`).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/plain'}));a.download=title.replace(/[\\/:*?"<>|]/g,'_')+'.txt';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
window.hgStyleControls=function(on){
  if(!on)return'';const chip=(attr,v,label,css)=>`<button type="button" data-st="${attr}" data-v="${v}" style="min-width:34px;height:34px;padding:0 10px;border-radius:999px;border:1px solid var(--md-olv);${css||''}">${label}</button>`;
  const row=(t,h)=>`<div style="margin-top:12px">${t}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${h}</div></div>`;
  return row('Цвет имени',['#f2b8b5','#fbbf24','#4ade80','#38bdf8','#a78bfa','#f472b6'].map(c=>chip('nameColor',c,'','background:'+c)).join('')+chip('nameColor','','Убрать цвет'))
   +row('Переливающийся ник',Object.entries(GRAD).map(([k,g])=>chip('grad',k,'',`width:56px;background:linear-gradient(90deg,${g})`)).join('')+chip('grad','','Выключить'))
   +row('Эмодзи-статус',EMOJI.map(e=>chip('emoji',e,e)).join('')+chip('emoji','','Без статуса'));
};
/* меню с тремя полосками убрано: его пункты живут в настройках */
let moved=false;
function moveDrawer(){
  const tabs=document.getElementById('settingsTabs'),nav=document.querySelector('#mainDrawer nav');
  if(moved||!tabs||!nav)return;moved=true;
  const more=document.createElement('div');more.id='hgMore';more.dataset.keep='1';
  const acc=document.getElementById('androidAccountSwitcher');if(acc)more.appendChild(acc);
  nav.querySelectorAll('a,button').forEach(b=>{if(!b.querySelector('svg,span'))b.prepend(window.HGIcon(10)+'')});
  more.appendChild(nav);tabs.appendChild(more);
  try{const links=[...nav.querySelectorAll('a[href]')];
  if(links.length&&!document.getElementById('hgAboutBtn')){
    const ab=document.createElement('button');ab.type='button';ab.id='hgAboutBtn';
    const ic=links[links.length-1].querySelector('svg');if(ic)ab.appendChild(ic.cloneNode(true));
    const sp=document.createElement('span');sp.textContent='О приложении';ab.appendChild(sp);
    links[0].before(ab);links.forEach(l=>{l.style.display='none'});
    ab.addEventListener('click',()=>{
      document.getElementById('hgxAbout')?.remove();
      const ov=document.createElement('div');ov.id='hgxAbout';ov.className='hgx-ov';
      ov.innerHTML='<div class="hgx-sheet"><div class="hgx-sheet-h"><b>О приложении</b></div><div style="margin-top:10px;display:flex;flex-direction:column;gap:2px"></div></div>';
      const box=ov.querySelector('div>div:last-child');
      links.forEach(l=>{const a=document.createElement('a');a.className='hgx-mi';a.href=l.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=(l.textContent||'').trim();box.appendChild(a)});
      ov.addEventListener('mousedown',e=>{if(e.target===ov)ov.remove()});document.body.appendChild(ov);
    });
  }}catch(e){}

  more.addEventListener('click',e=>{if(e.target.closest('button,a'))window.closeSettingsModal?.()},true);
  const refresh=window.openDrawer;window.openDrawer=()=>window.openSettingsModal('profile');
  const open=window.openSettingsModal;
  window.openSettingsModal=function(t){const r=open.apply(this,arguments);refresh?.();window.closeDrawer?.();return r};
}
setTimeout(moveDrawer,1800);
})();