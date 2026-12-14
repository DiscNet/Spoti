/* Explicit two-document handoff: no Referrer header or View Transition API required. */
(()=>{
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const KEY='vimo.route-motion.v2',MAX_AGE=30000,EXIT_MS=340,ARRIVAL_MS=1200;
 function route(value){
  try{if(!value)return '';const u=new URL(value,location.href);if(u.origin!==location.origin)return '';const p=u.pathname.replace(/\/+$/,'')||'/';return p==='/'||p==='/index.html'?'home':p==='/ferramentas'||p==='/ferramentas.html'?'tools':''}catch{return ''}
 }
 const here=route(location.href);if(!here)return;
 const allowed=()=>!reduce.matches&&root.dataset.motion!=='paused'&&root.dataset.devMotion!=='off';
 const identity=url=>route(url)+'|'+new URL(url,location.href).search;
 function read(){try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}}
 function clear(){try{sessionStorage.removeItem(KEY)}catch{}}
 function save(url){try{sessionStorage.setItem(KEY,JSON.stringify({from:here,to:identity(url),at:Date.now()}))}catch{}}
 const nav=performance.getEntriesByType('navigation')[0];
 const ticket=read();if(ticket)clear();
 const valid=ticket&&ticket.from!==here&&['home','tools'].includes(ticket.from)&&ticket.to===identity(location.href)&&Number.isFinite(ticket.at)&&Date.now()-ticket.at>=0&&Date.now()-ticket.at<MAX_AGE;
 const ref=route(document.referrer);
 const incoming=nav?.type!=='reload'&&nav?.type!=='back_forward'&&(valid||(!ticket&&ref&&ref!==here));
 let arrivalTimer=0,exitTimer=0,recovery=0,pending=null,departed=[];
 function endArrival(){delete root.dataset.routeFallback;if(arrivalTimer){clearTimeout(arrivalTimer);arrivalTimer=0}}
 if(incoming&&allowed()){
  root.dataset.routeArrival=here;root.dataset.routeFallback=here;
  // CSS sees the handoff in the head, before the new page's first paint.
  arrivalTimer=setTimeout(endArrival,ARRIVAL_MS);
 }
 function visible(el){const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<window.innerHeight}
 function addRegion(el,kind){if(!el||!visible(el)||departed.some(x=>x===el||x.contains(el)||el.contains(x)))return;el.dataset.routeDepart=kind;departed.push(el)}
 function regions(){
  if(here==='home'){
   addRegion(document.querySelector('.home-header'),'header');
   addRegion(document.querySelector('.home-intro'),'task');
   addRegion(document.querySelector('.home-art'),'art');
   for(const el of document.querySelectorAll('main > section, .home-footer'))if(departed.length<4)addRegion(el,'task');
  }else{
   addRegion(document.querySelector('#studio-header'),'header');
   const panel=document.querySelector('#work-main>[role=tabpanel]:not([hidden])');
   if(panel?.id==='panel-spotify'){
    addRegion(panel.querySelector('.art'),'art');addRegion(panel.querySelector('.task'),'task');addRegion(panel.querySelector('.studio-explore'),'task');
   }else addRegion(panel,'task');
  }
 }
 function resetExit(){
  clearTimeout(exitTimer);clearTimeout(recovery);exitTimer=recovery=0;
  for(const el of departed)delete el.dataset.routeDepart;
  departed=[];delete root.dataset.routeLeaving;pending=null;
 }
 function go(){
  if(!pending)return;
  const url=pending;clearTimeout(exitTimer);exitTimer=0;
  save(url); // refreshed at commit time, not when the visitor starts the animation
  try{location.assign(url)}catch{clear();resetExit();return}
  // Never leave a live document faded if navigation is aborted or blocked.
  recovery=setTimeout(()=>{clear();resetExit()},8000);
 }
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const a=event.target?.closest?.('a[href]');
  if(!a||a.hasAttribute('download')||a.relList?.contains('external')||(a.target&&a.target.toLowerCase()!=='_self'))return;
  const dest=route(a.href);if(!dest||dest===here||!allowed())return;
  // Same-origin route links only; all other navigation retains normal behavior.
  event.preventDefault();if(pending)return;
  endArrival();pending=a.href;root.dataset.routeLeaving=here;regions();
  exitTimer=setTimeout(go,EXIT_MS);
 });
 function cancelArrival(){endArrival()}
 document.addEventListener('pointerdown',cancelArrival,{passive:true});
 document.addEventListener('keydown',cancelArrival);
 function motionChanged(){if(!allowed()){endArrival();if(pending&&exitTimer)go();else resetExit()}}
 reduce.addEventListener?.('change',motionChanged);
 document.addEventListener('spoti:motion',motionChanged);
 window.addEventListener('pagehide',()=>{endArrival();resetExit()});
 window.addEventListener('pageshow',event=>{if(event.persisted){endArrival();resetExit()}});
})();
