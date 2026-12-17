
window.hgEditFolders=function(){
  const X=window.hgx,chats=X.chats(),list=(X.settings().chatFolders||[]).map(f=>({...f,chats:[...f.chats]}));
  let open=null;
  const d=document.createElement('div');
  d.style.cssText='position:fixed;inset:0;z-index:430;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.5)';
  const el=(tag,text,css)=>{const n=document.createElement(tag);n.textContent=text||'';n.style.cssText=css||'';return n};
  const btn=(text,label,fn,css)=>{const b=el('button',text,'padding:8px 10px;'+(css||''));b.type='button';b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;return b};
  const card=el('div','','width:min(400px,100%);max-height:85vh;overflow-y:auto;padding:18px;border-radius:28px;background:var(--md-s3);color:var(--md-os)');
  d.appendChild(card);
  function draw(){
    const top=card.scrollTop;card.textContent='';card.appendChild(el('b','Папки'));
    list.forEach((f,i)=>{
      const line=el('div','','display:flex;align-items:center;gap:2px;margin-top:10px');
      const name=el('input','','flex:1;min-width:0;padding:8px 10px;border-radius:12px;border:1px solid var(--md-ol);background:transparent;color:inherit');
      name.value=f.name;name.maxLength=20;name.oninput=()=>f.name=name.value;
      const move=to=>{if(to<0||to>=list.length)return;list.splice(i,1);list.splice(to,0,f);draw()};
      line.append(name,btn('','Поднять',()=>move(i-1)),btn('','Опустить',()=>move(i+1)),btn('','Удалить папку',()=>{list.splice(i,1);draw()},'color:var(--md-er)'));
      card.append(line,btn((open===f.id?' ':' ')+'Чаты в папке: '+f.chats.filter(id=>chats.some(c=>c.id===id)).length,'Выбрать чаты',()=>{open=open===f.id?null:f.id;draw()},'font-size:12px;color:var(--md-p)'));
      if(open===f.id)chats.forEach(c=>{
        const l=el('label','','display:flex;gap:10px;padding:6px 10px');const box=el('input');box.type='checkbox';box.checked=f.chats.includes(c.id);
        box.onchange=()=>{f.chats=box.checked?[...f.chats,c.id]:f.chats.filter(x=>x!==c.id);draw()};
        l.append(box,el('span',c.title));card.appendChild(l);
      });
    });
    const foot=el('div','','display:flex;justify-content:flex-end;gap:8px;margin-top:14px');
    foot.append(btn('Отмена','Отмена',()=>d.remove()),btn('Сохранить','Сохранить',()=>{
      X.settings().chatFolders=list.map(f=>({...f,name:f.name.trim()||'Папка'}));d.remove();
      const cur=X.filter();X.save();X.setFilter(cur.startsWith('f:')&&!list.some(f=>'f:'+f.id===cur)?'all':cur);
    },'font-weight:700;color:var(--md-p)'));
    card.appendChild(foot);card.scrollTop=top;
  }
  draw();document.body.appendChild(d);
};
