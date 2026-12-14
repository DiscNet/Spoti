// Homepage only: real document scrolling with distinct mouse, touch drag and kinetic release curves.
export function wheelPixels(delta,mode,viewport){return delta*(mode===1?18:mode===2?viewport:1)}
export function isDiscreteWheel(event){return event.deltaMode!==0||(Math.abs(event.deltaY)>=40&&Number.isInteger(event.deltaY))}
export function glideStep(current,target,elapsed,tau=95){const dt=Math.max(1,Math.min(48,elapsed));const next=current+(target-current)*(1-Math.exp(-dt/tau));return Math.abs(target-next)<.6?target:next}
export function touchVelocity(previous,delta,elapsed){const dt=Math.max(8,Math.min(80,elapsed));const sample=Math.max(-4,Math.min(4,delta/dt));return Math.sign(sample)!==Math.sign(previous)?sample:previous*.3+sample*.7}
export function touchTravel(velocity,idle,viewport){const v=velocity*Math.exp(-Math.max(0,idle)/70);const limit=viewport*2.2;return Math.max(-limit,Math.min(limit,v*310))}
export function createHomeScroll(win,doc){
 const root=doc.documentElement,body=doc.body;
 if(!body?.matches('body.vimo-home#inicio'))return;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),mouse=win.matchMedia('(any-pointer:fine) and (any-hover:hover)');
 let frame=0,target=0,position=0,last=0,expected=null,quiet=0,scrolling=false,mode='wheel',gesture=null;
 let width=root.clientWidth;
 const maxY=()=>Math.max(0,(doc.scrollingElement||root).scrollHeight-root.clientHeight);
 const clamp=(n,max)=>Math.min(max,Math.max(0,n));
 function stop(){if(frame)win.cancelAnimationFrame(frame);frame=0;last=0;expected=null;target=position=win.scrollY;gesture=null;mode='wheel'}
 function markScroll(){if(!scrolling){scrolling=true;root.setAttribute('data-home-scrolling','')}win.clearTimeout(quiet);quiet=win.setTimeout(()=>{scrolling=false;root.removeAttribute('data-home-scrolling')},150)}
 function tick(now){
  frame=0;if(reduced.matches||(mode==='wheel'&&!mouse.matches)||doc.hidden){stop();return}
  target=clamp(target,maxY());
  const dt=last?now-last:16.7;last=now;
  position=glideStep(position,target,dt,mode==='drag'?34:mode==='fling'?210:95);expected=Math.round(position);
  // Real scroll position, no transforms, no virtual container and no CSS smooth-scroll stacking.
  win.scrollTo({top:position,left:win.scrollX,behavior:'instant'});
  if(Math.abs(target-position)>.01)frame=win.requestAnimationFrame(tick);
  else{last=0;target=position=win.scrollY;if(mode==='fling')mode='wheel'}
 }
 function ignoreTarget(event){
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
     Math.abs(event.deltaX)>=Math.abs(event.deltaY)||!isDiscreteWheel(event)||ignoreTarget(event)){stop();return}
  const max=maxY();if(max<=0){stop();return}
  const dy=wheelPixels(event.deltaY,event.deltaMode,root.clientHeight);
  if(!Number.isFinite(dy)||!dy)return;
  if(mode!=='wheel')stop();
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
 function queue(){if(!frame)frame=win.requestAnimationFrame(tick)}
 function startTouch(event){
  stop();
  if(reduced.matches||doc.hidden||event.touches?.length!==1||ignoreTarget(event))return;
  const t=event.touches[0];
  gesture={id:t.identifier,x:t.clientX,y:t.clientY,prev:t.clientY,time:event.timeStamp,velocity:0,axis:null};
 }
 function moveTouch(event){
  if(!gesture)return;
  if(reduced.matches||event.touches.length!==1||!event.cancelable||event.defaultPrevented){stop();return}
  const t=event.touches[0],g=gesture;if(t.identifier!==g.id){stop();return}
  const dx=t.clientX-g.x,dy=t.clientY-g.y;
  // Lock only a clearly vertical gesture. Horizontal sliders, pinch zoom,
  // taps and native nested scrollers are not taken over.
  if(g.axis===null){
   if(Math.abs(dx)>Math.abs(dy)*1.15&&Math.abs(dx)>4){stop();return}
   if(Math.abs(dy)<2||Math.abs(dy)<Math.abs(dx))return;
   g.axis='vertical';mode='drag';position=target=win.scrollY;last=0;
  }
  event.preventDefault();
  const delta=g.prev-t.clientY,elapsed=event.timeStamp-g.time;
  if(delta)g.velocity=touchVelocity(g.velocity,delta,elapsed);
  else if(elapsed>0)g.velocity*=Math.exp(-elapsed/70);
  g.prev=t.clientY;g.time=event.timeStamp;
  target=clamp(target+delta,maxY());markScroll();queue();
 }
 function endTouch(event){
  if(!gesture)return;
  const g=gesture;
  if(event.touches.length!==0||g.axis!=='vertical'){stop();return}
  gesture=null;mode='fling';last=0;
  target=clamp(target+touchTravel(g.velocity,event.timeStamp-g.time,root.clientHeight),maxY());
  queue();
 }
 function onScroll(){markScroll();if((frame||gesture)&&expected!==null&&Math.abs(win.scrollY-expected)>3)stop()}
 // Only vertical single-finger drags on the page itself are enhanced. Trackpads, keyboard, scrollbars and pinch keep browser behavior.
 win.addEventListener('wheel',wheel,{passive:false});
 win.addEventListener('scroll',onScroll,{passive:true});
 win.addEventListener('pointerdown',event=>{if(event.pointerType!=='touch')stop()},{passive:true});
 win.addEventListener('touchstart',startTouch,{passive:true});
 win.addEventListener('touchmove',moveTouch,{passive:false});
 win.addEventListener('touchend',endTouch,{passive:true});
 win.addEventListener('touchcancel',stop,{passive:true});
 win.addEventListener('keydown',stop);
 win.addEventListener('hashchange',stop);
 win.addEventListener('resize',()=>{if(root.clientWidth!==width||mode==='wheel')stop();width=root.clientWidth},{passive:true});
 reduced.addEventListener('change',stop);mouse.addEventListener('change',stop);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});
 win.addEventListener('pagehide',()=>{stop();win.clearTimeout(quiet);scrolling=false;root.removeAttribute('data-home-scrolling')});
 return {stop};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')createHomeScroll(window,document);
