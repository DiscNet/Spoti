// Spatial interaction and animation lifecycle, independent from telemetry values.
// Analytic critically damped spring: frame-rate-independent, no overshoot.
export function springStep(position,velocity,target,dt,frequency=15){
 const t=Math.max(0,Math.min(.1,dt)),w=Math.max(1,frequency),offset=position-target,k=velocity+w*offset,e=Math.exp(-w*t);
 return {position:target+(offset+k*t)*e,velocity:(velocity-w*k*t)*e};
}
export function pointerAxes(x,y,rect){
 const clamp=v=>Math.max(-1,Math.min(1,v));
 return {x:rect.width>0?clamp((x-rect.left)/rect.width*2-1):0,y:rect.height>0?clamp((y-rect.top)/rect.height*2-1):0};
}
export function mountDiagnosticMotion(panel,allowed){
 const hero=panel.querySelector('.diag-kinetic'),plane=panel.querySelector('.diag-kinetic-plane');
 const blocks=[...panel.querySelectorAll('.diag-metric,.diag-chart-card,.diag-grid>article')];
 const surfaces=[...panel.querySelectorAll('.diag-metric,.diag-chart-card')];
 const hover=matchMedia('(hover:hover) and (pointer:fine)');
 const seen=new WeakSet(),visible=new Set(),lights=new Map();let io=null,heroIO=null,backgroundIO=null,running=false,raf=0,last=0,focused=null,rect=null,heroVisible=false;
 let goal={x:0,y:0},px=0,py=0,vx=0,vy=0,heroTarget=false;
 const enabled=()=>!panel.hidden&&allowed();
 for(const card of surfaces){const light=document.createElement('span');light.className='diag-spotlight';light.setAttribute('aria-hidden','true');card.prepend(light);lights.set(card,light)}
 function clearCard(card){if(!card)return;card.style.removeProperty('rotate');card.style.removeProperty('translate');card.removeAttribute('data-tilting');const light=lights.get(card);if(light){light.style.removeProperty('transform');light.style.removeProperty('opacity')}}
 function reset(){cancelAnimationFrame(raf);raf=0;last=0;clearCard(focused);focused=null;rect=null;goal={x:0,y:0};px=py=vx=vy=0;heroTarget=false;plane.style.removeProperty('transform')}
 function render(t){
  raf=0;if(!running||!enabled()||!hover.matches){reset();return}
  const dt=last?Math.min(.05,(t-last)/1000):1/60;last=t;
  const a=springStep(px,vx,goal.x,dt),b=springStep(py,vy,goal.y,dt);px=a.position;vx=a.velocity;py=b.position;vy=b.velocity;
  if(focused){
   // Individual rotate property composes with GSAP's entrance transform.
   const length=Math.hypot(px,py),axis=length>1e-5?(-py/length)+' '+(px/length)+' 0':'0 1 0';
   focused.style.rotate=axis+' '+(Math.min(1,length)*2.6)+'deg';
   focused.style.translate='0 '+(-Math.min(1,length)*3)+'px';
   const light=lights.get(focused);light.style.transform='translate3d('+px*42+'%,'+py*42+'%,0)';light.style.opacity=String(.55+Math.min(1,length)*.4);
  }else if(heroVisible){plane.style.transform='translate3d('+px*16+'px,'+py*11+'px,0) rotateX('+(-py*8)+'deg) rotateY('+px*12+'deg)'}
  const moving=Math.abs(px-goal.x)+Math.abs(py-goal.y)+Math.abs(vx)+Math.abs(vy)>.001;
  if(moving)raf=requestAnimationFrame(render);
  else if(goal.x===0&&goal.y===0&&!heroTarget){clearCard(focused);focused=null;plane.style.removeProperty('transform');last=0}
 }
 function wake(){if(!raf){last=0;raf=requestAnimationFrame(render)}}
 function target(e,card){
  if(!running||!enabled()||!hover.matches||e.pointerType==='touch')return;
  if(card&&!visible.has(card)&&io)return;
  if(focused!==card||heroTarget!==!card){reset();focused=card;heroTarget=!card;rect=(card||hero).getBoundingClientRect();card?.setAttribute('data-tilting','true')}
  if(!rect)rect=(card||hero).getBoundingClientRect();goal=pointerAxes(e.clientX,e.clientY,rect);wake();
 }
 function settle(card){if(focused!==card)return;heroTarget=false;goal={x:0,y:0};wake()}
 for(const card of surfaces){card.addEventListener('pointermove',e=>target(e,card),{passive:true});card.addEventListener('pointerleave',()=>settle(card),{passive:true})}
 hero.addEventListener('pointermove',e=>target(e,null),{passive:true});hero.addEventListener('pointerleave',()=>settle(null),{passive:true});
 const stopOnScroll=()=>{if(focused||heroTarget)reset()};
 function suspend(){
  running=false;io?.disconnect();heroIO?.disconnect();backgroundIO?.disconnect();io=heroIO=backgroundIO=null;visible.clear();heroVisible=false;panel.dataset.ambient='off';panel.dataset.atmosphere='off';
  reset();const gs=window.gsap;if(gs){gs.killTweensOf([plane,...blocks,panel.querySelector('#diag-build-ring')]);gs.set(blocks,{clearProps:'transform,opacity'});gs.set(panel.querySelector('#diag-build-ring'),{clearProps:'transform'})}
  window.removeEventListener('scroll',stopOnScroll);window.removeEventListener('resize',stopOnScroll);
 }
 function sync(){
  if(!enabled()){suspend();return}if(running)return;running=true;const gs=window.gsap;
  window.addEventListener('scroll',stopOnScroll,{passive:true});window.addEventListener('resize',stopOnScroll,{passive:true});
  if(typeof IntersectionObserver==='function'){
   heroIO=new IntersectionObserver(entries=>{heroVisible=entries.some(e=>e.isIntersecting);panel.dataset.ambient=heroVisible&&enabled()?'on':'off';if(!heroVisible&&heroTarget)reset()},{threshold:.05});heroIO.observe(hero);
   backgroundIO=new IntersectionObserver(entries=>{panel.dataset.atmosphere=entries.some(e=>e.isIntersecting)&&enabled()?'on':'off'},{threshold:0});backgroundIO.observe(panel.querySelector('.diag-heading'));
   io=new IntersectionObserver(entries=>{
    if(!running||!enabled())return;
    for(const e of entries){if(e.isIntersecting)visible.add(e.target);else{visible.delete(e.target);if(focused===e.target)reset()}}
    const entering=entries.filter(e=>e.isIntersecting&&!seen.has(e.target)).map(e=>e.target);
    for(const n of entering)seen.add(n);
    if(gs&&entering.length)gs.fromTo(entering,{x:-8,y:18,scale:.98,opacity:.5},{x:0,y:0,scale:1,opacity:1,duration:.62,stagger:{amount:.28},ease:'back.out(1.06)',overwrite:'auto',clearProps:'transform,opacity'});
   },{threshold:.12});blocks.forEach(n=>io.observe(n));
  }else{heroVisible=true;panel.dataset.ambient='on';panel.dataset.atmosphere='on';blocks.forEach(n=>visible.add(n))}
 }
 function feedback(node){if(enabled()&&window.gsap&&node)window.gsap.fromTo(node,{scale:.985},{scale:1,duration:.45,ease:'back.out(1.25)',overwrite:'auto',clearProps:'transform'})}
 hover.addEventListener('change',reset);
 return {sync,suspend,feedback};
}
