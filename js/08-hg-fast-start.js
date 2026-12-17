
/* мгновенный старт: прошлые данные берутся из памяти устройства, с сервера приходят только изменения */
(()=>{if(!window.HG||!window.indexedDB)return;const create=window.HG.createSync;
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('hg_cache',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>ok(r.result);r.onerror=no});
const op=(mode,fn)=>open().then(d=>new Promise(ok=>{const t=d.transaction('s',mode),q=fn(t.objectStore('s'));t.oncomplete=()=>{ok(q.result);d.close()};t.onerror=t.onabort=()=>{ok();d.close()}})).catch(()=>{});
window.HG.createSync=o=>{let first=true,mem=null,timer=null,served='';
  const save=()=>{if(!timer)timer=setTimeout(()=>{timer=null;if(mem&&mem.token===o.token())op('readwrite',s=>s.put(mem,'snap:'+mem.token))},3000)};
  setInterval(()=>{if(mem&&!o.token()){const k='snap:'+mem.token;mem=null;op('readwrite',s=>s.delete(k))}},2000); // вышли из аккаунта — копию стираем
  return create({...o,request:async p=>{
    if(p.action!=='sync')return o.request(p);
    const token=o.token();
    if(!token){mem=null;first=false;served='';return o.request(p)}
    if(token!==served){served=token;first=false;
      const c=await Promise.race([op('readonly',s=>s.get('snap:'+token)),new Promise(ok=>setTimeout(ok,700))]);
      if(c&&c.token===token){mem=c;return{ok:true,full:true,data:c.data,seq:c.seq}}}
    const j=await o.request(p);
    if(o.token()===token){
      if(j.full||j.full===undefined){mem={token,data:j.data,seq:j.seq||0};save()}
      else if(mem&&mem.token===token&&j.seq>mem.seq){
        for(const[c,rows]of Object.entries(j.data||{}))mem.data[c]={...mem.data[c],...rows};
        for(const[c,id]of j.deleted||[])if(mem.data[c])delete mem.data[c][id];
        mem.seq=j.seq;save()}
    }
    return j}})};
})();
