/* Progressive feed and chat pagination without triggering a whole-app render. */
(function(){
 'use strict';
 const nearEnd=(el,threshold)=>el.scrollTop+el.clientHeight>=el.scrollHeight-threshold;
 const schedule=(fn)=>requestAnimationFrame(()=>requestAnimationFrame(fn));
 document.addEventListener('scroll',function(e){
  const el=e.target;
  if(!el)return;
  if(el.id==='feedScrollArea'){
   if(typeof window.__hgUpdateFeedVirtualWindow==='function')window.__hgUpdateFeedVirtualWindow();
  }
  if(el.id==='feedScrollArea'&&nearEnd(el,650)){
   if(el.__hgPageBusy)return;
   const total=Number(window.__hgPostsRef&&window.__hgPostsRef.length)||0;
   const current=Number(window.__hgFeedN)||8;
   if(current>=total)return;
   el.__hgPageBusy=true;
   window.__hgFeedN=Math.min(total,current+8);
   // Feed pagination changes only the feed; it must not rerender chat list/header.
   if(typeof window.__hgRenderFeedView==='function')window.__hgRenderFeedView();
   schedule(()=>{el.__hgPageBusy=false;});
  }
  if(el.id==='messagesContainer'&&el.scrollTop<100){
   if(el.__hgPageBusy)return;
   const chat=window.__hgActiveChatId;
   if(!chat)return;
   const messages=window.__hgMessagesRef;
   const total=Number(messages&&messages.filter(m=>String(m.chatId)===String(chat)).length)||0;
   const current=Number(window.__hgChatN)||40;
   if(current>=total)return;
   el.__hgPageBusy=true;
   // Preserve the viewport's distance from the bottom while older messages are prepended.
   const distanceFromBottom=el.scrollHeight-el.scrollTop;
   el.__hgKeepDistance=distanceFromBottom;
   window.__hgChatN=Math.min(total,current+40);
   if(typeof window.__hgRenderActiveChat==='function')window.__hgRenderActiveChat();
   schedule(()=>{el.__hgPageBusy=false;});
  }
 },{passive:true,capture:true});
})();
