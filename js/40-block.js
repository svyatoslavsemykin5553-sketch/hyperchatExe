
(()=>{
function sheet(build){const o=document.createElement('div');o.className='hgs';const p=document.createElement('div');o.append(p);o.onclick=e=>{if(e.target===o)o.remove()};build(p,()=>o.remove());document.body.append(o)}
const set=(el,v)=>{el.value=v;['input','change'].forEach(t=>el.dispatchEvent(new Event(t,{bubbles:true})))};
function open(el){if(el.tagName==='SELECT')window.hgSelectMenu(el),0&&sheet((p,close)=>[...el.options].forEach(op=>{const b=document.createElement('button');b.type='button';b.textContent=op.textContent;b.disabled=op.disabled;b.setAttribute('aria-selected',op.selected);b.onclick=()=>{close();set(el,op.value)};p.append(b)}));
else sheet((p,close)=>'#6750a4 #0ea5e9 #14b8a6 #22c55e #eab308 #f97316 #ef4444 #ec4899 #a855f7 #6366f1 #64748b #000000 #ffffff #141218 #0d1526 #17101f'.split(' ').forEach(c=>{const b=document.createElement('button');b.type='button';b.className='sw';b.style.cssText='width:48px;background:'+c;b.onclick=()=>{close();set(el,c)};p.append(b)}))}
const pick=e=>e.target.closest?.('select:not([multiple]),input[type=color]');let y=0;
document.addEventListener('touchstart',e=>{y=e.touches[0].clientY},{capture:true,passive:true});
document.addEventListener('touchend',e=>{const el=pick(e);if(el&&!el.disabled&&Math.abs(e.changedTouches[0].clientY-y)<10){e.preventDefault();open(el)}},{capture:true,passive:false});
document.addEventListener('click',e=>{const el=pick(e);if(el&&el.type==='color'){e.preventDefault();open(el)}},true);
// Android: системные полоски сверху и снизу красим в цвет приложения
let last='';if(window.HgBars)setInterval(()=>{const at=y=>{for(let e=document.elementFromPoint(innerWidth/2,y);e;e=e.parentElement){const c=(getComputedStyle(e).backgroundColor.match(/[\d.]+/g)||[]).map(Number);if(c.length&&(c[3]??1)>.9)return c}return[20,18,24]};
const hex=c=>'#'+c.slice(0,3).map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');const t=at(2),b=at(innerHeight-3),k=hex(t)+hex(b);
if(k!==last){last=k;window.HgBars.set(hex(t),hex(b),.299*t[0]+.587*t[1]+.114*t[2]>150)}},400);
})();
