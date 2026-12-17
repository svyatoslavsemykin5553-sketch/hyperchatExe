
document.addEventListener('click',e=>{const b=e.target.closest('[onclick^="togglePostLike"]');if(!b||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const on=!b.classList.contains('text-rose-500');(b.querySelector('svg')||b).animate((on?[1,1.6,.85,1]:[1,.7,1]).map(s=>({transform:`scale(${s})`})),{duration:on?450:250,easing:'ease-out'})},true);
