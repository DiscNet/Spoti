// Ambient effect only. No requestAnimationFrame loop, layout reads or runtime filters.
(() => {
 const hero=document.querySelector('.home-hero-shell'),button=hero?.querySelector('.home-fluted-toggle');
 if(!hero||!button)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const highContrast=matchMedia('(prefers-contrast: more), (forced-colors: active)');
 let visible=true,paused=false,started=false;
 function sync(){
  const enabled=document.documentElement.dataset.vimoTheme!=='light'&&!reduced.matches&&!highContrast.matches;
  button.hidden=!enabled;
  const play=enabled&&visible&&!document.hidden&&!paused;
  if(play)started=true;
  hero.dataset.motion=!enabled||!started?'static':play?'running':'paused';
  button.dataset.paused=String(paused);
  const label=paused?'Retomar animação do fundo':'Pausar animação do fundo';
  button.setAttribute('aria-label',label);button.title=label;
 }
 button.addEventListener('click',()=>{paused=!paused;sync()});
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()},{threshold:0}):null;
 observer?.observe(hero);
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('vimo:theme',sync);
 reduced.addEventListener('change',sync);highContrast.addEventListener('change',sync);
 window.addEventListener('pagehide',()=>{observer?.disconnect();hero.dataset.motion='paused'});
 window.addEventListener('pageshow',()=>{observer?.observe(hero);sync()});
 sync();
})();
