// The existing home controller owns wheel and touch. CSS pins the stage
// through orientation changes. ScrollTrigger drives only the animation.
import {follow, motionAt, softenPin, createWaves} from './home-audio-motion.js?v=2';

export function landing(stage, object, slot) {
  return {
    x:slot.offsetLeft + slot.offsetWidth/2 - stage.clientWidth/2,
    y:slot.offsetTop + slot.offsetHeight/2 - stage.clientHeight/2,
    scale:slot.offsetWidth / object.offsetWidth
  };
}

export function mountAudioSection(track, win=window) {
  const {gsap,ScrollTrigger}=win;
  if (!track || !gsap || !ScrollTrigger || !win.IntersectionObserver) return;
  const doc=track.ownerDocument;
  const stage=track.querySelector('.audio-stage');
  const object=stage.querySelector('.audio-object');
  const slot=stage.querySelector('.audio-dock');
  const poster=object.querySelector('img');
  const canvas=object.querySelector('canvas');
  const frames=object.querySelector('.audio-frames');
  const pause=doc.querySelector('.home-fluted-toggle');
  const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  const state={position:0,velocity:0};
  let motion=motionAt(0), waves, height, span, tickTime=0, previousY;
  let active=false, slowFrames=0, limit=720;
  let measured=false;
  let edgeLayers=[];
  let trigger, view, target, resolution, orbit, loading=false, visible=false;
  let last=-1, frame=-1, lost=false, context;
  gsap.registerPlugin(ScrollTrigger);

  function paint() {
    if (!visible || !trigger || doc.hidden) return;
    const turns=motion.turns;
    if (last===turns) return;
    if (view && !lost) {
      view.draw(turns,resolution);
    } else if (orbit?.naturalWidth) {
      const cell=63*turns/1.5;
      const index=Math.floor(cell);
      frames.style.setProperty('--mix',cell-index);
      if (index===frame) {last=turns;return;}
      frame=index;
      const at=i=>(i%8)*100/7+'% '+Math.floor(i/8)*100/7+'%';
      frames.style.backgroundPosition=at(index);
      frames.style.setProperty('--next',at(Math.min(63,index+1)));
    } else return;
    last=turns;
    poster.hidden=true;
    canvas.hidden=!view || lost;
    frames.hidden=!canvas.hidden;
  }

  function fallback() {
    // Each cell is a different view of the same mesh. Only fetch this atlas
    // if the browser cannot provide a working graphics context.
    if (orbit) return;
    const image=orbit=new win.Image();
    image.onload=()=>{
      if (!trigger || orbit!==image || (view && !lost)) return;
      frames.style.setProperty('--orbit','url("'+image.src+'")');
      last=frame=-1;
      paint();
    };
    orbit.src='/assets/audio/headphones-orbit.webp';
  }

  async function load() {
    if (view || loading || orbit || !trigger || !visible || doc.hidden || lost) return;
    loading=true;
    try {
      // Don't download Three on browsers that need the fallback.
      const options={alpha:true,antialias:false,powerPreference:'low-power'};
      context ??= canvas.getContext('webgl2',options) ||
        canvas.getContext('webgl',options);
      if (!context || (!context.texImage3D && !context.getExtension('OES_standard_derivatives'))) {
        fallback();
        return;
      }
      const {makeHeadphoneView}=await import('./home-headphones-model.js?v=1');
      if (!trigger || !visible || lost || doc.hidden) return;
      view=makeHeadphoneView(canvas,context);
      paint();
    } catch {
      if (trigger) fallback();
    } finally {
      loading=false;
    }
  }

  function positionAt(y) {
    // Map entry to screen height so short landscape screens also get a fade.
    return y<0 ? .58*Math.max(-1,y/height) : Math.min(1,y/span);
  }
  function tick() {
    if (!trigger || !active || doc.hidden) return;
    const now=win.performance.now();
    const dt=Math.min(.05,(now-tickTime)/1000);
    tickTime=now;
    const y=win.scrollY-trigger.start;
    if (y!==previousY) {
      // Round the sticky velocity corners on visual children only.
      // Native sticky geometry stays untouched; no scroll feedback or layout reads.
      const radius=Math.min(height*.26,span*.28);
      // Ease only outside the pinned interval: no rebound inside it.
      const distance=y<0 ? -y : y>span ? y-span : 0;
      const t=Math.min(1,distance/Math.max(1,radius));
      const correction=radius*(2*t*t-t*t*t-t);
      const drift=y<0 ? correction : y>span ? -correction : 0;
      for (const layer of edgeLayers) layer.style.translate='0 '+drift+'px';
      const exit=Math.max(0, Math.min(1,(y-span)/height));
      stage.style.opacity=1-exit*exit*(3-2*exit);
      previousY=y;
    }
    const goal=positionAt(y);
    // Lower the GPU workload only after sustained missed frames during a spin.
    // Keep the same resolution afterwards to avoid switching back and forth.
    if (view && !lost && Math.abs(state.velocity)>.08 && resolution>560) {
      slowFrames=dt>.033 ? slowFrames+1 : Math.max(0,slowFrames-1);
      if (slowFrames>=6) {
        limit=resolution=Math.max(560,Math.round(resolution*.76));
        slowFrames=0;
        last=-1;
      }
    }
    const old=state.position;
    // Keep the spring's smooth response but prohibit motion away from
    // the current scroll target and overshooting it.
    if ((goal-old)*state.velocity<0) state.velocity=0;
    follow(state,goal,dt);
    const bounded=Math.max(Math.min(old,goal),Math.min(Math.max(old,goal),state.position));
    if (bounded!==state.position || bounded===goal) state.velocity=0;
    state.position=bounded;
    if (old!==state.position) update();
    waves?.draw(motion,state.velocity,Math.min(.1,dt),old!==state.position);
  }
  function update() {
    motion=motionAt(state.position);
    const {dock:d,enter,reveal}=motion;
    const css=stage.style;
    css.setProperty('--x',target.x*d+'px');
    css.setProperty('--y',target.y*d+'px');
    css.setProperty('--scale',(.79+.21*enter)*(1+(target.scale-1)*d));
    css.setProperty('--enter',enter);
    css.setProperty('--reveal',reveal);
    css.setProperty('--links',Math.max(0,(reveal-.16)/.84));
    track.toggleAttribute('data-links',reveal>.68);
    paint();
  }
  function measure(instance) {
    height=stage.clientHeight;
    span=Math.max(1,track.offsetHeight-height);
    target=landing(stage,object,slot);
    resolution=Math.max(1,Math.min(limit,Math.round(object.offsetWidth*Math.min(1,win.devicePixelRatio||1))));
    if (!measured) {
      state.position=positionAt(win.scrollY-instance.start);
      state.velocity=0;
      measured=true;
    }
    waves?.resize();
    previousY=undefined;
    last=-1;
    update();
  }
  function run() {
    gsap.ticker.remove(tick);
    if (!trigger || !active || doc.hidden) return;
    tickTime=win.performance.now();
    tick();
    gsap.ticker.add(tick);
  }
  function resetImage() {
    canvas.hidden=true;
    poster.hidden=false;
    frames.hidden=true;
    frames.style.removeProperty('--orbit');
    frames.style.backgroundPosition='';
    last=frame=-1;
  }
  function stop() {
    gsap.ticker.remove(tick);
    waves?.remove();
    waves=null;
    stage.style.transform='';
    for (const layer of edgeLayers) layer.style.translate='';
    edgeLayers=[];
    stage.style.opacity='';
    trigger?.kill();
    trigger=null;
    measured=false;
    view?.dispose();
    view=null;
    orbit=null;
    lost=false;
    track.removeAttribute('data-spin');
    track.removeAttribute('data-links');
    resetImage();
    for (const name of ['--x','--y','--scale','--enter','--reveal','--links']) stage.style.removeProperty(name);
  }
  function sync() {
    const enabled=!reduced.matches && pause?.dataset.paused!=='true' &&
      doc.documentElement.dataset.motion!=='paused';
    if (!enabled) { if (trigger) stop(); return; }
    if (trigger) return;

    track.setAttribute('data-spin','');
    edgeLayers=[object,stage.querySelector('.audio-copy'),stage.querySelector('.audio-wave')].filter(Boolean);
    waves=createWaves(stage.querySelector('.audio-wave'),win);
    trigger=ScrollTrigger.create({
      trigger:track,
      // Read both coordinates in the same frame. While the page is moving,
      // a cached scroll offset can put the pin on top of the previous section.
      start:()=>Math.round(track.getBoundingClientRect().top+win.scrollY),
      end:()=>'+='+Math.max(1,track.offsetHeight-stage.offsetHeight),
      onRefresh:measure
    });
    trigger.refresh();
    run();
    load();
  }
  const intersection = new win.IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) { load(); paint(); }
  },{rootMargin:'260px 0px'});
  intersection.observe(track);
  const viewport=new win.IntersectionObserver(([entry])=>{
    active=entry.isIntersecting && entry.intersectionRatio>0;
    if (!active && trigger) {
      state.position=positionAt(win.scrollY-trigger.start);
      state.velocity=0;
      update();
    }
    run();
  },{threshold:[0,.001]});
  viewport.observe(track);
  const observer=new win.MutationObserver(sync);
  if (pause) observer.observe(pause,{attributes:true,attributeFilter:['data-paused']});
  observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-motion']});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if (!trigger) return;
    lost=true;
    resetImage();
    fallback();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;
    orbit=null;
    resetImage();
    // Three restores its GPU resources during this same event.
    win.requestAnimationFrame(()=>{load();paint()});
  });
  doc.addEventListener('visibilitychange',()=>{run();if (!doc.hidden) { load(); paint(); }});
  reduced.addEventListener('change',sync);
  win.addEventListener('pagehide',stop);
  win.addEventListener('pageshow',sync);
  sync();
}
if (typeof document!=='undefined') mountAudioSection(document.querySelector('.audio-scroll'));
