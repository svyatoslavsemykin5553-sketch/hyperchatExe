(function(){
const PHONE='M6.6 3.5h2.8l1.5 4-1.9 1.3a11 11 0 005.2 5.2l1.3-1.9 4 1.5v2.8a2 2 0 01-2.2 2A15.5 15.5 0 014.6 5.7a2 2 0 012-2.2z',CAM='M4 6.5h9a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2v-7a2 2 0 012-2zM15 11l6-3.5v9L15 13';
const ARROW={out:'M14 10l6-6M15 4h5v5',in:'M20 4l-6 6M14 5v5h5',bad:'M15 5l5 5M20 5l-5 5'};
function decorate(){
  document.querySelectorAll('[id^="msg_callmsg_"]').forEach(row=>{
    if(row.querySelector('.hg-call'))return;
    const c=window.__hgCalls[row.id.slice(4)];if(!c||!c.text)return;
    const host=[...row.querySelectorAll('*')].reverse().find(e=>e.textContent.trim()===c.text);if(!host)return;
    const [title,...rest]=c.text.slice(2).split(' · ');
    const bad=!c.out&&c.result!=='answered',blocked=c.text.includes('Заблокированный');
    const card=document.createElement('div');
    card.className='hg-call'+(bad?' bad':c.result==='answered'?' ok':'');card.setAttribute('role','button');card.tabIndex=0;
    const sub=rest.join(' · ')||(bad?(c.result==='declined'?'Вы отклонили вызов':blocked?'Пользователь в чёрном списке':'Нет ответа'):'');
    card.innerHTML=`<i><svg viewBox="0 0 24 24"><path d="${c.video?CAM:PHONE+ARROW[bad?'bad':c.out?'out':'in']}"/></svg></i><span><b></b><small></small></span>${blocked?'':'<em>Позвонить</em>'}`;
    card.querySelector('b').textContent=title;card.querySelector('small').textContent=sub.charAt(0).toUpperCase()+sub.slice(1);
    host.textContent='';host.appendChild(card);
  });
}
const start=()=>{new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true,characterData:true});decorate()};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
})();