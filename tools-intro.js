/* One-shot workspace entrance. No navigation interception, loading screen or frame loop. */
(()=>{
 'use strict';
 const root=document.documentElement;
 if(!/^\/ferramentas(?:\.html)?\/?$/.test(location.pathname))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=false;try{paused=localStorage.getItem('spoti.motion')==='paused'}catch{}
 if(paused||reduced.matches||document.hidden||root.dataset.devMotion==='off')return;
 const nav=performance.getEntriesByType('navigation')[0];
 if(nav?.type==='back_forward')return;
 // Deep links never animate the default Spotify panel while the selected tool is restored.
 const selected=new URLSearchParams(location.search).get('tool');
 root.dataset.toolsIntro=selected&&selected!=='spotify'?'header':'full';
 let timer=0,finished=false;
 function finish(){if(finished)return;finished=true;delete root.dataset.toolsIntro;clearTimeout(timer)}
 function arm(){if(!finished)timer=setTimeout(finish,1550)}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arm,{once:true});
 else arm();
 // A visitor can use the controls immediately. The intro never owns input or focus.
 document.addEventListener('pointerdown',finish,{capture:true,passive:true});
 document.addEventListener('keydown',finish,{capture:true});
 document.addEventListener('focusin',finish,{capture:true});
 document.addEventListener('spoti:tool',finish);
 document.addEventListener('spoti:motion',()=>{if(root.dataset.motion==='paused'||root.dataset.devMotion==='off')finish()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()});
 reduced.addEventListener?.('change',()=>{if(reduced.matches)finish()});
 window.addEventListener('pagehide',finish);
 window.addEventListener('pageshow',e=>{if(e.persisted)finish()});
})();
