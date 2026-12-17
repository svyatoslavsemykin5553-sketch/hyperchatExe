/* === 44-hg-next-polish2026-js.js === */
try {

(()=>{
  const $=(s,r=document)=>r.querySelector(s);
  const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const hideAdminEntries=()=>{};
  const groupSettings=()=>{
    const nav=$('#settingsTabs'); if(!nav)return;
    const buttons=$$('button',nav).filter(b=>/setSettingsTab\(/.test(b.getAttribute('onclick')||''));
    if(!buttons.length||nav.dataset.hgGrouped==='1')return;
    const groups=[
      ['АККАУНТ',['profile']],
      ['ИНТЕРФЕЙС',['appearance','chats']],
      ['УВЕДОМЛЕНИЯ И БЕЗОПАСНОСТЬ',['notifications','privacy']],
      ['ХРАНИЛИЩЕ',['data']]
    ];
    const byId=new Map(buttons.map(b=>{const m=(b.getAttribute('onclick')||'').match(/setSettingsTab\('([^']+)'\)/);return [m&&m[1],b]}));
    nav.dataset.hgGrouped='1';
    nav.replaceChildren();
    groups.forEach(([title,ids])=>{
      const members=ids.map(id=>byId.get(id)).filter(Boolean); if(!members.length)return;
      const section=document.createElement('section');section.className='hg-settings-group';
      const heading=document.createElement('div');heading.className='hg-settings-group-title';heading.textContent=title;section.appendChild(heading);
      members.forEach(b=>section.appendChild(b));nav.appendChild(section);
    });
    buttons.filter(b=>!b.parentElement||!b.parentElement.classList.contains('hg-settings-group')).forEach(b=>nav.appendChild(b));
  };
  const observeSettings=()=>{
    const nav=$('#settingsTabs');if(!nav||nav.__hgGroupObserver)return;
    const mo=new MutationObserver(()=>{if(!nav.querySelector('.hg-settings-group')){nav.dataset.hgGrouped='';groupSettings()}});
    mo.observe(nav,{childList:true});nav.__hgGroupObserver=mo;
  };
  const ensureFeedForPostLink=()=>{
    let id='';try{id=new URLSearchParams(location.search).get('post')||''}catch(e){}
    if(!id)return;
    if(typeof window.openFeedView==='function')window.openFeedView();
  };
  const patchCloseProfile=()=>{
    if(typeof window.closeInfoPanel!=='function'||window.closeInfoPanel.__hgReturnPatched)return;
    const original=window.closeInfoPanel;
    const wrapped=function(){
      const wasProfile=!!location.pathname.match(/^\/@[^/]+\/?$/);
      const result=original.apply(this,arguments);
      // Remove the profile URL without changing the currently visible screen (chat, feed, or comments).
      if(wasProfile){try{history.replaceState({},'', '/')}catch(e){}}
      return result;
    };
    wrapped.__hgReturnPatched=true;window.closeInfoPanel=wrapped;
  };
  const init=()=>{
    hideAdminEntries();groupSettings();observeSettings();patchCloseProfile();
    ensureFeedForPostLink();
    const settingsModal=$('#settingsModal');
    if(settingsModal&&!settingsModal.__hgObserve){
      const mo=new MutationObserver(()=>{groupSettings();hideAdminEntries()});
      mo.observe(settingsModal,{subtree:true,childList:true});settingsModal.__hgObserve=mo;
    }
    const bodyMo=new MutationObserver(()=>{hideAdminEntries();patchCloseProfile()});
    bodyMo.observe(document.body,{subtree:true,childList:true});
    setTimeout(()=>{groupSettings();hideAdminEntries();patchCloseProfile();ensureFeedForPostLink()},250);
    setTimeout(()=>{groupSettings();hideAdminEntries();patchCloseProfile();ensureFeedForPostLink()},1000);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  // Re-open the feed when a deep-linked post becomes available after initial sync.
  window.addEventListener('popstate',()=>setTimeout(ensureFeedForPostLink,0));
})();

;} catch (e) { console.error("44-hg-next-polish2026-js.js", e); }
/* === 45-hg-inapp-legal-modal.js === */
try {

(function(){
  const sources={privacy:{title:'Политика конфиденциальности HYPERMES',url:'https://telegra.ph/Politika-Konficialnosti-Hypermes-12-10'},authors:{title:'Информация об авторах HYPERMES',url:'https://telegra.ph/Informaciya-o-vladelce-messendzhera-Hypermes-12-10'}};
  window.openLegalInfo=function(kind){
    const item=sources[kind];if(!item)return;
    document.getElementById('hgLegalInfoModal')?.remove();
    const root=document.createElement('div');root.id='hgLegalInfoModal';
    root.innerHTML=`<div class="hg-legal-backdrop" onclick="if(event.target===this)closeLegalInfo()"><section class="hg-legal-panel" role="dialog" aria-modal="true" aria-label="${item.title}"><header><div><strong>${item.title}</strong><span>Информация HYPERMES</span></div><button type="button" onclick="closeLegalInfo()" aria-label="Закрыть">×</button></header><iframe src="${item.url}" title="${item.title}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe><div class="hg-legal-fallback">Если документ не отображается, <a href="${item.url}" target="_blank" rel="noopener noreferrer">откройте его в новой вкладке</a>.</div></section></div>`;
    document.body.appendChild(root);document.body.classList.add('hg-legal-open');
    root.querySelector('iframe').addEventListener('error',()=>root.classList.add('hg-legal-error'));
  };
  window.closeLegalInfo=function(){document.getElementById('hgLegalInfoModal')?.remove();document.body.classList.remove('hg-legal-open')};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')window.closeLegalInfo?.()});
})();

;} catch (e) { console.error("45-hg-inapp-legal-modal.js", e); }
