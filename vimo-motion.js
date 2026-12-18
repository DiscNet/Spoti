/* Progressive enhancement: one-shot reveals, one scroll frame, opt-in sound. */
(() => {
  'use strict';
  const root = document.documentElement, body = document.body;
  const home = body.classList.contains('vimo-home');
  const workspace = body.classList.contains('vimo-workspace');
  if (!home && !workspace) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.home-hero-shell');
  const pause = document.querySelector('.home-fluted-toggle');
  const active = () => !reduced.matches && !document.hidden &&
    (home ? pause?.dataset.paused !== 'true' : root.dataset.motion === 'playing');
  const canAnimate = () => active() && typeof Element.prototype.animate === 'function';
  const layers = [
    [hero?.querySelector('.home-fluted-lights'), .2, 58],
    [hero?.querySelector('.home-eclipse'), .5, 42],
    [hero?.querySelector('.home-intro'), 1.2, 24]
  ].filter(([element]) => element);
  let frame = 0, heroStart = 0, heroHeight = 0, heroVisible = true;
  let observer, headings = [], enhanced = false;
  const wipeAnimations = new Map(), played = new WeakSet();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function measure() {
    if (!hero) return;
    const r = hero.getBoundingClientRect();
    heroStart = r.top + window.scrollY; heroHeight = r.height;
    queueDepth();
  }
  function clearDepth() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const [element] of layers) element.style.removeProperty('--vm-depth');
  }
  function depth() {
    frame = 0;
    if (!active() || !heroVisible) return;
    const distance = clamp(window.scrollY - heroStart, 0, heroHeight);
    for (const [element, speed, cap] of layers) {
      const offset = clamp(distance * (1 - speed), -cap, cap);
      element.style.setProperty('--vm-depth', offset.toFixed(2) + 'px');
    }
  }
  function queueDepth() {
    if (layers.length && !frame && heroVisible && active()) frame = requestAnimationFrame(depth);
  }
  // Preserve emphasis tags, whitespace and line breaks. No duplicated accessible text.
  function split(element) {
    let index = 0;
    function word(content) {
      const outer = document.createElement('span'), inner = document.createElement('span');
      outer.className = 'vm-word'; inner.className = 'vm-word-ink';
      outer.style.setProperty('--vm-index', String(Math.min(index++, 7)));
      inner.append(content); outer.append(inner); return outer;
    }
    function walk(parent) {
      for (const node of [...parent.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          for (const part of node.textContent.split(/(\s+)/)) {
            if (part) fragment.append(/\S/.test(part) ? word(document.createTextNode(part)) : part);
          }
          node.replaceWith(fragment);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.matches('em,strong')) {
            const placeholder = document.createComment('motion-word');
            node.replaceWith(placeholder); placeholder.replaceWith(word(node));
          } else if (!node.matches('br,svg,script,style,a,button,[aria-hidden="true"]')) walk(node);
        }
      }
    }
    walk(element);
    element.dataset.vmSplit = '';
  }
  function reveal(element) {
    if (played.has(element)) return;
    played.add(element); observer?.unobserve(element);
    if (active() && !element.contains(document.activeElement)) element.dataset.vmReveal = '';
  }
  function enhanceHome() {
    if (enhanced || !home || !active() || typeof IntersectionObserver !== 'function') return;
    enhanced = true;
    const title = document.getElementById('home-title'), lead = document.querySelector('.home-lead');
    headings = [...document.querySelectorAll('.section-heading h2,.showcase-heading h2,.showcase-gallery-heading h2,.home-end h2')];
    for (const element of [title, ...headings].filter(Boolean)) split(element);
    root.dataset.vmReady = '';
    if (title) reveal(title);
    if (lead) reveal(lead);
    hero?.querySelector('.home-eclipse')?.setAttribute('data-vm-pull', '');
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) reveal(entry.target);
      }
    }, { rootMargin: '0px 0px 24px 0px', threshold: 0 });
    // Restored-scroll pages must not briefly hide text already on screen.
    for (const element of headings) {
      if (element.getBoundingClientRect().top < innerHeight - 64 && !element.closest('[hidden]')) played.add(element);
      else observer.observe(element);
    }
    measure();
    if (hero) new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting;
      if (heroVisible) queueDepth(); else clearDepth();
    }).observe(hero);
    window.addEventListener('scroll', queueDepth, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    if (hero && typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(hero);
  }
  function stopWipe(panel) {
    const animation = wipeAnimations.get(panel);
    if (animation) { wipeAnimations.delete(panel); animation.cancel(); }
  }
  function wipe(panel) {
    if (!canAnimate() || !panel || panel.hidden || panel.contains(document.activeElement)) return;
    for (const element of wipeAnimations.keys()) stopWipe(element);
    const css = getComputedStyle(root);
    const duration = parseFloat(css.getPropertyValue('--vm-wipe')) || 340;
    const easing = css.getPropertyValue('--vm-ease').trim() || 'ease-out';
    let animation;
    try { animation = panel.animate([
      { clipPath: 'inset(0 7% 0 0 round 9px)', opacity: .72, translate: '4px 0' },
      { clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1, translate: '0 0' }
    ], { duration, easing }); } catch { return; }
    wipeAnimations.set(panel, animation);
    const done = () => { if (wipeAnimations.get(panel) === animation) wipeAnimations.delete(panel); };
    animation.finished.then(done, done);
  }
  // Retain the existing glass traveller (same DOM node) when changing tools.
  // A small brightness pulse and an RGB icon accent mark the cut, never duplicate the lens.
  let marked = [];
  function cut() {
    for (const element of marked) element.classList.remove('vm-match', 'vm-glitch');
    marked = [];
    if (!active()) return;
    for (const nav of document.querySelectorAll('#studio-header .category-tabs,#studio-header .tool-tabs')) {
      const lens = nav.querySelector('.glass-traveller:not([hidden])');
      const icon = nav.querySelector('[aria-selected="true"]:not([hidden]) > svg,[aria-pressed="true"]:not([hidden]) > svg');
      if (lens) { lens.classList.add('vm-match'); marked.push(lens); }
      if (icon) { icon.classList.add('vm-glitch'); marked.push(icon); }
    }
  }
  document.addEventListener('spoti:tool', cut);
  document.addEventListener('focusin', e => {
    const heading = e.target.closest?.('[data-vm-reveal]');
    if (heading) delete heading.dataset.vmReveal;
    for (const panel of wipeAnimations.keys()) if (panel.contains(e.target)) stopWipe(panel);
  });
  function sync() {
    const enabled = active();
    const wasEnabled = root.hasAttribute('data-vm-active');
    root.toggleAttribute('data-vm-active', enabled);
    if (enabled !== wasEnabled) document.dispatchEvent(new Event('vimo:motion-state'));
    if (!enabled) {
      clearDepth();
      for (const el of document.querySelectorAll('[data-vm-reveal],[data-vm-pull]')) {
        el.removeAttribute('data-vm-reveal'); el.removeAttribute('data-vm-pull');
      }
      for (const el of marked) el.classList.remove('vm-match', 'vm-glitch');
      marked = [];
      for (const panel of wipeAnimations.keys()) stopWipe(panel);
    } else {
      enhanceHome(); queueDepth();
    }
  }
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('spoti:motion', sync);
  if (pause) new MutationObserver(sync).observe(pause, { attributes: true, attributeFilter: ['data-paused'] });
  window.addEventListener('pagehide', () => {
    clearDepth(); for (const panel of wipeAnimations.keys()) stopWipe(panel);
  });
  window.addEventListener('pageshow', sync);

  const grain = document.createElement('div');
  grain.className = 'vm-grain'; grain.setAttribute('aria-hidden', 'true'); body.append(grain);

  // Web Audio: no autoplay, external audio, permissions prompt or background loop.
  const Audio = window.AudioContext || window.webkitAudioContext;
  const soundHost = home ? document.querySelector('.home-footer') : document.getElementById('motion')?.parentElement;
  let audio, soundOn = false;
  if (Audio && soundHost) {
    const button = document.createElement('button');
    button.className = 'vm-sound'; button.type = 'button';
    button.setAttribute('aria-label', 'Som da interface');
    const update = () => {
      button.setAttribute('aria-pressed', String(soundOn));
      button.textContent = soundOn ? 'Som ligado' : 'Som desligado';
    };
    function tone(kind) {
      if (!soundOn || !audio || audio.state !== 'running' || document.hidden) return;
      const now = audio.currentTime, navigation = kind === 'navigation';
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(navigation ? 530 : 740, now);
      oscillator.frequency.exponentialRampToValueAtTime(navigation ? 690 : 490, now + .065);
      gain.gain.setValueAtTime(.001, now);
      gain.gain.exponentialRampToValueAtTime(.026, now + .012);
      gain.gain.exponentialRampToValueAtTime(.001, now + .09);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(now); oscillator.stop(now + .10);
    }
    button.addEventListener('click', async () => {
      soundOn = !soundOn; update();
      if (!soundOn) { if (audio) await audio.suspend().catch(() => {}); return; }
      try { audio ||= new Audio(); await audio.resume(); tone('click'); }
      catch { soundOn = false; update(); }
    });
    document.addEventListener('click', e => {
      if (!soundOn || !e.isTrusted) return;
      const target = e.target.closest?.('.home-primary,.home-link,.category-tab,.tool-tab');
      if (target && !target.disabled) tone('navigation');
    }, { passive: true });
    update(); soundHost.append(button);
  }

  window.VimoMotion = Object.freeze({ wipe, stopWipe, active });
  sync();
})();
