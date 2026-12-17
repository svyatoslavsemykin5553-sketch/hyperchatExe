
(()=>{const go=()=>{const t=document.getElementById('hgTabs'),s=document.getElementById('feedSearchInput');if(!t||!s||document.getElementById('hgFindRow'))return;
const back=document.querySelector('#feedHeader button[onclick^="mobileBackToList"]');if(back)t.prepend(back);
const u=document.createElement('u');t.prepend(u);
const btn=document.createElement('button');btn.type='button';btn.id='hgFindBtn';btn.setAttribute('aria-label','Поиск');btn.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';t.append(btn);
const row=document.createElement('div');row.id='hgFindRow';row.hidden=true;row.append(s.parentElement);
const x=document.createElement('button');x.type='button';x.textContent='✕';x.setAttribute('aria-label','Убрать поиск');row.append(x);t.after(row);
const show=on=>{row.hidden=!on;btn.classList.toggle('open',on);if(on)s.focus();else if(s.value){s.value='';s.dispatchEvent(new Event('input',{bubbles:true}))}};
btn.onclick=()=>show(row.hidden);x.onclick=()=>show(false);s.addEventListener('keydown',e=>{if(e.key==='Escape')show(false)});
const move=()=>{const b=t.querySelector('#feedTabAll.hg-accent-bg,#feedTabMine.hg-accent-bg');u.style.opacity=b?1:0;if(b){u.style.left=b.offsetLeft+'px';u.style.top=b.offsetTop+'px';u.style.width=b.offsetWidth+'px'}};
new MutationObserver(move).observe(t,{subtree:true,attributes:true,attributeFilter:['class']});new ResizeObserver(move).observe(t);t.addEventListener('transitionend',move);move();
let last=0;document.addEventListener('scroll',e=>{const a=e.target;if(a.id!=='feedScrollArea')return;const y=a.scrollTop,d=y-last;if(y<12)t.classList.remove('dock');else if(d>6)t.classList.add('dock');if(Math.abs(d)>6||y<12)last=y},true)};
go();addEventListener('load',go)})();
