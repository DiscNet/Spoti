// Motion is decorative only. Do not rotate or distort the axes or measured data.
export function mountDiagnosticMotion(panel,allowed){
 const hero=panel.querySelector('.diag-kinetic'),plane=panel.querySelector('.diag-kinetic-plane');
 const blocks=[...panel.querySelectorAll('.diag-metric,.diag-chart-card,.diag-grid>article')];
 const seen=new WeakSet();let io=null,heroIO=null,xTo=null,yTo=null,running=false;
 const hover=matchMedia('(hover:hover) and (pointer:fine)');
 const enabled=()=>!panel.hidden&&allowed();
 function move(e){if(!running||!enabled()||!hover.matches||!xTo||!yTo)return;const r=hero.getBoundingClientRect();if(!r.width||!r.height)return;xTo((e.clientX-r.left-r.width/2)/r.width*24);yTo((e.clientY-r.top-r.height/2)/r.height*18)}
 function settle(){if(xTo)xTo(0);if(yTo)yTo(0)}
 function suspend(){
  running=false;io?.disconnect();heroIO?.disconnect();io=heroIO=null;panel.dataset.ambient='off';
  const gs=window.gsap;if(gs){gs.killTweensOf([plane,...blocks]);gs.set([plane,...blocks],{clearProps:'transform,opacity'})}
  xTo=yTo=null;
 }
 function sync(){
  if(!enabled()){suspend();return}if(running)return;running=true;
  const gs=window.gsap;
  if(gs&&hover.matches){xTo=gs.quickTo(plane,'x',{duration:.65,ease:'power3.out'});yTo=gs.quickTo(plane,'y',{duration:.65,ease:'power3.out'})}
  if(typeof IntersectionObserver==='function'){
   heroIO=new IntersectionObserver(entries=>{panel.dataset.ambient=entries.some(e=>e.isIntersecting)&&enabled()?'on':'off'},{threshold:.05});heroIO.observe(hero);
   if(gs){io=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting&&!seen.has(e.target)).map(e=>e.target);if(!enabled())return;for(const n of visible){seen.add(n);io.unobserve(n)}if(visible.length)gs.fromTo(visible,{y:18,opacity:.6},{y:0,opacity:1,duration:.48,stagger:{amount:.22},ease:'power3.out',overwrite:'auto',clearProps:'transform,opacity'})},{threshold:.12});blocks.filter(n=>!seen.has(n)).forEach(n=>io.observe(n))}
  }else panel.dataset.ambient='on';
 }
 hero.addEventListener('pointermove',move,{passive:true});hero.addEventListener('pointerleave',settle,{passive:true});
 return {sync,suspend};
}
