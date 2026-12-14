/* Visual feedback only: no network, copied secrets, intercepted actions or persistent animation loops. */
(()=>{
 'use strict';
 const body=document.body;if(!body.classList.contains('vimo-developer'))return;
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)'),compact=matchMedia('(max-width:690px),(pointer:coarse)');
 const animations=new Map();
 const enabled=()=>root.dataset.devMotion==='on'&&!document.hidden&&!reduce.matches;
 function cancel(){for(const a of animations.values())a.cancel();animations.clear()}
 function sync(){
  let paused=false;try{paused=localStorage.getItem('spoti.motion')==='paused'}catch{}
  root.dataset.devMotion=paused||reduce.matches?'off':'on';if(!enabled())cancel();
 }
 function animate(el,frames,duration=230,delay=0){
  if(!enabled()||!el?.isConnected||el.closest('[hidden]')||!el.getClientRects().length||typeof el.animate!=='function')return;
  animations.get(el)?.cancel();
  while(animations.size>=(compact.matches?5:9)){const [node,a]=animations.entries().next().value;a.cancel();animations.delete(node)}
  const a=el.animate(frames,{duration,delay,easing:'cubic-bezier(.18,.78,.22,1)',fill:'backwards'});
  animations.set(el,a);const done=()=>{if(animations.get(el)===a)animations.delete(el)};a.finished.then(done,done);
 }
 const reveal=el=>animate(el,[{opacity:.3,scale:'.986'},{opacity:1,scale:'1'}],240);
 // No copied DOM or secret-bearing animation snapshots. Hiding always takes effect immediately.
 const targets='#keys-content,#keys-login,#keys-secret-panel,#keys-empty,#upload-preview,#upload-result,#upload-empty,#upload-login,#upload-progress,#upload-history-empty,#docs-no-routes,.docs-key-group,.docs-preview img,.docs-download';
 const observer=new MutationObserver(records=>{
  if(!enabled())return;
  const nodes=new Set();
  for(const r of records){const el=r.target;if(el instanceof HTMLElement&&el.matches(targets)&&!el.hidden)nodes.add(el)}
  for(const el of [...nodes].slice(0,4))if(![...nodes].some(parent=>parent!==el&&parent.contains(el)))reveal(el);
 });
 for(const el of document.querySelectorAll(targets))observer.observe(el,{attributes:true,attributeFilter:['hidden']});
 const lists=new MutationObserver(records=>{
  if(!enabled())return;
  const items=new Set();
  for(const record of records)for(const node of record.addedNodes)if(node instanceof HTMLElement&&items.size<4)items.add(node);
  let i=0;for(const el of items)animate(el,[{opacity:.4,scale:'.985'},{opacity:1,scale:'1'}],240,i++*20);
 });
 for(const el of document.querySelectorAll('#keys-list,#upload-list'))lists.observe(el,{childList:true});
 // Keep search filtering synchronous, animate only visible route entries.
 const routes=new MutationObserver(records=>{
  if(!enabled())return;
  let i=0;for(const r of records)if(!r.target.hidden&&i++<4)reveal(r.target);
 });
 for(const el of document.querySelectorAll('details.docs-route'))routes.observe(el,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('change',e=>{
  if(e.target.matches('input[type=checkbox],input[type=radio],select')){
   const target=e.target.closest('label')||e.target;
   animate(target,[{scale:'.98'},{scale:'1'}],180);
  }
 },{passive:true});
 document.addEventListener('click',e=>{
  const el=e.target.closest?.('button:not(:disabled),a[href]');
  if(!el||!e.isTrusted||el.matches('[data-delete]'))return;
  animate(el,[{scale:'.975'},{scale:'1.007',offset:.6},{scale:'1'}],210);
 },{passive:true});
 reduce.addEventListener?.('change',sync);document.addEventListener('visibilitychange',sync);
 window.addEventListener('storage',e=>{if(e.key==='spoti.motion'||e.key===null)sync()});
 window.addEventListener('pagehide',cancel);window.addEventListener('pageshow',sync);
 sync();
})();
