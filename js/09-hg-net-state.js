
(()=>{if(!window.HG)return;
const R=document.documentElement;let bad=false;
const transient=e=>/fetch|network|load failed|timeout|abort|перегружен|DB connection|HTTP (0|429|5\d\d)|connect|resolve host|offline/i.test(String(e&&e.message||e));
const upd=()=>{const v=navigator.onLine===false?'offline':(bad?'connecting':'');v?R.setAttribute('data-hg-net',v):R.removeAttribute('data-hg-net')};
addEventListener('online',upd);addEventListener('offline',upd);
const track=f=>async function(){try{const j=await f.apply(this,arguments);if(bad){bad=false;upd()}return j}catch(e){if(transient(e)&&!bad){bad=true;upd()}throw e}};
const prev=window.HG.createSync;
window.HG.createSync=o=>prev({...o,request:track(o.request)});
upd();
})();
