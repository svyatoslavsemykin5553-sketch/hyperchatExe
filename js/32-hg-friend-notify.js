
window.hgFriendNotify=function(me,incoming){
  if(!me)return;
  const key='hg_fr_seen_'+me;let seen=[];
  try{seen=JSON.parse(localStorage.getItem(key))||[]}catch(e){}
  const fresh=incoming.filter(id=>!seen.includes(id));
  try{localStorage.setItem(key,JSON.stringify(incoming))}catch(e){}
  if(!fresh.length)return;
  const u=window.hgx?.users()[fresh[0]],text=fresh.length>1?'Новые заявки в друзья: '+fresh.length:(u?.displayName||fresh[0])+' хочет добавить вас в друзья';
  document.getElementById('hgFrNote')?.remove();
  const n=document.createElement('div');n.id='hgFrNote';n.setAttribute('role','status');
  const s=document.createElement('span');s.textContent=text;
  const open=document.createElement('button');open.textContent='Открыть';open.onclick=()=>{n.remove();window.HGF.open()};
  const close=document.createElement('button');close.textContent='Позже';close.onclick=()=>n.remove();
  n.append(s,open,close);document.body.appendChild(n);setTimeout(()=>n.remove(),12000);
  try{
    if(window.hgDesktop?.showNativeNotification)window.hgDesktop.showNativeNotification({title:'HYPERMES',body:text});
    else if(document.hidden&&window.Notification?.permission==='granted')new Notification('HYPERMES',{body:text});
  }catch(e){}
};
