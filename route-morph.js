/* Native links and history remain intact. */
(()=>{
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function route(value){
  try{if(!value)return '';const u=new URL(value,location.href);if(u.origin!==location.origin)return '';const p=u.pathname.replace(/\/+$/,'')||'/';return p==='/'||p==='/index.html'?'home':p==='/ferramentas'||p==='/ferramentas.html'?'tools':''}catch{return ''}
 }
 const here=route(location.href);if(!here)return;
 const pair=value=>{const other=route(value);return !!other&&other!==here};
 const allowed=()=>!reduce.matches&&root.dataset.motion!=='paused'&&root.dataset.devMotion!=='off';
 const nav=performance.getEntriesByType('navigation')[0];
 const incoming=nav?.type==='navigate'&&pair(document.referrer);
 const native='onpageswap' in window&&'onpagereveal' in window;
 let active=null;
 function fallback(){if(allowed()){root.dataset.routeArrival=here;root.dataset.routeFallback=here}}
 if(!native&&incoming)fallback();
 function finish(vt){active=vt;const clear=()=>{if(active===vt){delete root.dataset.routeMorph;active=null}};vt.finished.then(clear,clear)}
 window.addEventListener('pageswap',event=>{
  const vt=event.viewTransition;if(!vt)return;
  if(!allowed()||!pair(event.activation?.entry?.url)){vt.skipTransition();return}
  delete root.dataset.routeFallback;root.dataset.routeMorph=here;finish(vt);
 });
 window.addEventListener('pagereveal',event=>{
  const vt=event.viewTransition,from=window.navigation?.activation?.from?.url;
  if(!allowed()||!(from?pair(from):incoming)){vt?.skipTransition();return}
  if(vt){root.dataset.routeArrival=here;delete root.dataset.routeFallback;root.dataset.routeMorph=here;finish(vt)}
  else if(incoming)fallback();
 });
 window.addEventListener('pageshow',event=>{
  if(event.persisted){delete root.dataset.routeFallback;return}
  if(incoming&&!root.dataset.routeArrival&&!native)fallback();
 });
 function cancel(){if(active){active.skipTransition();active=null}delete root.dataset.routeMorph;delete root.dataset.routeFallback}
 reduce.addEventListener?.('change',()=>{if(reduce.matches)cancel()});
 document.addEventListener('pointerdown',cancel,{passive:true});
 document.addEventListener('keydown',cancel);
 document.addEventListener('spoti:motion',()=>{if(!allowed())cancel()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!active)delete root.dataset.routeFallback});
})();
