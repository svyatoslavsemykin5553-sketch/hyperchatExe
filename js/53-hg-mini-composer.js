
(()=>{const go=()=>{const av=document.getElementById('feedComposerAvatar');if(!av)return;let c=av;while(c&&!c.querySelector('textarea'))c=c.parentElement;if(!c)return;
const t=c.querySelector('textarea');c.classList.add('hg-composer');
for(let n=t;n!==c;n=n.parentElement)for(const s of n.parentElement.children)if(s!==n&&s!==av&&!s.contains(av))s.classList.add('hg-fold');
const empty=()=>!t.value.trim()&&![...c.querySelectorAll('input[type=text],input:not([type])')].some(i=>i.value.trim())&&!c.querySelector('#feedImagePreviewWrap:not(.hidden)');
if(empty())c.classList.add('hg-mini');
c.addEventListener('focusin',()=>c.classList.remove('hg-mini'));
document.addEventListener('pointerdown',e=>{if(!c.contains(e.target)&&!e.target.closest('[id$="Modal"]')&&empty())c.classList.add('hg-mini')})};
document.readyState==='loading'?addEventListener('DOMContentLoaded',go):go()})();
