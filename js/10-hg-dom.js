
/* Патч DOM на месте (как в Telegram Web): узлы не пересоздаются, меняется только отличающееся */
window.HGDom=(()=>{
  const key=n=>{if(n.nodeType!==1)return'';const a=x=>n.getAttribute(x);
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(n.nodeName))return n.id||[a('type'),a('name'),a('placeholder'),a('onchange'),a('oninput')].join('|');
    return n.id||a('data-hg-key')||a('data-id')||a('onclick')||''};
  const same=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&key(a)===key(b);
  const attrs=n=>new Map(Array.from(n.attributes,x=>[x.name,x.value]));
  function node(o,n){
    if(o.nodeType!==1){const prev=o.__t??o.nodeValue;if(prev!==n.nodeValue)o.nodeValue=n.nodeValue;o.__t=n.nodeValue;return}
    const prev=o.__a||attrs(o),next=attrs(n);
    prev.forEach((v,k)=>{if(!next.has(k)){o.removeAttribute(k);if(k==='checked')o.checked=false}});
    next.forEach((v,k)=>{if(prev.get(k)===v&&o.hasAttribute(k))return;o.setAttribute(k,v);
      if(k==='value'&&o!==document.activeElement)o.value=v;if(k==='checked')o.checked=true});
    o.__a=next;
    if(o.nodeName==='TEXTAREA'){if((o.__v??o.defaultValue)!==n.value&&o!==document.activeElement)o.value=n.value;o.__v=n.value;return}
    children(o,n);
  }
  function children(o,n){
    const fresh=Array.from(n.childNodes),keyed=new Map();
    o.childNodes.forEach(c=>{const k=key(c);if(k){const q=keyed.get(k)||[];q.push(c);keyed.set(k,q)}});
    let at=o.firstChild;
    for(const f of fresh){
      const k=key(f);let m=null;
      if(k){const q=keyed.get(k);if(q&&q.length&&same(q[0],f))m=q.shift()}
      else if(at&&same(at,f))m=at;
      if(m){if(m===at)at=at.nextSibling;else o.insertBefore(m,at);node(m,f)}
      else o.insertBefore(f,at);
    }
    while(at){const x=at.nextSibling;if(!at.classList?.contains('hg-ripple-wave')&&!at.dataset?.keep)at.remove();at=x}
  }
  function morph(el,html){const t=document.createElement('template');t.innerHTML=html;children(el,t.content)}
  /* контейнер, у которого обычное innerHTML= тоже работает без мерцания */
  const native=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
  function stable(el){if(!el||el.__stable)return el;el.__stable=1;
    Object.defineProperty(el,'innerHTML',{configurable:true,get(){return native.get.call(this)},set(v){morph(this,String(v))}});return el}
  return{morph,stable};
})();
if(window.HG)window.HG.morph=window.HGDom.morph;
document.addEventListener('DOMContentLoaded',()=>['settingsTabs','settingsBody','adminModalBody','createChatBody','rightInfoContent','feedPostsList']
  .forEach(id=>window.HGDom.stable(document.getElementById(id))));
