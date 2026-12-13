import { safeCover } from '../music-core.js?v=2';

// Studio render + independent projected parts. No WebGL context is needed on
// touch devices, and the audio element is owned exclusively by the players.
function startTurntable() {
  const gsap = window.gsap;
  const art = document.querySelector('#panel-spotify .art');
  if (!gsap || !art) return;
  const deck = art.querySelector('.deck');
  const arm = art.querySelector('.tonearm');
  const platter = art.querySelector('.platter');
  const label = art.querySelector('.sleeve');
  const surface = art.querySelector('.record-surface');
  const player = document.getElementById('player');
  const cover = document.getElementById('deck-track-cover');
  const result = document.getElementById('result');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const pose = { x: 0, y: 0, arm: 7 };
  const record = { angle: 0 };
  let visible = false, running = false, introduced = false;
  let speed = 0, target = 0, dragging = null, armTarget = 7;
  let pressing, requestedPressing = false, intro, lastDraw = -Infinity;

  const animate = () => visible && root.dataset.motion === 'playing' && !reduced.matches && !document.hidden;
  const playing = () => !player.paused && !player.ended && !player.error;
  function paintTilt() {
    deck.style.transform = 'perspective(1000px) rotateX(' + pose.y + 'deg) rotateY(' + pose.x + 'deg)';
  }
  function paintArm() {
    // First rotate the arm about its own bearing, then project onto the plinth.
    arm.style.transform = 'translate(-50%,-25%) scaleY(.778) rotate(' + (pose.arm - 12) + 'deg)';
  }
  function paintRecord() {
    const angle = record.angle % 360;
    label.style.transform = 'rotate(' + angle + 'deg)';
    surface.style.transform = 'rotate(' + angle + 'deg)';
    if (pressing && gsap.ticker.time - lastDraw >= 1 / 24) {
      pressing.draw(angle * Math.PI / 180, pose.x * .055);
      lastDraw = gsap.ticker.time;
    }
  }
  async function loadPressing() {
    if (requestedPressing || !fine.matches || navigator.connection?.saveData ||
        matchMedia('(max-width: 760px), (pointer: coarse)').matches) return;
    requestedPressing = true;
    try {
      const { createPressing } = await import('./pressing.js');
      if (animate()) {
        pressing = createPressing(art.querySelector('.vinyl'));
        paintRecord();
      } else requestedPressing = false;
    } catch {
      // The optically lit grooves are already present in the base render.
    }
  }
  function tick(_time, delta) {
    const dt = Math.min(delta, 65) / 1000;
    speed += (target - speed) * (1 - Math.exp(-dt * (target ? 4.2 : 3.2)));
    record.angle = (record.angle + speed * dt) % 360;
    paintRecord();
    if (target === 0 && Math.abs(speed) < .35) stop();
  }
  function stop() {
    if (running) gsap.ticker.remove(tick);
    running = false;
    speed = 0;
  }
  function start() {
    if (running || dragging || !animate()) return;
    gsap.killTweensOf(record);
    running = true;
    gsap.ticker.add(tick);
  }
  function cueArm() {
    const fraction = Number.isFinite(player.duration) && player.duration > 0
      ? Math.min(1, player.currentTime / player.duration) : 0;
    const next = playing() ? 23 + fraction * 20 : root.dataset.track === 'preparing' ? 16 : 7;
    if (!animate()) {
      gsap.killTweensOf(pose, 'arm');
      armTarget = pose.arm = next;
      paintArm();
    } else if (Math.abs(next - armTarget) > .08) {
      armTarget = next;
      gsap.to(pose, { arm: next, duration: .78, ease: 'power2.inOut', overwrite: 'auto', onUpdate: paintArm });
    }
  }
  function sync() {
    const on = playing();
    art.toggleAttribute('data-playing', on);
    cueArm();
    // 33 1/3 rpm in playback. At rest only the initial reveal and touch
    // gestures move the record. The ticker is detached as soon as it stops.
    target = on ? 200 : root.dataset.track === 'preparing' ? 62 : 0;
    if (!animate()) {
      stop();
      dragging = null;
      intro?.progress(1);
      gsap.killTweensOf(record);
      tiltX.tween.pause();
      tiltY.tween.pause();
      pose.x = pose.y = 0;
      paintTilt();
      if (root.dataset.motion !== 'playing' || reduced.matches) {
        record.angle = 0;
        paintRecord();
        gsap.killTweensOf(result);
        gsap.set(result, { clearProps: 'opacity,transform' });
      }
      return;
    }
    if (target > 0) {
      start();
      loadPressing();
    } else if (!introduced && !navigator.connection?.saveData) {
      record.angle = -148;
      gsap.to(record, { angle: 0, duration: 2.55, ease: 'power3.out', onUpdate: paintRecord });
    }
    introduced = true;
  }

  const tiltX = gsap.quickTo(pose, 'x', { duration: .47, ease: 'power2.out', onUpdate: paintTilt });
  const tiltY = gsap.quickTo(pose, 'y', { duration: .47, ease: 'power2.out', onUpdate: paintTilt });
  art.addEventListener('pointermove', event => {
    if (!animate() || !fine.matches || dragging) return;
    const rect = art.getBoundingClientRect();
    tiltX(((event.clientX - rect.left) / rect.width - .5) * 9);
    tiltY((.5 - (event.clientY - rect.top) / rect.height) * 8);
  }, { passive: true });
  art.addEventListener('pointerleave', () => {
    if (animate() && !dragging) { tiltX(0); tiltY(0); }
  });

  // A horizontal flick is purely visual. Pan-y and pinch zoom stay native.
  platter.addEventListener('pointerdown', event => {
    if (!animate() || !event.isPrimary || event.button !== 0) return;
    const width = platter.getBoundingClientRect().width;
    if (!width) return;
    dragging = { id: event.pointerId, x: event.clientX, width, angle: record.angle, time: event.timeStamp, flick: 0 };
    platter.setPointerCapture(event.pointerId);
    gsap.killTweensOf(record);
    stop();
  });
  platter.addEventListener('pointermove', event => {
    if (event.pointerId !== dragging?.id) return;
    const move = (event.clientX - dragging.x) / dragging.width;
    const next = dragging.angle + move * 370;
    const velocity = (next - record.angle) * 1000 / Math.max(8, event.timeStamp - dragging.time);
    dragging.flick = Math.min(670, Math.max(-670, velocity));
    dragging.time = event.timeStamp;
    record.angle = next;
    paintRecord();
    tiltX(Math.max(-4, Math.min(4, move * 8)));
  });
  function release(event) {
    if (event.pointerId !== dragging?.id) return;
    const tap = event.type === 'pointerup' && Math.abs(record.angle - dragging.angle) < 7;
    speed = tap ? 545 : event.timeStamp - dragging.time < 110 && event.type === 'pointerup' ? dragging.flick : 0;
    dragging = null;
    tiltX(0); tiltY(0);
    if (speed || target) start();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) platter.addEventListener(name, release);
  for (const name of ['playing', 'pause', 'ended', 'emptied', 'error']) player.addEventListener(name, sync);
  player.addEventListener('timeupdate', () => { if (animate() && playing()) cueArm(); });
  // The Spotify result already supplies its cover. An imported file can
  // replace that result without a new image, in which case restore the label.
  document.addEventListener('vimo:music-track', () => {
    const track = window.VimoMusic?.current();
    if (track?.kind !== 'local') return;
    const src = safeCover(track.cover);
    if (src && cover.getAttribute('src') === src) return;
    cover.hidden = true;
    if (src) cover.src = src;
    else cover.removeAttribute('src');
  });
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('spoti:motion', sync);
  document.addEventListener('spoti:tool', sync);
  document.addEventListener('spoti:track', () => {
    sync();
    if (root.dataset.track === 'ready' && !document.hidden && !reduced.matches && root.dataset.motion === 'playing') {
      gsap.fromTo(result, { y: 6, opacity: .7 }, { y: 0, opacity: 1, duration: .25, ease: 'power2.out', overwrite: true, clearProps: 'opacity,transform' });
    }
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(art);
  if (!reduced.matches && root.dataset.motion === 'playing' && performance.now() < 1800 && !art.parentElement.hidden) {
    intro = gsap.timeline({ defaults: { ease: 'power2.out', clearProps: 'opacity,transform' } });
    intro.from(art, { y: 11, opacity: .7, duration: .72 }, 0)
      .from('#hero-title span', { y: 8, opacity: .74, duration: .46 }, .06)
      .from(['#panel-spotify .intro', '#form'], { y: 6, opacity: .8, duration: .42, stagger: .07 }, .12)
      .from('.studio-explore', { y: 7, opacity: .72, duration: .44 }, .21);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startTurntable, { once: true });
else startTurntable();
