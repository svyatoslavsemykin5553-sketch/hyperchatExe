
addEventListener('load',function(){
  var btn=document.querySelector('#leftSidebar button[onclick="openCreateChatModal()"]'),side=document.getElementById('leftSidebar');
  if(btn&&side){
    var mark=document.createComment('plus');btn.before(mark);
    var place=function(){
      var mini=document.body.classList.contains('hg-desktop-mini');
      if(mini&&btn.parentNode!==side){
        var n=document.getElementById('bottomUserAvatar');
        while(n&&n.parentNode!==side)n=n.parentNode;
        side.insertBefore(btn,n);
      }else if(!mini&&btn.previousSibling!==mark)mark.after(btn);
    };
    place();new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['class']});
  }
  var modal=document.getElementById('pollModal'),feed=false;
  var openChat=window.openPollModal,closeIt=window.closePollModal,sendChat=window.submitCreatePoll;
  var mode=function(on){
    feed=on;
    if(!modal)return;
    modal.querySelector('#pollMultiCheckbox').parentElement.style.display=on?'none':'';
    modal.querySelector('button[onclick="submitCreatePoll()"]').textContent=on?'Добавить к посту':'Опубликовать опрос';
  };
  var fields=function(){return [0,1,2,3].map(function(n){return document.getElementById('pollOpt'+n)})};
  window.openPollModal=function(){mode(false);return openChat.apply(this,arguments)};
  window.closePollModal=function(){feed=false;return closeIt.apply(this,arguments)};
  window.createFeedPoll=function(){
    mode(true);
    fields().concat(document.getElementById('pollQuestionInput')).forEach(function(i){i.value=''});
    modal.classList.remove('hidden');
  };
  window.submitCreatePoll=function(){
    if(!feed)return sendChat.apply(this,arguments);
    var q=document.getElementById('pollQuestionInput').value.trim();
    var o=Array.from(new Set(fields().map(function(i){return i.value.trim()}).filter(Boolean)));
    if(!q||o.length<2){window.showToast&&showToast('Нужны вопрос и два разных варианта','error');return}
    window.__hgPendingFeedPoll={question:q,options:o,votes:{}};
    var s=document.getElementById('hgFeedPollPending'),input=document.getElementById('feedPostInput');
    if(!s&&input){s=document.createElement('div');s.id='hgFeedPollPending';s.className='text-xs font-semibold';input.after(s)}
    if(s)s.textContent='Опрос готов: '+q;
    window.closePollModal();
  };
});
