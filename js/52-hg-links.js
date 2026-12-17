
/* Ссылки в тексте становятся кликабельными */
(()=>{
const re=/(?<![@\w.\/-])(?:https?:\/\/[^\s<>"']+|(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|ru|net|org|de|io|me|gg|app|dev|tv|su|info|рф)(?![\w-])(?:[\/?#][^\s<>"']*)?)/gi;
const skip='a,button,input,textarea,select,option,script,style,noscript,code,pre,svg,[contenteditable],.truncate,[class*="line-clamp"]';
const link=n=>{const p=n.parentElement,s=n.nodeValue;if(!p||!s.includes('.')&&!s.includes('://')||p.closest(skip))return;
re.lastIndex=0;let m,last=0;const f=document.createDocumentFragment();
while((m=re.exec(s))){const u=m[0].replace(/[.,!?;:)\]»]+$/,'');const a=document.createElement('a');a.className='hg-link';a.textContent=u;a.href=/^https?:/i.test(u)?u:'https://'+u;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',e=>e.stopPropagation());
f.append(s.slice(last,m.index),a);last=m.index+u.length}
if(last){f.append(s.slice(last));n.replaceWith(f)}};
const scan=n=>{if(n.nodeType===3)return link(n);if(n.nodeType!==1||n.matches(skip))return;const w=document.createTreeWalker(n,4),list=[];while(w.nextNode())list.push(w.currentNode);list.forEach(link)};
const start=()=>{scan(document.body);new MutationObserver(l=>l.forEach(m=>{if(m.type==='characterData'){if(m.target.isConnected)link(m.target)}else m.addedNodes.forEach(x=>{if(x.isConnected)scan(x)})})).observe(document.body,{childList:true,subtree:true,characterData:true})};
document.readyState==='loading'?addEventListener('DOMContentLoaded',start):start();
})();
