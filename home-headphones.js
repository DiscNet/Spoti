// The existing home controller owns wheel and touch. CSS pins the stage
// through orientation changes. ScrollTrigger drives only the animation.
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
  const state={spin:0,dock:0};
  let tl, view, target, resolution, orbit, loading=false, visible=false;
  let last=-1, frame=-1, lost=false, context;
  gsap.registerPlugin(ScrollTrigger);

  function paint() {
    if (!visible || !tl || doc.hidden) return;
    const turns=state.spin+.5*state.dock;
    if (last===turns) return;
    if (view && !lost) {
      view.draw(turns,resolution);
    } else if (orbit?.naturalWidth) {
      const index=Math.round(63*turns/1.5);
      if (index===frame) return;
      frame=index;
      frames.style.backgroundPosition=(index%8)*100/7+'% '+Math.floor(index/8)*100/7+'%';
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
      if (!tl || orbit!==image || (view && !lost)) return;
      frames.style.backgroundImage='url("'+image.src+'")';
      last=frame=-1;
      paint();
    };
    orbit.src='/assets/audio/headphones-orbit.webp';
  }

  async function load() {
    if (view || loading || orbit || !tl || !visible || doc.hidden || lost) return;
    loading=true;
    try {
      // Don't download Three on browsers that need the fallback.
      const options={alpha:true,antialias:true,powerPreference:'low-power'};
      context ??= canvas.getContext('webgl2',options) ||
        canvas.getContext('webgl',options);
      if (!context || (!context.texImage3D && !context.getExtension('OES_standard_derivatives'))) {
        fallback();
        return;
      }
      const {makeHeadphoneView}=await import('./home-headphones-model.js?v=1');
      if (!tl || !visible || lost || doc.hidden) return;
      view=makeHeadphoneView(canvas,context);
      paint();
    } catch {
      if (tl) fallback();
    } finally {
      loading=false;
    }
  }

  function update() {
    const d=state.dock;
    const css=stage.style;
    css.setProperty('--x',target.x*d+'px');
    css.setProperty('--y',target.y*d+'px');
    css.setProperty('--scale',1+(target.scale-1)*d);
    css.setProperty('--drift',((state.spin+d)*5-6)+'%');
    const reveal=Math.min(1,Math.max(0,(d-.33)*1.65));
    css.setProperty('--reveal',reveal);
    track.toggleAttribute('data-links',reveal>.68);
    paint();
  }

  function measure() {
    target=landing(stage,object,slot);
    resolution=Math.max(1,Math.min(1080,Math.round(object.offsetWidth*Math.min(1.6,win.devicePixelRatio||1))));
    last=-1;
    update();
  }
  function resetImage() {
    canvas.hidden=true;
    poster.hidden=false;
    frames.hidden=true;
    frames.style.backgroundImage='';
    frames.style.backgroundPosition='';
    last=frame=-1;
  }
  function stop() {
    tl?.scrollTrigger?.kill();
    tl?.kill();
    tl=null;
    view?.dispose();
    view=null;
    orbit=null;
    lost=false;
    track.removeAttribute('data-spin');
    track.removeAttribute('data-links');
    resetImage();
    for (const name of ['--x','--y','--scale','--drift','--reveal']) stage.style.removeProperty(name);
  }
  function sync() {
    const enabled=!reduced.matches && pause?.dataset.paused!=='true' &&
      doc.documentElement.dataset.motion!=='paused';
    if (!enabled) { if (tl) stop(); return; }
    if (tl) return;
    state.spin=state.dock=0;
    track.setAttribute('data-spin','');
    measure();
    tl=gsap.timeline({onUpdate:update,scrollTrigger:{
      trigger:track,
      // Read both coordinates in the same frame. While the page is moving,
      // a cached scroll offset can put the pin on top of the previous section.
      start:()=>Math.round(track.getBoundingClientRect().top+win.scrollY),
      end:()=>'+='+Math.max(1,track.offsetHeight-stage.offsetHeight),
      scrub:.32, onRefresh:measure
    }});
    tl.to(state,{spin:1,duration:.65,ease:'none'})
      .to(state,{dock:1,duration:.35,ease:'power2.inOut'});
    tl.scrollTrigger.refresh();
    load();
  }
  const intersection = new win.IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) { load(); paint(); }
  },{rootMargin:'260px 0px'});
  intersection.observe(track);
  const observer=new win.MutationObserver(sync);
  if (pause) observer.observe(pause,{attributes:true,attributeFilter:['data-paused']});
  observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-motion']});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if (!tl) return;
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
  doc.addEventListener('visibilitychange',()=>{if (!doc.hidden) { load(); paint(); }});
  reduced.addEventListener('change',sync);
  win.addEventListener('pagehide',stop);
  win.addEventListener('pageshow',sync);
  sync();
}
if (typeof document!=='undefined') mountAudioSection(document.querySelector('.audio-scroll'));
