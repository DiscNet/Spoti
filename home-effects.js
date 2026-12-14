// Finite, independent illustration choreography. The existing entrance and scroll engines stay untouched.
export const EFFECTS=Object.freeze([
 ['.feature-audio','wave'],['.feature-image','fan'],['.feature-video','film'],['.feature-glass','lens'],
 ['.download-platform','iris'],['.showcase-tool','shutter'],['.home-end','light']
]);
export function mountHomeEffects(win,doc){
 if(!doc.body?.matches('body.vimo-home#inicio')||typeof win.IntersectionObserver!=='function')return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const targets=new Map(),played=new WeakSet();
 let observer;
 function stop(){observer.disconnect();for(const el of targets.keys())delete el.dataset.homeFx;}
 function observe(){if(reduced.matches||doc.hidden)return;for(const el of targets.keys())if(!played.has(el))observer.observe(el);}
 observer=new win.IntersectionObserver(entries=>{
  if(reduced.matches||doc.hidden)return;
  for(const entry of entries){
   const el=entry.target;
   if(!entry.isIntersecting||entry.intersectionRatio<.25||played.has(el))continue;
   played.add(el);observer.unobserve(el);el.dataset.homeFx=targets.get(el);
  }
 },{threshold:[.25]});
 for(const [selector,kind] of EFFECTS)for(const el of doc.querySelectorAll(selector))targets.set(el,kind);
 observe();
 reduced.addEventListener('change',()=>{if(reduced.matches)stop();else observe()});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop();else observe()});
 win.addEventListener('pagehide',stop);win.addEventListener('pageshow',observe);
 return {stop};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountHomeEffects(window,document);
