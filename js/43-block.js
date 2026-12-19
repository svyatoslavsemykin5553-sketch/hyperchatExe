(()=>{
const K='hg_look',O=[['--av-r','Форма аватарок',0,50,50,v=>v+'%'],['--av-z','Размер аватарок',80,130,100,v=>v/100],['--chat-z','Масштаб чата',85,125,100,v=>v/100]];
let s={};try{s=JSON.parse(localStorage.getItem(K))||{}}catch(e){}
const set=(o,v)=>{document.documentElement.classList.add('hg-avc');document.documentElement.style.setProperty(o[0],o[5](v))};
O.forEach(o=>o[0] in s&&set(o,s[o[0]]));
const body=document.getElementById('settingsBody');if(body){const p=document.createElement('div');p.id='hgCustom';p.dataset.keep='1';
const h=document.createElement('div');h.textContent='Аватарки и чат';h.className='hgc-t';p.append(h);
const ch=document.createElement('div');ch.className='hgc-chips';[['Круг',50],['Мягкий',28],['Квадрат',6]].forEach(([t,v])=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{const i=p.querySelector('input');i.value=v;i.dispatchEvent(new Event('input'))};ch.append(b)});p.append(ch);
O.forEach(o=>{const l=document.createElement('label'),i=document.createElement('input');i.type='range';i.min=o[2];i.max=o[3];i.value=s[o[0]]??o[4];
i.oninput=()=>{s[o[0]]=+i.value;set(o,+i.value);try{localStorage.setItem(K,JSON.stringify(s))}catch(e){}};l.append(o[1],i);p.append(l)});
const place=()=>{const body=[...document.querySelectorAll('#settingsBody,#hgSettingsPageBody')].find(x=>x.offsetParent)||document.getElementById('settingsBody');if(!body)return;let on=false;try{on=__hgx.tab==='appearance'}catch(e){}if(!on&&p.parentNode!==body)on=/Цвет темы/.test(body.textContent);else if(!on&&p.parentNode===body)on=/Цвет темы/.test(body.textContent.replace(p.textContent,''));if(on){if(p.parentNode!==body)body.append(p)}else if(p.parentNode)p.remove()};
let q=0;new MutationObserver(()=>{q||(q=requestAnimationFrame(()=>{q=0;place()}))}).observe(document.body,{childList:true,subtree:true});place()}
/* выбор «от имени канала» */
const inp=document.getElementById('feedPostInput');if(!inp)return;
const topic=document.getElementById('feedTopicSelect');const sel=document.createElement('select');sel.id='hgPostAs';sel.className=topic?topic.className:'';sel.hidden=true;(topic||inp).after(sel);
const fill=()=>{try{const list=Object.values(__hgx.chats).filter(c=>c.type==='channel'&&hgCanPostAs(c,__hgx.uid)),sig=list.map(c=>c.id+c.title).join('|');if(sig===sel.dataset.sig)return;sel.dataset.sig=sig;const keep=sel.value;
sel.replaceChildren(new Option('От своего имени',''),...list.map(c=>new Option('От канала: '+(c.title||'без названия'),c.id)));sel.value=list.some(c=>c.id===keep)?keep:'';sel.hidden=!list.length}catch(e){}};
fill();setInterval(fill,2500);
document.addEventListener('click',e=>{const t=e.target.closest?.('.hg-ptext[data-long]');if(t&&!e.target.closest('a,button'))t.classList.toggle('open')});

/* профиль канала */
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const wrapProfile=()=>{const f=window.openUserProfile;if(typeof f!=='function'||f.__ch)return;const w=function(id){return String(id).startsWith('ch:')?window.hgChannelProfile(String(id).slice(3)):f.apply(this,arguments)};w.__ch=1;window.openUserProfile=w};setInterval(wrapProfile,600);
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.getElementById('hgChModal')?.remove()});

const CM=/^[↗↙↖↘✕✖↩]?\s*(Исходящий|Входящий|Пропущенный|Отклонённый|Отклоненный|Заблокированный)[^\n]{0,40}(звонок|вызов)/i;
setInterval(()=>{const c=document.getElementById('messagesContainer');if(!c)return;const sc=[c,c.parentElement].find(x=>x&&x.scrollHeight>x.clientHeight+5)||c,nb=sc.scrollHeight-sc.scrollTop-sc.clientHeight<120;let ch=0;[...c.children].slice(-40).forEach(r=>r.querySelectorAll('span,div,p').forEach(e=>{if(e.closest('.hg-callmsg,.hg-call'))return;if([...e.children].some(x=>!/^(svg|i|path)$/i.test(x.tagName)))return;const t=e.textContent.trim();if(t.length>=90||!CM.test(t))return;
let h=e;while(h.parentElement&&h.parentElement!==c&&h.parentElement.textContent.trim()===t&&!/^msg_/.test(h.parentElement.id||'')&&!h.parentElement.classList.contains('dc-msg-row'))h=h.parentElement;
h.classList.add('hg-callmsg');ch=1;if(/без ответа|пропущ|отклон/i.test(t))h.classList.add('bad')}));/* Keep the user's scroll position; decorating a call row must never jump the chat. */},1200);
/* свои выпадающие списки вместо системных и листа на весь экран */
let M=null;const closeM=()=>{if(M){M.m.remove();M=null}};
window.hgSelectMenu=el=>{if(Date.now()-(window.__hgShut||0)<400)return;if(M&&M.el===el&&Date.now()-M.t<400)return;closeM();
const r=el.getBoundingClientRect(),m=document.createElement('div');m.className='hgm';m.setAttribute('role','listbox');
[...el.options].forEach(o=>{const b=document.createElement('button');b.type='button';b.textContent=o.textContent;b.disabled=o.disabled;if(o.selected)b.setAttribute('aria-selected','true');
b.onclick=()=>{el.value=o.value;['input','change'].forEach(t=>el.dispatchEvent(new Event(t,{bubbles:true})));closeM()};m.append(b)});
document.body.append(m);const w=Math.max(r.width,200),h=Math.min(m.scrollHeight,innerHeight*.5);let top=r.bottom+6,up=false;if(top+h>innerHeight-8){top=Math.max(8,r.top-h-6);up=true}
m.style.cssText=`left:${Math.min(Math.max(8,r.left),innerWidth-w-8)}px;top:${top}px;min-width:${w}px;max-height:${h}px;transform-origin:${up?'bottom':'top'} left`;
M={m,el,t:Date.now()};m.querySelector('[aria-selected]')?.scrollIntoView({block:'nearest'})};
document.addEventListener('pointerdown',e=>{if(M&&!M.m.contains(e.target)&&e.target.closest?.('select')!==M.el)closeM()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});addEventListener('resize',closeM);addEventListener('scroll',e=>{if(M&&!M.m.contains(e.target))closeM()},true);
document.addEventListener('mousedown',e=>{const el=e.target.closest?.('select:not([multiple])');if(el&&!el.disabled){e.preventDefault();if(M&&M.el===el){closeM();window.__hgShut=Date.now()}else window.hgSelectMenu(el)}},true);
})();
function hgCanPostAs(c,u){return c.ownerId===u||(Array.isArray(c.admins)?c.admins.includes(u):!!c.admins?.[u])}
