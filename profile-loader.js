(() => {
  'use strict';
  const loader=document.getElementById('profile-loading');
  if(!loader)return;
  const paths=[...loader.querySelectorAll('[data-profile-wave]')].map((node,index)=>{
    const original=node.getAttribute('d');
    const tokens=original.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g);
    return {node,index,original,tokens};
  });
  if(!paths.length)return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,start=null;
  // A travelling bend propagates along the ribbons, as along a ray's fin.
  // All Bezier handles deform with their vertices, keeping the curves continuous.
  const clamp=(x)=>Math.max(0,Math.min(1,x));
  const smooth=(x)=>{const v=clamp(x);return v*v*(3-2*v);};
  function deform(path,t){
    const local=t-path.index*.135;
    const progress=clamp(local/1.02);
    const entrance=1-smooth(progress);
    const swimming=smooth((t-1.29)/.5);
    const phase=t*2*Math.PI/3.8;
    if(local<=0||(entrance===0&&swimming===0))return path.original;
    let axis=0,x=0;
    return path.tokens.map(token=>{
      if(/[A-Za-z]/.test(token)){axis=0;return token;}
      const value=Number(token);
      if(axis++%2===0){
        x=value;
        const sweep=9*entrance*Math.sin(x*.012+local*5+path.index*.4);
        return (x+sweep+2.8*swimming*Math.sin(phase+x*.014+path.index*.24)).toFixed(2);
      }
      const wing=Math.min(1,Math.abs(x-224)/205);
      const envelope=.4+.6*wing;
      const arrival=34*entrance*envelope*Math.sin(local*6-x*.017-path.index*.4);
      const bend=12*swimming*envelope*Math.sin(phase-x*.016-path.index*.25);
      const lift=3.2*swimming*Math.sin(phase*.5+x*.008);
      return (value+arrival+bend+lift).toFixed(2);
    }).join(' ');
  }
  function active(){
    return !loader.hidden&&loader.dataset.stage!=='error'&&!document.hidden&&!motion.matches&&document.body.dataset.motion!=='off'&&document.body.dataset.motion!=='subtle'&&document.documentElement.dataset.motion!=='paused';
  }
  function tick(now){
    frame=0;if(!active()){stop();return;}
    if(start===null)start=now;
    // Only three short vector paths; synchronize geometry with every display frame.
    const t=(now-start)/1000;
    for(const p of paths){const d=deform(p,t);if(p.node.getAttribute('d')!==d)p.node.setAttribute('d',d);}
    frame=requestAnimationFrame(tick);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;start=null;
    for(const p of paths)p.node.setAttribute('d',p.original);
  }
  function sync(){if(active()){if(!frame)frame=requestAnimationFrame(tick);}else stop();}
  const observer=new MutationObserver(sync);
  observer.observe(loader,{attributes:true,attributeFilter:['hidden','data-stage']});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-motion']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  document.addEventListener('visibilitychange',sync);
  if(motion.addEventListener)motion.addEventListener('change',sync);else motion.addListener?.(sync);
  window.addEventListener('pagehide',stop);window.addEventListener('pageshow',sync);
  sync();
})();
