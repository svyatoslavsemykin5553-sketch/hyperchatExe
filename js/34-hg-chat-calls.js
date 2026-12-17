
window.__hgCalls={};
window.hgCallText=function(m,me,blocked){
  const c=m&&m.callInfo;if(!c)return;
  const out=m.senderId===me,what=c.video?'видеозвонок':'звонок',dur=c.duration?' · '+Math.floor(c.duration/60)+':'+String(c.duration%60).padStart(2,'0'):'';
  if(out)m.text=' Исходящий '+what+(c.result==='answered'?dur:c.result==='declined'?' · отклонён':' · без ответа');
  else if(c.result==='answered')m.text=' Входящий '+what+dur;
  else m.text=' '+((blocked||[]).includes(m.senderId)?'Заблокированный ':c.result==='declined'?'Отклонённый ':'Пропущенный ')+what;
  window.__hgCalls[m.id]={text:m.text,result:c.result,out,peer:out?null:m.senderId,chatId:m.chatId,video:!!c.video};
};
/* нажатие на карточку звонка — перезвонить */
document.addEventListener('click',e=>{
  const card=e.target.closest('.hg-call'),row=card&&card.closest('[id^="msg_callmsg_"]');
  const c=row&&window.__hgCalls[row.id.slice(4)],me=window.__hg?.user()?.id;if(!c||!me||c.text.includes('Заблокированный'))return;
  window.startCall(c.peer||c.chatId.slice(3).replace(me+'_','').replace('_'+me,''),c.video);
});
