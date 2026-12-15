/* One owner of initial visual motion. Never animate the workspace after first paint. */
(()=>{
 'use strict';
 const root=document.documentElement;
 if(!/^\/ferramentas(?:\.html)?\/?$/.test(location.pathname))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=false;try{paused=localStorage.getItem('spoti.motion')==='paused'}catch{}
 if(paused||reduced.matches||document.hidden||root.dataset.devMotion==='off')return;
 const nav=performance.getEntriesByType('navigation')[0];
 if(nav?.type==='back_forward')return;
 // A deep link can replace the initial panel during deferred initialization.
 // Do not animate a panel that is about to be replaced.
 const selected=new URLSearchParams(location.search).get('tool');
 if(selected&&selected!=='spotify')return;
 root.dataset.toolsIntro='full';
 let timer=0,finished=false,ready=false;
 function finish(){if(finished)return;finished=true;delete root.dataset.toolsIntro;clearTimeout(timer)}
 function arm(){ready=true;if(!finished)timer=setTimeout(finish,720)}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arm,{once:true});
 else arm();
 // The header and form stay stationary and usable. Do not interrupt an
 // unrelated animation just because the user taps or scrolls.
 document.addEventListener('spoti:tool',()=>{if(ready||window.SpotiNavigation?.current()!=='spotify')finish()});
 document.addEventListener('spoti:motion',()=>{if(root.dataset.motion==='paused'||root.dataset.devMotion==='off')finish()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()});
 reduced.addEventListener?.('change',()=>{if(reduced.matches)finish()});
 window.addEventListener('pagehide',finish);
 window.addEventListener('pageshow',e=>{if(e.persisted)finish()});
})();
