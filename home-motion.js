// Reveal elements once when they become visible; never conceal the page while waiting for JS.
export const REVEALS=Object.freeze([
 ['.section-heading,.showcase-heading,.showcase-gallery-heading','rise'],
 ['.feature','card'],
 ['.home-secondary > a','fade'],
 ['.download-platform','card'],
 ['.download-footnote','fade'],
 ['.showcase-comparison','right'],
 ['.showcase-tool','card'],
 ['.team-developer-slot','left'],
 ['.team-contributors','right'],
 ['.home-end','lift'],
 ['.home-footer','fade']
]);
export function revealFrames(kind,index=0,compact=false){
 const distance=compact?64:116;
 const side=index%2===0?-distance:distance;
 const offsets={fade:'0px 0px',rise:'0px 26px',card:side+'px 22px',left:-distance+'px 0px',right:distance+'px 0px',lift:'0px 40px'};
 return [
  {opacity:0,translate:offsets[kind]||offsets.rise,scale:kind==='lift'?'.97':'1'},
  {opacity:1,translate:'0px 0px',scale:'1'}
 ];
}
export function mountHomeMotion(win,doc){
 if(!doc.body?.matches('body.vimo-home#inicio')||typeof win.IntersectionObserver!=='function')return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 if(reduced.matches)return;
 const compact=win.matchMedia('(max-width:760px)');
 const targets=new Map(),played=new WeakSet(),running=new Map();
 let observer;
 function cancel(el){const anim=running.get(el);if(anim){running.delete(el);anim.cancel()}}
 function finishAll(){for(const el of running.keys())cancel(el)}
 function reveal(el,delay=0){
  if(played.has(el))return;
  played.add(el);observer.unobserve(el);
  if(reduced.matches||doc.hidden||el.contains(doc.activeElement)||typeof el.animate!=='function')return;
  const {kind,index}=targets.get(el);
  try{
   const anim=el.animate(revealFrames(kind,index,compact.matches),{duration:compact.matches?540:720,delay,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'});
   running.set(el,anim);
   const cleanup=()=>{if(running.get(el)===anim)running.delete(el)};
   anim.addEventListener('finish',cleanup,{once:true});anim.addEventListener('cancel',cleanup,{once:true});
  }catch{} // Unsupported animation properties leave original content visible.
 }
 observer=new win.IntersectionObserver(entries=>{
  let order=0;
  for(const e of entries)if(e.isIntersecting)reveal(e.target,Math.min(order++*55,110));
 },{threshold:0,rootMargin:'0px 0px -2% 0px'});
 for(const [selector,kind] of REVEALS){
  [...doc.querySelectorAll(selector)].forEach((el,index)=>{
   if(targets.has(el))return;
   targets.set(el,{kind,index});observer.observe(el);
  });
 }
 // A focused or touched control is never moving away from the visitor.
 function settle(event){
  for(const el of targets.keys())if(el.contains(event.target)){
   if(!played.has(el)){played.add(el);observer.unobserve(el)}
   cancel(el);
  }
 }
 doc.addEventListener('focusin',settle);
 doc.addEventListener('pointerdown',settle,{passive:true});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)finishAll()});
 reduced.addEventListener('change',()=>{if(reduced.matches){finishAll();observer.disconnect()}});
 win.addEventListener('pagehide',()=>{finishAll();observer.disconnect()});
 win.addEventListener('pageshow',e=>{if(e.persisted&&!reduced.matches)for(const el of targets.keys())if(!played.has(el))observer.observe(el)});
 return {finishAll};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountHomeMotion(window,document);
