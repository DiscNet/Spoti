/* VimoBR: independent depth layers, tied to actual scroll (never intercept gestures). */
(() => {
  'use strict';
  const root = document.documentElement;
  const hero = document.querySelector('.home-hero-shell');
  if (!hero) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const compact = matchMedia('(max-width: 760px)');
  const pause = hero.querySelector('.home-fluted-toggle') || document.querySelector('.home-fluted-toggle');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const layers = [];
  const add = (selector, anchor, speed, cap, pointer = 0) => {
    for (const el of document.querySelectorAll(selector)) {
      const section = anchor === 'hero' ? hero : el.closest(anchor);
      if (section) layers.push({el, section, hero: anchor === 'hero', speed, cap, pointer, last: ''});
    }
  };
  // Background drifts slowly, the eclipse occupies an intermediate plane and the copy recedes.
  add('.home-fluted-lights', 'hero', .70, 250, 19);
  add('.home-eclipse', 'hero', .37, 144, 9);
  add('.home-intro', 'hero', -.12, 60);
  // Do not move cards, buttons or comparison-slider images independently.
  add('.section-heading h2,.showcase-heading h2,.showcase-gallery-heading h2', 'section', .18, 30);
  add('.feature-glyph,.download-platform-mark', 'section', -.12, 12);
  const sections = new Map(layers.map(layer => [layer.section, {top:0, height:0}]));
  let frame = 0, dirty = true, viewport = 1, px = 0, py = 0, targetX = 0, targetY = 0;
  let active = false;
  const allowed = () => !reduced.matches && !document.hidden && pause?.dataset.paused !== 'true';
  function measure() {
    viewport = Math.max(1, innerHeight);
    const y = window.scrollY;
    for (const [section, bounds] of sections) {
      const r = section.getBoundingClientRect();
      bounds.top = r.top + y; bounds.height = r.height;
    }
    dirty = false;
  }
  function set(layer, x, y) {
    const value = x.toFixed(1) + 'px ' + y.toFixed(1) + 'px';
    if (value !== layer.last) {
      layer.el.style.setProperty('--vp-offset', value);
      layer.last = value;
    }
  }
  function draw() {
    frame = 0;
    if (!active) return;
    if (dirty) measure();
    const y = window.scrollY;
    const scale = compact.matches ? .58 : 1;
    const heroBounds = sections.get(hero);
    const visibleHero = heroBounds && heroBounds.top < y + viewport && heroBounds.top + heroBounds.height > y;
    if (!visibleHero || !fine.matches) targetX = targetY = 0;
    px += (targetX - px) * .19; py += (targetY - py) * .19;
    if (Math.abs(px - targetX) < .006) px = targetX;
    if (Math.abs(py - targetY) < .006) py = targetY;
    for (const layer of layers) {
      const bounds = sections.get(layer.section);
      if (!bounds.height || bounds.top > y + viewport + 50 || bounds.top + bounds.height < y - 50) continue;
      const cap = layer.cap * scale;
      const distance = layer.hero
        ? Math.max(0, y - bounds.top)
        : y + viewport / 2 - (bounds.top + bounds.height / 2);
      const shift = clamp(distance * layer.speed, -cap, cap);
      const pointer = layer.pointer * scale;
      set(layer, layer.hero ? px * pointer : 0, shift + (layer.hero ? py * pointer * .6 : 0));
    }
    if (visibleHero && (px !== targetX || py !== targetY)) queue();
  }
  function queue() { if (active && !frame) frame = requestAnimationFrame(draw); }
  function invalidate() { dirty = true; queue(); }
  function sync() {
    active = allowed();
    root.toggleAttribute('data-vp-active', active);
    if (active) {
      for (const {el} of layers) el.setAttribute('data-vp-layer', '');
      invalidate();
    } else {
      if (frame) cancelAnimationFrame(frame);
      frame = 0; px = py = targetX = targetY = 0;
      for (const layer of layers) {
        layer.last = ''; layer.el.style.removeProperty('--vp-offset');
      }
    }
  }
  hero.addEventListener('pointermove', e => {
    if (!active || !fine.matches || e.pointerType === 'touch') return;
    const r = hero.getBoundingClientRect();
    targetX = clamp((e.clientX - r.left) / Math.max(1, r.width) * 2 - 1, -1, 1);
    targetY = clamp((e.clientY - r.top) / Math.max(1, r.height) * 2 - 1, -1, 1);
    queue();
  }, {passive:true});
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; queue(); }, {passive:true});
  window.addEventListener('scroll', queue, {passive:true});
  window.addEventListener('resize', invalidate, {passive:true});
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', () => { active = false; if (frame) cancelAnimationFrame(frame); frame = 0; });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  compact.addEventListener('change', invalidate);
  fine.addEventListener('change', invalidate);
  if (pause) new MutationObserver(sync).observe(pause, {attributes:true, attributeFilter:['data-paused']});
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(invalidate);
    observer.observe(document.body);
    for (const section of sections.keys()) observer.observe(section);
  }
  document.fonts?.ready?.then(invalidate);
  sync();
})();
