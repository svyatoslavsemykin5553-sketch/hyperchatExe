
(()=>{
if(window.__hgMotion)return;window.__hgMotion=1;
const RM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('hg-no-anim');
const IDS={settingsModal:200,adminModal:200,createChatModal:200,forwardModal:200,pollModal:200,confirmChatModal:200,mediaLightbox:200,drawerOverlay:200,rightInfoPanel:200,callMiniMenu:120,chatContextMenu:120,msgContextMenu:120,emojiPopover:120,attachPlusPopover:120,replyBanner:160};
function patch(el,ms,pre){
  const cl=el.classList;
  if(cl.__hgm)return;cl.__hgm=1;
  const add=cl.add.bind(cl),rem=cl.remove.bind(cl),tog=cl.toggle.bind(cl),has=cl.contains.bind(cl);
  let t=0;
  const stop=()=>{if(t){clearTimeout(t);t=0;}rem('hg-leaving');};
  const hide=()=>{if(t)return;if(pre)try{pre(el);}catch(e){}add('hg-leaving');t=setTimeout(()=>{t=0;rem('hg-leaving');add('hidden');},ms);};
  cl.add=function(...a){
    if(a.length===1&&a[0]==='hidden'&&!has('hidden')&&el.getClientRects().length&&!RM()){hide();return;}
    return add(...a);
  };
  cl.remove=function(...a){if(a.includes('hidden'))stop();return rem(...a);};
  cl.toggle=function(n,f){
    if(n==='hidden'){
      const want=f===undefined?!(has('hidden')||!!t):!!f;
      if(want)cl.add('hidden');else cl.remove('hidden');
      return want;
    }
    return tog(n,f);
  };
}
Object.keys(IDS).forEach(id=>{const el=document.getElementById(id);if(el)patch(el,IDS[id]);});
/* feed filter bar: open from header-pill width, animated close */
const ffMeasure=el=>{el.style.setProperty('--hg-ff-h',el.scrollHeight+'px');el.style.setProperty('--hg-ff-x',Math.max(0,(el.clientWidth-Math.min(740,el.clientWidth))/2)+'px');};
function ffOpened(bar){ffMeasure(bar);bar.classList.add('hg-ff-opening');setTimeout(()=>bar.classList.remove('hg-ff-opening'),700);}
function setupBar(bar){
  if(bar.__hgFFm)return;bar.__hgFFm=1;
  patch(bar,260,ffMeasure);
  let was=bar.classList.contains('hidden');
  if(!was)ffOpened(bar);
  new MutationObserver(()=>{
    const hid=bar.classList.contains('hidden');
    if(was&&!hid)ffOpened(bar);
    was=hid;
  }).observe(bar,{attributes:true,attributeFilter:['class']});
}
const fc=document.getElementById('feedContainer');
if(fc){
  const chk=()=>{const b=document.getElementById('hgFeedTopicTagBar');if(b)setupBar(b);};
  chk();new MutationObserver(chk).observe(fc,{childList:true});
}
/* comments: animate exit only for user-initiated close (button / Esc) */
let userClose=false;
const flag=()=>{userClose=true;setTimeout(()=>{userClose=false;},0);};
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#hgPostCommentsModal .hgx-thread-close'))flag();},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('hgPostCommentsModal'))flag();},true);
const oc=window.closePostComments;
if(typeof oc==='function'){
  window.closePostComments=function(){
    const m=document.getElementById('hgPostCommentsModal');
    if(!userClose||!m||m.__hgLeaving||RM())return oc.apply(this,arguments);
    userClose=false;m.__hgLeaving=true;m.classList.add('hg-leaving');
    setTimeout(()=>{
      m.__hgLeaving=false;m.classList.remove('hg-leaving');
      if(m.isConnected&&document.getElementById('hgPostCommentsModal')===m)oc();
    },220);
  };
}
})();
