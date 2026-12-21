/* One passive, event-driven depth pass for the whole site. */
(() => {
  'use strict';
  const root = document.documentElement;
  const hero = document.querySelector('.home-hero-shell');
  const pause = document.querySelector('.home-fluted-toggle');
  const diag = document.querySelector('#panel-diagnostics');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const compact = matchMedia('(max-width: 760px)');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const groups = new Map(), visible = new Set();
  const add = (el, host, travel, pointer, speed = 0, cap = 0, wave = false) => {
    if (!host) return;
    if (!groups.has(host)) groups.set(host, []);
    groups.get(host).push({el, travel, pointer, speed, cap, wave, last:''});
    if (!wave) el.setAttribute('data-vp-layer', '');
  };
  // Travel is a fraction of the viewport. Opposing planes cross at the
  // middle of the reading area, while fields and drag targets stay put.
  if (hero) {
    const home = (selector, ...args) => {
      for (const el of document.querySelectorAll(selector)) add(el,hero,...args);
    };
    home('.home-fluted-lights', .085, 28, .70, 250);
    home('.home-eclipse', -.105, -20, .37, 144);
    home('.eclipse-contours', .135, 25);
    home('.home-intro', 0, 0, -.12, 60);
    home('#home-title > span:first-child', -.042, -6);
    home('#home-title > span:last-child', .042, 6);
    for (const el of document.querySelectorAll('.section-heading h2,.showcase-heading h2,.showcase-gallery-heading h2,.home-end h2')) {
      add(el,el.closest('section'),.019,4);
    }
    for (const el of document.querySelectorAll('.showcase-tool figure img')) {
      add(el,el.closest('figure'),.012,5);
    }
  }
  const hosts = [
    '#recursos .section-heading','.home-downloads .section-heading','.showcase-gallery-heading',
    '.home-end','.docs-catalog-heading','.keys-heading','.upload-heading',
    '.auth > .intro','.studio-top','.gate','.community-hero','.conversation-head','.legal-main',
    '.admin-hero','.admin-gate','#panel-spotify','.insta-task','.local-copy',
    '#work-main .lab-heading','#work-main .lg-heading','.diag-heading','.shell > .eyebrow',
    '.workspace-footer','.diag-section-title'
  ];
  for (const host of document.querySelectorAll(hosts.join(','))) {
    const wave = document.createElement('span');
    wave.className = 'vimo-wave';
    wave.setAttribute('aria-hidden','true');
    host.setAttribute('data-wave-host','');
    host.append(wave);
    add(wave, host, .14, 48, 0, 0, true);
  }

  let frame = 0, active = false, dirty = true, width = 1, height = 1;
  let px = 0, targetX = 0;
  const offsets = new Map();
  const allowed = () => !reduced.matches && !document.hidden && pause?.dataset.paused !== 'true' &&
    root.dataset.motion !== 'paused' && root.dataset.devMotion !== 'off' &&
    (!diag || diag.hidden || diag.dataset.motion !== 'off');

  function measure() {
    height = Math.max(1,innerHeight);
    width = Math.min(1600,Math.max(1,innerWidth));
    for (const host of visible) {
      const rect = host.getBoundingClientRect();
      const progress = host === hero ? -rect.top / height :
        (height - 2*rect.top - rect.height) / (height + rect.height);
      offsets.set(host, {
        progress:clamp(progress,host === hero ? 0 : -1,1),
        distance:Math.max(0,-rect.top)
      });
    }
    dirty = false;
  }
  function draw() {
    frame = 0;
    if (!active) return;
    if (dirty) measure();
    px += (targetX-px)*.19;
    if (Math.abs(targetX-px)<.005) px = targetX;
    for (const host of visible) {
      const {progress,distance} = offsets.get(host);
      for (const layer of groups.get(host)) {
        const x = progress*width*layer.travel + px*layer.pointer*(compact.matches ? .4 : 1);
        const cap = layer.cap*(compact.matches ? .58 : 1);
        const y = clamp(distance*layer.speed,-cap,cap);
        const value = x.toFixed(1)+'px'+(layer.wave ? '' : ' '+y.toFixed(1)+'px');
        if (value !== layer.last) {
          layer.el.style.setProperty(layer.wave ? '--wave-x' : '--vp-offset',value);
          layer.last = value;
        }
      }
    }
    if (visible.size && px !== targetX) queue();
  }
  function queue() { if (active && !frame) frame=requestAnimationFrame(draw); }
  function invalidate() { dirty=true; queue(); }
  function resetPointer() { targetX=0; queue(); }
  function sync() {
    active = allowed();
    root.toggleAttribute('data-vp-active',active);
    if (active) return invalidate();
    if (frame) cancelAnimationFrame(frame);
    frame=px=targetX=0;
    for (const layers of groups.values()) for (const layer of layers) {
      layer.last='';
      layer.el.style.removeProperty(layer.wave ? '--wave-x' : '--vp-offset');
    }
  }
  const observer = typeof IntersectionObserver === 'function' && new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    invalidate();
  },{rootMargin:'80px 0px'});
  const resize = typeof ResizeObserver === 'function' && new ResizeObserver(invalidate);
  for (const host of groups.keys()) {
    if (observer) observer.observe(host); else visible.add(host);
    if (resize) resize.observe(host);
  }
  if (resize) resize.observe(document.body);
  document.addEventListener('pointermove', e => {
    if (!active || !fine.matches || e.pointerType==='touch') return;
    targetX=clamp(e.clientX / Math.max(1,innerWidth)*2-1,-1,1);
    queue();
  },{passive:true});
  document.addEventListener('pointerleave',resetPointer,{passive:true});
  window.addEventListener('scroll',invalidate,{passive:true});
  window.addEventListener('resize',invalidate,{passive:true});
  window.addEventListener('pageshow',sync);
  window.addEventListener('pagehide',()=>{
    active=false;
    if (frame) cancelAnimationFrame(frame);
    frame=0;
  });
  for (const event of ['visibilitychange','spoti:motion','spoti:tool','vimo:motion-state']) {
    document.addEventListener(event,sync);
  }
  const state = new MutationObserver(sync);
  for (const el of [root,pause,diag].filter(Boolean)) {
    state.observe(el,{attributes:true,attributeFilter:['data-motion','data-dev-motion','data-paused','hidden']});
  }
  reduced.addEventListener('change',sync);
  compact.addEventListener('change',invalidate);
  fine.addEventListener('change',resetPointer);
  document.fonts?.ready?.then(invalidate);
  sync();
})();
