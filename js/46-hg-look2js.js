
(()=>{
const tabs=()=>{const h=document.getElementById('feedHeader'),a=document.getElementById('feedTabAll'),b=document.getElementById('feedTabMine'),f=document.getElementById('btnToggleFeedTopicTagBar');
if(!h||!a||!b||document.getElementById('hgTabs'))return;const t=document.createElement('nav');t.id='hgTabs';t.append(a,b);if(f)t.append(f);h.after(t)};
tabs();addEventListener('load',tabs);

})();
