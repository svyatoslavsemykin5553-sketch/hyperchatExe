
(()=>{const bye=()=>{const t=localStorage.getItem('hyperchat_auth_token_v1');if(t&&navigator.sendBeacon)navigator.sendBeacon('https://hypermes.space/api.php',JSON.stringify({action:'offline',token:t}))};
document.addEventListener('visibilitychange',()=>{if(document.hidden)bye()});window.addEventListener('pagehide',bye)})();
