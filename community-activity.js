/* Record at most one active day per account, never the submitted content or time spent. */
(()=>{
 'use strict';
 const marker='vimo.account.changed',key='vimo.community.activity',day=()=>new Date().toISOString().slice(0,10);
 let running=false;
 function read(k){try{return localStorage.getItem(k)||''}catch{return ''}}
 function write(k,v){try{localStorage.setItem(k,v)}catch{}}
 async function record(){
  if(running||document.hidden)return;
  // Only after the authenticated header is confirmed, not anonymous browsing.
  const link=document.querySelector('[data-vimo-account]');
  if(link?.dataset.state!=='signed-in')return;
  const stamp=read(marker)+'|'+day();if(read(key)===stamp)return;
  running=true;
  try{
   const send=async()=>{const r=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'activity'}),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});if(r.ok&&stamp===read(marker)+'|'+day())write(key,stamp)};
   if(navigator.locks?.request)await navigator.locks.request('vimo-session',send);else await send();
  }catch{}finally{running=false}
 }
 document.addEventListener('submit',e=>{if(e.isTrusted&&e.target.closest('[id^="panel-"]')&&!e.target.closest('#panel-diagnostics'))record()},true);
 document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('#lg-copy,#track-play,#music-save-track,#insta-extract,#youtube-submit,#local-submit'))record()},true);
})();
