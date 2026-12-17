// All pointer lights share one pending frame. Only move the small light layer,
// never recalculate a gradient on the card or track a touch while scrolling.
export function mountHomePolish(win, doc) {
 if (!doc.body?.matches('body.vimo-home#inicio')) return;
 const fine = win.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference) and (forced-colors:none)');
 const cards = doc.querySelectorAll('.home-hero-shell,.feature,.download-platform,.showcase-tool-info,.home-end');
 let active, frame = 0, x, y;
 const lights = new Map();
 function clear() {
  if (frame) win.cancelAnimationFrame(frame);
  frame = 0;
  lights.get(active)?.classList.remove('is-on');
  active = null;
 }
 function place() {
  frame = 0;
  const rect = active.getBoundingClientRect();
  const spot = lights.get(active);
  spot.style.transform = 'translate3d(' + (x-rect.left) + 'px,' + (y-rect.top) + 'px,0)';
  spot.classList.add('is-on');
 }
 function track(event) {
  const card = event.currentTarget;
  if (event.pointerType==='touch' || doc.hidden || card.dataset.motion && card.dataset.motion!=='running') return;
  if (active!==card) {clear();active=card}
  x = event.clientX;
  y = event.clientY;
  if (!frame) frame = win.requestAnimationFrame(place);
 }
 function sync() {
  clear();
  for (const card of cards) {
   if (fine.matches && !lights.has(card)) {
    const light = doc.createElement('span');
    light.className = 'home-spot';
    light.setAttribute('aria-hidden','true');
    card.append(light);
    lights.set(card,light);
    card.addEventListener('pointermove',track,{passive:true});
    card.addEventListener('pointerleave',clear);
   } else if (!fine.matches && lights.has(card)) {
    card.removeEventListener('pointermove',track);
    card.removeEventListener('pointerleave',clear);
    lights.get(card).remove();
    lights.delete(card);
   }
  }
 }
 fine.addEventListener('change',sync);
 doc.addEventListener('visibilitychange',clear);
 doc.addEventListener('vimo:theme',clear);
 doc.querySelector('.home-fluted-toggle')?.addEventListener('click',clear);
 win.addEventListener('scroll',clear,{passive:true});
 win.addEventListener('pagehide',clear);
 sync();
}
if (typeof window!=='undefined' && typeof document!=='undefined') mountHomePolish(window,document);
