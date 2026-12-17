
(()=>{const go=()=>{const t=document.getElementById('hgTabs'),b=document.getElementById('hgFeedTopicTagBar')||(window.toggleFeedTopicTagBar&&(window.toggleFeedTopicTagBar(false),document.getElementById('hgFeedTopicTagBar')));
if(!t||!b)return setTimeout(go,300);
let q=0;const fit=()=>{q=0;const f=document.getElementById('hgFindRow'),open=!b.classList.contains('hidden')&&!b.classList.contains('hg-leaving')&&(!f||f.hidden);
const closing=b.classList.contains('hg-leaving');t.classList.toggle('hgj',open||closing);
if(!open)return;const w=t.offsetWidth+'px';b.style.setProperty('width',w,'important');b.style.setProperty('max-width',w,'important');
const m=parseFloat(getComputedStyle(b).marginTop)||0,n=m+t.getBoundingClientRect().bottom-b.getBoundingClientRect().top;
if(Math.abs(n-m)>.5)b.style.setProperty('margin-top',n+'px','important')};
const run=()=>{if(!q)q=requestAnimationFrame(fit)};
new MutationObserver(run).observe(b,{attributes:true,attributeFilter:['class']});
const r=new ResizeObserver(run);r.observe(t);r.observe(b);addEventListener('resize',run);t.addEventListener('transitionend',run);run()};
document.readyState==='complete'?go():addEventListener('load',go)})();
