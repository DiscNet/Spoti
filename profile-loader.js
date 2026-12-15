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
  let frame=0,start=null,last=-Infinity;
  // A travelling bend propagates along the ribbons, as along a ray's fin.
  // All Bezier handles deform with their vertices, keeping the curves continuous.
  function deform(path,t){
    const phase=t*2*Math.PI/3.8;
    let axis=0,x=0;
    return path.tokens.map(token=>{
      if(/[A-Za-z]/.test(token)){axis=0;return token;}
      const value=Number(token);
      if(axis++%2===0){x=value;return (x+2.8*Math.sin(phase+x*.014+path.index*.24)).toFixed(2);}
      const wing=Math.min(1,Math.abs(x-224)/205);
      const envelope=.4+.6*wing;
      const bend=12*envelope*Math.sin(phase-x*.016-path.index*.25);
      const lift=3.2*Math.sin(phase*.5+x*.008);
      return (value+bend+lift).toFixed(2);
    }).join(' ');
  }
  function active(){
    return !loader.hidden&&loader.dataset.stage!=='error'&&!document.hidden&&!motion.matches&&document.body.dataset.motion!=='off'&&document.body.dataset.motion!=='subtle'&&document.documentElement.dataset.motion!=='paused';
  }
  function tick(now){
    frame=0;if(!active()){stop();return;}
    if(start===null)start=now;
    // Cap geometry updates at ~30 Hz; transforms remain compositor-driven.
    if(now-last>=32){last=now;const t=(now-start)/1000;for(const p of paths)p.node.setAttribute('d',deform(p,t));}
    frame=requestAnimationFrame(tick);
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;start=null;last=-Infinity;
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
