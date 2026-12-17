
(()=>{const go=()=>{const d=document.getElementById('hgDock');if(!d||document.getElementById('hgBack'))return;
const b=document.createElement('button');b.type='button';b.id='hgBack';b.setAttribute('aria-label','Назад к ленте');b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>';
b.onclick=()=>window.closePostComments();d.append(b);
d.addEventListener('click',e=>{if(document.body.classList.contains('hg-comments-open')&&e.target.closest('#hgTabs>button'))window.closePostComments()},true)};
go();addEventListener('load',go)})();
