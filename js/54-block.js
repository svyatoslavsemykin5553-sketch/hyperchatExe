
/* страховка от тёмного экрана: если ни чат, ни вход не появились, один раз перезагружаем */
setTimeout(function(){
  var app=document.getElementById('app'),auth=document.getElementById('authScreen');
  var hidden=function(e){return !e||getComputedStyle(e).display==='none'};
  var last=+sessionStorage.getItem('hg_dog')||0;
  if(app&&auth&&hidden(app)&&hidden(auth)&&navigator.onLine&&Date.now()-last>60000){sessionStorage.setItem('hg_dog',Date.now());location.reload();}
},10000);
