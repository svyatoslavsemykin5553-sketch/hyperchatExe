
(function(){
  /* стрелка у кнопки звонка поворачивается, пока меню открыто */
  function bind(){
    var m=document.getElementById('callMiniMenu'),b=document.getElementById('btnCall');
    if(!m||!b)return false;
    var sync=function(){b.dataset.open=m.classList.contains('hidden')?'0':'1'};
    new MutationObserver(sync).observe(m,{attributes:true,attributeFilter:['class']});sync();return true;
  }
  if(!bind()){var t=setInterval(function(){if(bind())clearInterval(t)},500);setTimeout(function(){clearInterval(t)},15000)}
})();
