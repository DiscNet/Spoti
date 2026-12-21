/* Probe a small cross around a fine pointer. This also covers newly rendered
   actions, without measuring a catalog of buttons on every pointer event. */
(() => {
  'use strict';
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const selector = 'button,a[href],summary,[role=button],input[type=submit],input[type=button],.upload-drop,.lab-drop,.local-file-label,.upscale-file-drop,.file-button';
  const blocked = ':disabled,[inert],[hidden],[aria-disabled=true],[aria-busy=true]';
  const radius = 26;
  const offsets = [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]];
  let frame = 0, current, pressed, x, y;
  function clear() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pressed?.removeAttribute('data-vimo-pressed');
    pressed = null;
    if (!current) return;
    current.removeAttribute('data-vimo-near');
    current.style.removeProperty('--near-strength');
    current = null;
  }
  function draw() {
    frame = 0;
    let next, distance = radius;
    for (const [dx,dy] of offsets) {
      const el = document.elementFromPoint(x+dx,y+dy)?.closest(selector);
      if (!el || el === next || el.closest(blocked)) continue;
      const r = el.getBoundingClientRect();
      const gap = Math.hypot(Math.max(r.left-x,0,x-r.right), Math.max(r.top-y,0,y-r.bottom));
      if (gap < distance) { distance = gap; next = el; }
      if (!distance) break;
    }
    if (next !== current) {
      clear();
      current = next;
      current?.setAttribute('data-vimo-near','');
    }
    if (current) current.style.setProperty('--near-strength',(1-distance/radius).toFixed(2));
  }
  // Contact has no hover phase. Respond before click, without capturing
  // the pointer or delaying a native scroll, long press or navigation.
  document.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    clear();
    const button = event.target.closest?.(selector);
    if (!button || button.closest(blocked)) return;
    pressed = button;
    pressed.setAttribute('data-vimo-pressed','');
  },{passive:true,capture:true});
  document.addEventListener('pointerup', () => {
    if (pressed) clear();
  },{passive:true,capture:true});
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !fine.matches || event.buttons) return clear();
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(draw);
  }, {passive:true});
  document.addEventListener('scroll',clear,{capture:true,passive:true});
  for (const name of ['visibilitychange','pointerleave','pointercancel','keydown','spoti:tool']) {
    document.addEventListener(name,clear);
  }
  for (const name of ['pagehide','resize','blur']) window.addEventListener(name,clear);
  fine.addEventListener('change',clear);
})();
