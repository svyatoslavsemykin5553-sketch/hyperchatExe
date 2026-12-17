
(()=>{const go=()=>{const t=document.getElementById('hgTabs'),r=document.getElementById('hgFindRow'),list=document.getElementById('feedPostsList');if(!t||!r||document.getElementById('hgDock'))return;
const d=document.createElement('div');d.id='hgDock';t.before(d);d.append(t,r);
if(!list)return;const fit=()=>{const a=list.querySelector('article');if(a&&a.offsetWidth)document.documentElement.style.setProperty('--hgw',(a.offsetWidth+16)+'px')};
new ResizeObserver(fit).observe(list);new MutationObserver(fit).observe(list,{childList:true});fit()};
go();addEventListener('load',go)})();
