function startTurntable() {
  const gsap = window.gsap;
  if (!gsap) return;
  const art = document.querySelector('.art');
  const deck = art.querySelector('.deck');
  const arm = art.querySelector('.tonearm');
  const label = art.querySelector('.sleeve');
  const poster = art.querySelector('.record-surface');
  const player = document.getElementById('player');
  const result = document.getElementById('result');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const root = document.documentElement;
  const pose = {tiltX: 0, tiltY: 0, arm: 10};
  let pressing;
  let requestedPressing = false;
  let visible = false;
  let running = false;
  let angle = 0;
  let degreesPerSecond = 0;
  let intro;
  let lastDraw=-Infinity;

  function motionEnabled() {
    return root.dataset.motion === 'playing' && !document.hidden;
  }
  function paintTilt() {
    deck.style.transform = `rotateX(${18 + pose.tiltY}deg) rotateY(${-12 + pose.tiltX}deg) rotateZ(-10deg)`;
    pressing?.draw(angle * Math.PI / 180,pose.tiltX * .055);
  }
  function paintArm() {
    arm.style.transform = `translateX(-50%) rotate(${pose.arm}deg)`;
  }
  function turn(time, delta) {
    angle = (angle + degreesPerSecond * Math.min(delta,65) / 1000) % 360;
    label.style.transform = `rotate(${angle}deg)`;
    if (pressing) {if(time-lastDraw>=1/30){pressing.draw(angle * Math.PI / 180,pose.tiltX * .055);lastDraw=time;}}
    else poster.style.transform = `rotate(${angle}deg)`;
  }
  async function loadPressing() {
    if (requestedPressing || navigator.connection?.saveData || matchMedia('(max-width: 720px), (pointer: coarse)').matches) return;
    requestedPressing = true;
    try {
      const {createPressing} = await import('./pressing.js');
      pressing = createPressing(art.querySelector('.vinyl'));
      pressing?.draw(angle * Math.PI / 180,pose.tiltX * .055);
    } catch {
      // The CSS pressing also works without a graphics context.
    }
  }
  function sync() {
    const moving = visible && motionEnabled();
    const preparing = root.dataset.track === 'preparing';
    const playing = !player.paused && !player.ended && !result.hidden;
    const armAngle = playing ? 31 : preparing ? 22 : root.dataset.track === 'ready' ? 17 : 10;
    gsap.to(pose,{arm: armAngle, duration: moving ? .52 : 0, ease: 'power2.out', overwrite: 'auto', onUpdate: paintArm});
    degreesPerSecond = playing ? 60 : preparing ? 30 : 0;
    const shouldSpin = moving && degreesPerSecond > 0;
    if (shouldSpin !== running) {
      if (shouldSpin) gsap.ticker.add(turn);
      else gsap.ticker.remove(turn);
      running = shouldSpin;
    }
    if (!motionEnabled()) {
      intro?.progress(1);
      gsap.killTweensOf(result);
      gsap.set(result,{clearProps:'opacity,transform'});
      gsap.killTweensOf(pose,'tiltX,tiltY');
      pose.tiltX = pose.tiltY = 0;
      paintTilt();
    }
    if (moving && (playing || preparing)) loadPressing();
  }
  const stageObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  stageObserver.observe(art);
  const tiltX = gsap.quickTo(pose,'tiltX',{duration: .44,ease: 'power2.out',onUpdate: paintTilt});
  const tiltY = gsap.quickTo(pose,'tiltY',{duration: .44,ease: 'power2.out',onUpdate: paintTilt});
  art.addEventListener('pointermove', event => {
    if (!motionEnabled() || !finePointer.matches) return;
    loadPressing();
    const rect = art.getBoundingClientRect();
    tiltX(((event.clientX - rect.left) / rect.width - .5) * 7);
    tiltY((.5 - (event.clientY - rect.top) / rect.height) * 6);
  });
  art.addEventListener('pointerleave', () => {
    if (motionEnabled()) { tiltX(0); tiltY(0); }
  });
  for (const event of ['playing','pause','ended','emptied','error']) player.addEventListener(event,sync);
  document.addEventListener('spoti:motion',sync);
  document.addEventListener('spoti:track', () => {
    sync();
    if (root.dataset.track === 'ready' && motionEnabled()) {
      gsap.fromTo(result,{y: 6,opacity: .7},{y: 0,opacity: 1,duration: .25,ease: 'power2.out',overwrite: true,clearProps:'opacity,transform'});
    }
  });
  if (motionEnabled() && performance.now() < 1500) {
    intro = gsap.timeline({defaults: {ease: 'power2.out',clearProps: 'opacity,transform'}});
    intro.from(['#hero-title span','#hero-title em'],{y: 13,opacity: .7,duration: .55,stagger: .075},0)
      .from(['.intro','#form'],{y: 8,opacity: .78,duration: .42,stagger: .07},.16)
      .from(art,{y: 12,opacity: .78,duration: .72},.08)
      .from('.studio-explore',{y:7,opacity:.7,duration:.44},.24);
  }
}
// The form and player have already initialized independently of the illustration.
if (document.readyState === 'complete') startTurntable();
else document.addEventListener('DOMContentLoaded',startTurntable,{once:true});
