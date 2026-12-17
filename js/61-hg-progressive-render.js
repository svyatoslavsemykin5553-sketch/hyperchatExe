/* Progressive feed and chat rendering */
(function(){
 'use strict';
 const feed=document.getElementById('feedScrollArea');
 document.addEventListener('scroll',function(e){
  const el=e.target;
  if(el&&el.id==='feedScrollArea'&&el.scrollTop+el.clientHeight>=el.scrollHeight-650){
   if(el.__hgPageBusy)return; const list=document.getElementById('feedPostsList');
   const total=Number(window.__hgPostsRef&&window.__hgPostsRef.length)||0;
   const current=Number(window.__hgFeedN)||8;if(current>=total)return;
   el.__hgPageBusy=true;window.__hgFeedN=current+8;
   if(typeof window.renderIfLoggedIn==='function')window.renderIfLoggedIn();
   setTimeout(()=>el.__hgPageBusy=false,250);
  }
  if(el&&el.id==='messagesContainer'&&el.scrollTop<100){
   if(el.__hgPageBusy)return;const chat=window.activeChatId;if(!chat)return;
   const total=Number(window.__hgMessagesRef&&window.__hgMessagesRef.filter(m=>m.chatId===chat).length)||0;
   const current=Number(window.__hgChatN)||40;if(current>=total)return;
   el.__hgPageBusy=true;const distance=el.scrollHeight-el.scrollTop;
   el.__hgKeepDistance=distance;window.__hgChatN=current+40;
   if(typeof window.renderIfLoggedIn==='function')window.renderIfLoggedIn();
   setTimeout(()=>el.__hgPageBusy=false,250);
  }
 },{passive:true,capture:true});
})();
