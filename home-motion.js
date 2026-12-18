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
export const REVEAL_CURVE='cubic-bezier(.19,.75,.23,1)';
export function revealFrames(kind,index=0,compact=false,soft=false){
 const distance=(compact?14:26)*(soft?.35:1);
 const side=index%2===0?-distance:distance;
 const y=n=>Math.round(n*(soft?.35:1));
 const offsets={fade:'0px 0px',rise:'0px '+y(20)+'px',card:side+'px '+y(18)+'px',left:-distance+'px 0px',right:distance+'px 0px',lift:'0px '+y(30)+'px'};
 return [
  {opacity:soft?.72:0,translate:offsets[kind]||offsets.rise,scale:kind==='lift'||kind==='card'?(soft?'.994':'.979'):'1'},
  {opacity:1,translate:'0px 0px',scale:'1'}
 ];
}
// If a fast scroll or restored scroll position has already exposed most of the
// element, leave it visible rather than resetting it to a hidden starting pose.
export function entryMode(rect,height){
 if(!rect||!Number.isFinite(height)||height<=0)return 'full';
 if(rect.bottom<=0||rect.top>=height)return 'full';
 const visible=height-rect.top;
 return rect.top<0||visible>Math.min(70,rect.height*.55)?'skip':'soft';
}
export function revealTiming(kind,compact,soft=false,delay=0){
 const major=['right','left','lift'].includes(kind);
 return {duration:soft?390:major?(compact?710:840):(compact?540:620),delay:soft?0:delay,easing:REVEAL_CURVE,fill:'backwards'};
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
 function reveal(el,delay=0,mode='full'){
  if(played.has(el))return;
  played.add(el);observer.unobserve(el);
  if(mode==='skip'||reduced.matches||doc.hidden||(doc.documentElement?.hasAttribute('data-vm-ready')&&!doc.documentElement.hasAttribute('data-vm-active'))||el.contains(doc.activeElement)||typeof el.animate!=='function')return;
  const {kind,index}=targets.get(el);
  try{
   const soft=mode==='soft';
   const anim=el.animate(revealFrames(kind,index,compact.matches,soft),revealTiming(kind,compact.matches,soft,delay));
   running.set(el,anim);
   const cleanup=()=>{if(running.get(el)===anim)running.delete(el)};
   anim.addEventListener('finish',cleanup,{once:true});anim.addEventListener('cancel',cleanup,{once:true});
  }catch{} // Unsupported animation properties leave original content visible.
 }
 observer=new win.IntersectionObserver(entries=>{
  let order=0;
  for(const e of entries)if(e.isIntersecting)reveal(e.target,Math.min(order++*55,110),entryMode(e.boundingClientRect,win.innerHeight));
 },{threshold:0,rootMargin:'0px 0px 48px 0px'});
 for(const [selector,kind] of REVEALS){
  [...doc.querySelectorAll(selector)].forEach((el,index)=>{
   if(targets.has(el)||el.matches?.('.section-heading,.showcase-heading,.showcase-gallery-heading')&&el.querySelector?.('[data-vm-split]'))return;
   targets.set(el,{kind,index});observer.observe(el);
  });
 }
 // Focused controls remain accessible; ordinary touch scrolling must not snap a reveal.
 function settle(event){
  for(const el of targets.keys())if(el.contains(event.target)){
   if(!played.has(el)){played.add(el);observer.unobserve(el)}
   cancel(el);
  }
 }
 doc.addEventListener('focusin',settle);
 doc.addEventListener('pointerdown',event=>{if(event.pointerType!=='touch')settle(event)},{passive:true});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)finishAll()});
 doc.addEventListener('vimo:motion-state',()=>{if(!doc.documentElement?.hasAttribute('data-vm-active'))finishAll()});
 reduced.addEventListener('change',()=>{if(reduced.matches){finishAll();observer.disconnect()}});
 win.addEventListener('pagehide',()=>{finishAll();observer.disconnect()});
 win.addEventListener('pageshow',e=>{if(e.persisted&&!reduced.matches)for(const el of targets.keys())if(!played.has(el))observer.observe(el)});
 return {finishAll};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountHomeMotion(window,document);
