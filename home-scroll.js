// Homepage only: smooth discrete mouse-wheel impulses without emulating touch scrolling.
export function wheelPixels(delta,mode,viewport){return delta*(mode===1?18:mode===2?viewport:1)}
export function isDiscreteWheel(event){return event.deltaMode!==0||(Math.abs(event.deltaY)>=40&&Number.isInteger(event.deltaY))}
export function glideStep(current,target,elapsed){const dt=Math.max(1,Math.min(48,elapsed));const next=current+(target-current)*(1-Math.exp(-dt/95));return Math.abs(target-next)<.6?target:next}
export function createHomeScroll(win,doc){
 const root=doc.documentElement,body=doc.body;
 if(!body?.matches('body.vimo-home#inicio'))return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),mouse=win.matchMedia('(any-pointer:fine) and (any-hover:hover)');
 let frame=0,target=0,position=0,last=0,expected=null,quiet=0,scrolling=false;
 const maxY=()=>Math.max(0,(doc.scrollingElement||root).scrollHeight-root.clientHeight);
 const clamp=(n,max)=>Math.min(max,Math.max(0,n));
 function stop(){if(frame)win.cancelAnimationFrame(frame);frame=0;last=0;expected=null;target=position=win.scrollY}
 function markScroll(){if(!scrolling){scrolling=true;root.setAttribute('data-home-scrolling','')}win.clearTimeout(quiet);quiet=win.setTimeout(()=>{scrolling=false;root.removeAttribute('data-home-scrolling')},150)}
 function tick(now){
  frame=0;if(reduced.matches||!mouse.matches||doc.hidden){stop();return}
  target=clamp(target,maxY());
  const dt=last?now-last:16.7;last=now;
  position=glideStep(position,target,dt);expected=Math.round(position);
  // Real scroll position, no transforms, no virtual container and no CSS smooth-scroll stacking.
  win.scrollTo({top:position,left:win.scrollX,behavior:'instant'});
  if(Math.abs(target-position)>.01)frame=win.requestAnimationFrame(tick);
  else{last=0;target=position=win.scrollY}
 }
 function ignoreTarget(event,dy){
  for(const el of event.composedPath()){
   if(el===body||el===root)break;
   if(el.nodeType!==1)continue;
   if(el.matches('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog,[data-native-scroll],.showcase-stage'))return true;
   const style=win.getComputedStyle(el);
   if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&el.scrollHeight>el.clientHeight+1){
    // Nested scroll containers remain completely native, even at their edges.
    return true;
   }
  }
  return false;
 }
 function wheel(event){
  if(event.defaultPrevented||!event.cancelable||reduced.matches||!mouse.matches||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||
     Math.abs(event.deltaX)>=Math.abs(event.deltaY)||!isDiscreteWheel(event)||ignoreTarget(event,event.deltaY)){stop();return}
  const max=maxY();if(max<=0){stop();return}
  const dy=wheelPixels(event.deltaY,event.deltaMode,root.clientHeight);
  if(!Number.isFinite(dy)||!dy)return;
  if(!frame){position=win.scrollY;target=position;last=0}
  // Reverse immediately and cap accumulated travel to keep the wheel responsive.
  if(Math.sign(target-position)!==Math.sign(dy))target=position;
  const next=clamp(target+dy,max);
  if(Math.abs(next-position)<.6){stop();return}
  event.preventDefault();
  const cap=Math.max(root.clientHeight*1.2,240);
  target=clamp(position+clamp(next-position+cap,cap*2)-cap,max);
  if(!frame)frame=win.requestAnimationFrame(tick);
 }
 function onScroll(){markScroll();if(frame&&expected!==null&&Math.abs(win.scrollY-expected)>2)stop()}
 // Touch, trackpads, scrollbar dragging, keyboard and anchor links keep browser behavior.
 win.addEventListener('wheel',wheel,{passive:false});
 win.addEventListener('scroll',onScroll,{passive:true});
 win.addEventListener('pointerdown',stop,{passive:true});
 win.addEventListener('touchstart',stop,{passive:true});
 win.addEventListener('keydown',stop);
 win.addEventListener('hashchange',stop);
 win.addEventListener('resize',stop,{passive:true});
 reduced.addEventListener('change',stop);mouse.addEventListener('change',stop);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});
 win.addEventListener('pagehide',()=>{stop();win.clearTimeout(quiet);scrolling=false;root.removeAttribute('data-home-scrolling')});
 return {stop};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')createHomeScroll(window,document);
