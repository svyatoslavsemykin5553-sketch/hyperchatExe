
(()=>{
const $=id=>document.getElementById(id),get=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch(e){return{}}};
// быстрое переключение: при смене аккаунта не показываем заставку
const tok=localStorage.getItem('hyperchat_auth_token_v1')||'';
if(tok&&localStorage.getItem('hg_last_tok')&&localStorage.getItem('hg_last_tok')!==tok){const l=$('sessionLoader');if(l)l.style.opacity=0}
if(tok)localStorage.setItem('hg_last_tok',tok);
// личный дизайн
const F={size:['Размер текста',[['','Обычный'],['14px','Мелкий'],['18px','Крупный'],['20px','Очень крупный']]],
font:['Шрифт',[['','Стандартный'],['system-ui','Системный'],['serif','С засечками'],['monospace','Моноширинный']]],
radius:['Углы',[['','Обычные'],['4px','Прямые'],['26px','Очень круглые']]],
avatar:['Аватарки',[['','Круглые'],['30%','Скруглённый квадрат'],['8px','Квадрат']]],
bg:['Фон (тёмная тема)',[['','Стандартный'],['#000000','AMOLED чёрный'],['#0d1526','Ночной синий'],['#17101f','Фиолетовый'],['#0f1a14','Лесной']]],
anim:['Анимации',[['','Включены'],['off','Выключены']]]};
function apply(){const u=get('hg_ui');document.documentElement.style.fontSize=u.size||'';
$('hgUiUser').textContent=(u.font?`body,body *{font-family:${u.font}!important}`:'')
+(u.radius?`.rounded-lg,.rounded-xl,.rounded-2xl,.rounded-3xl{border-radius:${u.radius}!important}`:'')
+(u.avatar?`img.rounded-full,.rounded-full.w-9,.rounded-full.w-10,.rounded-full.w-11,.rounded-full.w-12{border-radius:${u.avatar}!important}`:'')
+(u.bg?`html.dark body,html.dark #app,html.dark main{background:${u.bg}!important}`:'')
+(u.anim?'*{animation:none!important;transition:none!important}':'')}
function panel(){const body=$('hgSettingsPageBody');if(!body)return;const chip=document.querySelector('.hg-chip.active'),show=!chip||chip.textContent.trim()==='Оформление';if($('hgStyle')){$('hgStyle').hidden=!show;return}
const d=document.createElement('details'),u=get('hg_ui');d.id='hgStyle';d.className='hgc';d.hidden=!show;
d.innerHTML='<summary><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-5px;margin-right:8px;color:var(--hg-accent)"><path d="M11 4C6.5 4 3 7 3 11c0 2 .9 3.7 2.400 5L5 20l4-2c.6.100 1.300.200 2 .200 4.500 0 8-3 8-7"/><path d="M20.500 3.500l-7 7"/><path d="M13.500 10.500c-2 0-2.500 1.500-2.500 3.500 2 0 3.500-.500 3.500-2.500z" fill="currentColor"/></svg>Мой стиль</summary>'+Object.entries(F).map(([k,[n,o]])=>`<label>${n}<select data-k="${k}">${o.map(([v,x])=>`<option value="${v}"${(u[k]||'')===v?' selected':''}>${x}</option>`).join('')}</select></label>`).join('')+'<label><button type="button">Сбросить всё</button></label>';
d.onchange=e=>{const k=e.target.dataset.k;if(!k)return;const n=get('hg_ui');n[k]=e.target.value;localStorage.setItem('hg_ui',JSON.stringify(n));apply()};
d.querySelector('button').onclick=()=>{localStorage.removeItem('hg_ui');d.querySelectorAll('select').forEach(x=>x.value='');apply()};
body.before(d)}
// светлая тема: светлый текст на светлом фоне делаем тёмным
const rgb=c=>(c.match(/[\d.]+/g)||[]).map(Number),lum=c=>(.299*c[0]+.587*c[1]+.114*c[2])/255;
function bgOf(e){for(;e;e=e.parentElement){const s=getComputedStyle(e);if(s.backgroundImage!=='none'){const g=s.backgroundImage.includes('gradient')&&s.backgroundImage.match(/rgba?\([^)]+\)/);return g?rgb(g[0]):null}const c=rgb(s.backgroundColor);if(c.length&&(c[3]??1)>.5)return c}return[255,255,255]}
function contrast(){if(!document.body.classList.contains('dc-light'))return;
document.body.querySelectorAll('*:not(.hg-ink):not(script):not(style)').forEach(e=>{
if(!(e.tagName==='svg'||/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)||[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))||!e.getClientRects().length)return;
const s=getComputedStyle(e),c=rgb(s.color);if(lum(c)<.6)return;const b=bgOf(e);if(b&&lum(b)>.6)e.classList.add('hg-ink')})}
let timer;const later=()=>{if(!timer)timer=setTimeout(()=>{timer=0;panel();contrast()},250)};
new MutationObserver(later).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
apply();later();
// Android: файлы сохраняются в Загрузки/Hypermes
const FS=()=>window.Capacitor?.isNativePlatform?.()&&window.Capacitor.Plugins?.Filesystem;
const say=(m,t)=>window.showToast&&window.showToast(m,t);
async function save(url,name){const o={path:'Download/Hypermes/'+Date.now().toString(36)+'_'+name.replace(/[\\/:*?"<>|]/g,'_'),directory:'EXTERNAL_STORAGE',recursive:true};
try{if(/^https?:/.test(url))await FS().downloadFile({...o,url});else{const blob=await(await fetch(url)).blob();
const data=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(blob)});
await FS().writeFile({...o,data})}say('Сохранено в Загрузки/Hypermes','success')}catch(e){say('Не удалось сохранить файл: '+(e.message||e),'error')}}
const isFile=a=>a&&a.hasAttribute('download')&&FS();
const orig=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){if(isFile(this))return void save(this.href,this.download||'file');orig.call(this)};
document.addEventListener('click',e=>{const a=e.target.closest?.('a[download]');if(isFile(a)){e.preventDefault();e.stopPropagation();save(a.href,a.download||'file')}},true);
})();
