(function(){
const LS=localStorage,set=Storage.prototype.setItem,R=document.documentElement,mq=matchMedia('(prefers-color-scheme: dark)');
const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,gam=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
function seed(hex){const n=parseInt(hex.slice(1,7),16),r=lin((n>>16&255)/255),g=lin((n>>8&255)/255),b=lin((n&255)/255);
const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
const a=1.9779984951*l-2.428592205*m+.4505937099*s,B=.0259040371*l+.7827717662*m-.808675766*s;return{h:Math.atan2(B,a)*180/Math.PI,c:Math.hypot(a,B)}}
function T(h,C,t){const L=(t/100)**.85,H=h*Math.PI/180;for(;;C=Math.max(0,C-.004)){const a=C*Math.cos(H),b=C*Math.sin(H),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3,
x=[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
if(C===0||x.every(v=>v>=-.002&&v<=1.002))return'#'+x.map(v=>Math.round(Math.min(1,Math.max(0,gam(v)))*255).toString(16).padStart(2,'0')).join('')}}
function m3(el,sh){const O=(el&&el.style)?el:R;sh=typeof sh==='string'?sh:'';let p={};try{p=JSON.parse(LS.getItem('dc_prefs'))||{}}catch(e){}
const t=p.theme||'',light=t==='light'||(t==='auto'&&!mq.matches)||(t===''&&!R.classList.contains('dark')),
sd=seed(/^#[0-9a-f]{6}$/i.test(sh||p.accent||'')?(sh||p.accent):'#6750a4'),h=sd.h,C=Math.min(.2,Math.max(.12,sd.c)),
P=x=>T(h,C,x),S=x=>T(h,.045,x),Tr=x=>T(h+60,.07,x),N=x=>T(h,t==='ash'?0:.012,x),V=x=>T(h,t==='ash'?0:.02,x),E=x=>T(27,.16,x);
const d=t==='onyx'?[0,0,5,9,14,19]:[14,11,17,20,25,29],v={};
if(light)Object.assign(v,{p:P(40),op:'#fff',pc:P(90),opc:P(10),sc:S(90),osc:S(10),s:N(98),s0:N(100),s1:N(96),s2:N(94),s3:N(92),s4:N(90),os:N(10),osv:V(30),ol:V(50),olv:V(80),er:E(40),ec:E(90),oec:E(10),is:N(95),ios:N(20)});
else Object.assign(v,{p:P(80),op:P(20),pc:P(30),opc:P(90),sc:S(30),osc:S(90),s:N(d[0]),s0:N(d[1]),s1:N(d[2]),s2:N(d[3]),s3:N(d[4]),s4:N(d[5]),os:N(90),osv:V(80),ol:V(60),olv:V(30),er:E(80),ec:E(30),oec:E(90),is:N(90),ios:N(20)});
for(const k in v)O.style.setProperty('--md-'+k,v[k]);
O.style.setProperty('--hg-accent',v.p);O.style.setProperty('--hg-accent-hover',v.p);O.style.setProperty('--hg-accent-soft',v.sc);
if(O!==R)return;
R.style.colorScheme=light?'light':'dark';R.style.background=v.s;
let mc=document.querySelector('meta[name=theme-color]');if(!mc){mc=document.createElement('meta');mc.name='theme-color';document.head.appendChild(mc)}mc.content=v.s1}
Storage.prototype.setItem=function(k,v){set.call(this,k,v);if(k==='dc_prefs')m3()};
mq.addEventListener&&mq.addEventListener('change',m3);
new MutationObserver(m3).observe(R,{attributes:true,attributeFilter:['class']});
let __lastM3Sig='';
const __origM3=m3;
function m3Stable(el,sh){
  let p={};try{p=JSON.parse(LS.getItem('dc_prefs'))||{}}catch(e){}
  const sig=(el?el.id||'el':'root')+'|'+(typeof sh==='string'?sh:'')+'|'+(p.theme||'')+'|'+(p.accent||'')+'|'+document.documentElement.className;
  if(!el && sig===__lastM3Sig)return;
  if(!el)__lastM3Sig=sig;
  return __origM3(el,sh);
}
window.__m3=m3Stable;m3Stable();})();