/* Immediate navigation, optional native snapshots, and a low-cost arrival fallback. */
(()=>{
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const KEY='vimo.route-motion.v2',MAX_AGE=30000,ARRIVAL_MS=1050;
 function route(value){
  try{if(!value)return '';const u=new URL(value,location.href);if(u.origin!==location.origin)return '';const p=u.pathname.replace(/\/+$/,'')||'/';return p==='/'||p==='/index.html'?'home':p==='/ferramentas'||p==='/ferramentas.html'?'tools':''}catch{return ''}
 }
 const here=route(location.href);if(!here)return;
 const pair=url=>!!route(url)&&route(url)!==here;
 const allowed=()=>!reduce.matches&&root.dataset.motion!=='paused'&&root.dataset.devMotion!=='off';
 const identity=url=>route(url)+'|'+new URL(url,location.href).search;
 function read(){try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}}
 function clear(){try{sessionStorage.removeItem(KEY)}catch{}}
 function save(url){try{sessionStorage.setItem(KEY,JSON.stringify({from:here,to:identity(url),at:Date.now()}))}catch{}}
 const nav=performance.getEntriesByType('navigation')[0],ticket=read();if(ticket)clear();
 const age=Date.now()-(ticket?.at??0);
 const valid=ticket&&ticket.from!==here&&['home','tools'].includes(ticket.from)&&ticket.to===identity(location.href)&&Number.isFinite(ticket.at)&&age>=0&&age<MAX_AGE;
 const incoming=nav?.type!=='reload'&&nav?.type!=='back_forward'&&(valid||(!ticket&&pair(document.referrer)));
 const native='onpageswap' in window&&'onpagereveal' in window;
 let arrivalTimer=0,recovery=0,pending=null,active=null;
 function endArrival(){delete root.dataset.routeFallback;if(arrivalTimer){clearTimeout(arrivalTimer);arrivalTimer=0}}
 function armArrival(){
  if(!root.dataset.routeFallback)return;
  // Start the cleanup clock once the destination markup can actually paint.
  if(arrivalTimer)clearTimeout(arrivalTimer);
  arrivalTimer=setTimeout(endArrival,ARRIVAL_MS);
 }
 if(incoming&&allowed()){
  root.dataset.routeArrival=here;root.dataset.routeFallback=here;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',armArrival,{once:true});
  else armArrival();
 }
 function resetExit(){clearTimeout(recovery);recovery=0;pending=null;delete root.dataset.routeLeaving}
 function finish(vt){
  active=vt;
  const clearActive=()=>{if(active===vt){active=null;delete root.dataset.routeMorph}};
  vt.finished.then(clearActive,clearActive);
 }
 window.addEventListener('pageswap',event=>{
  const vt=event.viewTransition;if(!vt)return;
  const dest=event.activation?.entry?.url||pending;
  if(!allowed()||!pair(dest)){vt.skipTransition();return}
  delete root.dataset.routeLeaving;
  root.dataset.routeMorph=here;finish(vt);
 });
 window.addEventListener('pagereveal',event=>{
  const vt=event.viewTransition;
  if(!vt)return;
  // Explicit same-tab handoff works even with Referrer-Policy: no-referrer.
  const from=window.navigation?.activation?.from?.url;
  if(!allowed()||!(incoming||pair(from))){vt.skipTransition();return}
  root.dataset.routeArrival=here;endArrival();root.dataset.routeMorph=here;finish(vt);
 });
 function linkFor(event){
  const a=event.target?.closest?.('a[href]');
  if(!a||a.hasAttribute('download')||a.relList?.contains('external')||(a.target&&a.target.toLowerCase()!=='_self')||!pair(a.href))return null;
  return a;
 }
 // Only prefetch HTML, not an entire hidden workspace or its scripts.
 // Slow/metered connections keep their bandwidth for the current page.
 const warmed=new Set();
 function warm(url){
  const net=navigator.connection;
  if(net?.saveData||['slow-2g','2g','3g'].includes(net?.effectiveType)||document.hidden||warmed.has(url)||warmed.size>=2)return;
  if(!pair(url)||!document.head)return;
  try{
   const link=document.createElement('link');
   if(link.relList?.supports&&!link.relList.supports('prefetch'))return;
   link.rel='prefetch';link.as='document';link.href=url;
   warmed.add(url);document.head.append(link);
  }catch{}
 }
 if(here==='home'){
  const idle=()=>{const a=document.querySelector('.home-primary[href="/ferramentas"]');if(a)warm(a.href)};
  window.addEventListener('load',()=>{if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(idle,{timeout:1800});else setTimeout(idle,350)},{once:true});
 }
 document.addEventListener('pointerover',event=>{if(event.pointerType==='mouse'){const a=linkFor(event);if(a)warm(a.href)}},{passive:true});
 document.addEventListener('focusin',event=>{const a=linkFor(event);if(a)warm(a.href)});
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const a=linkFor(event);if(!a||!allowed())return;
  endArrival();save(a.href);pending=a.href;
  // Do not preventDefault or wait for animationend: the browser begins loading immediately.
  // Snapshot-capable browsers retain the old view until the destination is ready.
  // Others get light outgoing feedback while the network is already in flight.
  if(!native)root.dataset.routeLeaving=here;
  clearTimeout(recovery);recovery=setTimeout(()=>{clear();resetExit()},2500);
 });
 function cancelArrival(){endArrival();if(active){active.skipTransition();active=null;delete root.dataset.routeMorph}}
 function motionChanged(){if(!allowed()){cancelArrival();resetExit();clear()}}
 reduce.addEventListener?.('change',motionChanged);
 document.addEventListener('spoti:motion',motionChanged);
 document.addEventListener('pointerdown',cancelArrival,{passive:true});
 document.addEventListener('keydown',cancelArrival);
 window.addEventListener('pagehide',()=>{clearTimeout(recovery);endArrival();resetExit()});
 window.addEventListener('pageshow',event=>{if(event.persisted){cancelArrival();resetExit()}});
})();
