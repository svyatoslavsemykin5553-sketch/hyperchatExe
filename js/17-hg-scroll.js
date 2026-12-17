(function(){
/* листание строк: колесо и перетаскивание мышью; на телефоне пальцем */
const row=t=>{for(let e=t;e&&e!==document.body;e=e.parentElement)if(e.scrollWidth>e.clientWidth+1&&/auto|scroll/.test(getComputedStyle(e).overflowX)&&!/auto|scroll/.test(e.scrollHeight>e.clientHeight+1?getComputedStyle(e).overflowY:''))return e;return null};
addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;const r=row(e.target);if(r){r.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});
let d=null,moved=false;
addEventListener('pointerdown',e=>{moved=false;if(e.pointerType!=='mouse'||e.button||e.target.closest('input,textarea,select'))return;const r=row(e.target);if(r)d={r,x:e.clientX,left:r.scrollLeft}},true);
addEventListener('pointermove',e=>{if(!d)return;if(!e.buttons){d=null;return}const dx=e.clientX-d.x;if(Math.abs(dx)>5)moved=true;if(moved)d.r.scrollLeft=d.left-dx},true);
addEventListener('pointerup',()=>d=null,true);
addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
['touchstart','touchend'].forEach(n=>document.addEventListener(n,e=>{if(row(e.target))e.stopPropagation()},{capture:true,passive:true}));
})();