(function(){
const MOODS={free:['На связи','#4ade80'],calm:['Спокойно','#60a5fa'],busy:['Занят','#f2b8b5'],focus:['В фокусе','#fbbf24'],rest:['Отдыхаю','#c084fc']};
const $=id=>document.getElementById(id),H=()=>window.__hg;
const tzNow=tz=>{try{const p=new Intl.DateTimeFormat('ru-RU',{timeZone:tz,hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());const g=t=>+p.find(x=>x.type===t).value%24;return{h:g('hour'),m:g('minute'),txt:String(g('hour')).padStart(2,'0')+':'+String(g('minute')).padStart(2,'0')}}catch(e){return null}};
const night=tz=>{const n=tz&&tzNow(tz);return !!n&&(n.h>=23||n.h<7)};
function next8(tz){let t=Math.ceil(Date.now()/300000)*300000;for(let i=0;i<400;i++,t+=300000){const p=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(t));const h=+p.find(x=>x.type==='hour').value%24,m=+p.find(x=>x.type==='minute').value;if(h===8&&m===0)return t}return Date.now()+36e5}
/* send gate */
function sheet(peer,go){const old=$('nightSheet');if(old)old.remove();const el=document.createElement('div');el.id='nightSheet';
 const name=(peer.displayName||'Собеседник').replace(/[<>&]/g,''),n=tzNow(peer.tz);
 el.innerHTML=`<div class="ns-card"><div class="ns-t">У ${name} сейчас ${n.txt}</div><div class="ns-s">Похоже, ночь. Как доставить сообщение?</div><button class="ns-b f" data-m="at8">Доставить в 08:00</button><button class="ns-b t" data-m="quiet">Доставить тихо</button><button class="ns-b o" data-m="now">Отправить как обычно</button></div>`;
 document.body.appendChild(el);
 el.onclick=e=>{const b=e.target.closest('[data-m]');if(!b&&e.target!==el)return;el.remove();if(!b)return;const m=b.dataset.m;
  if(m==='quiet')window.__sendMode={quiet:true};
  if(m==='at8')window.__sendMode={quiet:true,deliverAt:next8(peer.tz)};
  go()}}
let orig=null,bypass=false;
function wrap(){if(!window.sendMessage||window.sendMessage.__w)return;orig=window.sendMessage;
 const w=function(){const inp=$('messageInput');const peer=H()&&H().peer();
  if(!bypass&&peer&&peer.tz&&inp&&inp.value.trim()&&night(peer.tz)){sheet(peer,()=>{bypass=true;try{orig.apply(window,[])}finally{bypass=false}});return}
  return orig.apply(this,arguments)};w.__w=1;window.sendMessage=w}
/* own timezone sync only */
let tzSent=false;
function mine(){const u=H()&&H().user();if(!u)return;const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;if(!tzSent&&u.tz!==tz){tzSent=true;H().setTz(tz)}}
setInterval(()=>{wrap();mine()},4000);})();