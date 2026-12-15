(() => {
  'use strict';
  const loader=document.getElementById('profile-loading');
  if(!loader)return;
  const svg=loader.querySelector('.profile-wave-mark');
  const centers=[[224,151],[224,225],[224,302]];
  const routes=[
    {delay:0,duration:1.38,from:[.03,.20],angle:-24,side:-1,curve:-1},
    {delay:.12,duration:1.38,from:[.97,.34],angle:27,side:1,curve:-1},
    {delay:.24,duration:1.38,from:[.16,.91],angle:35,side:-1,curve:1}
  ];
  const waves=[...loader.querySelectorAll('[data-profile-wave]')].map((node,i)=>{
    const original=node.getAttribute('d');
    return {node,group:node.parentElement,original,tokens:original.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g),center:centers[i],route:routes[i],index:i};
  });
  if(!svg||waves.length!==3)return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const TOTAL=1.62,clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  const mix=(a,b,t)=>a+(b-a)*t;
  const bezier=(a,b,c,d,u)=>{const v=1-u;return v*v*v*a+3*v*v*u*b+3*v*u*u*c+u*u*u*d;};
  let raf=0,elapsed=0,previous=null,geometry=null,waiters=[],assembled=false;
  const enabled=()=>!loader.hidden&&loader.dataset.stage!=='error'&&!motion.matches&&document.body.dataset.motion!=='off'&&document.documentElement.dataset.motion!=='paused';
  const canSwim=()=>document.body.dataset.motion!=='subtle';
  function measure(){
    const rect=svg.getBoundingClientRect();
    const factor=448/Math.max(1,rect.width);
    const width=document.documentElement.clientWidth||innerWidth;
    const height=document.documentElement.clientHeight||innerHeight;
    return waves.map(w=>{
      const [cx,cy]=w.center;
      const [fx,fy]=w.route.from;
      const x=(width*fx-rect.left)*factor-cx;
      const y=(height*fy-rect.top)*factor-cy;
      return {x,y,c1x:x*.70,c1y:y*.90+w.route.curve*65,c2x:w.route.side*100,c2y:w.route.curve*44};
    });
  }
  // Keep every pose on a single clock. Fixed pivots avoid bounding-box jumps
  // while the actual ribbon geometry changes.
  function shape(w,t,entry,idle){
    if(entry===0&&idle===0)return w.original;
    const phase=t*2*Math.PI/1.55;
    let axis=0,x=0;
    return w.tokens.map(token=>{
      if(/[A-Za-z]/.test(token)){axis=0;return token;}
      const n=Number(token);
      if(axis++%2===0){
        x=n;
        return (n+entry*3.5*Math.sin(phase-x*.014+w.index*.45)+idle*1.1*Math.sin(t*1.8-x*.012)).toFixed(2);
      }
      const wing=.30+.70*Math.pow(Math.min(1,Math.abs(x-224)/205),1.5);
      const flex=entry*wing*22*Math.sin(phase-x*.016+w.index*.40);
      // A common, low-amplitude wave after assembly preserves ribbon spacing.
      const breathing=idle*wing*7*Math.sin(t*1.8-x*.013);
      return (n+flex+breathing).toFixed(2);
    }).join(' ');
  }
  function draw(t){
    for(const w of waves){
      const r=w.route,g=geometry[w.index],local=t-r.delay,p=clamp(local/r.duration);
      const u=smooth(p),fade=smooth(p/.18),settle=1-smooth((p-.64)/.36);
      const x=bezier(g.x,g.c1x,g.c2x,0,u);
      const y=bezier(g.y,g.c1y,g.c2y,0,u);
      const turn=r.angle*(1-u)+Math.sin(p*Math.PI)*Math.sin(local*3.1)*8*settle;
      const scale=mix(.48,1,u),flexScale=1+.045*Math.sin(local*4)*settle;
      const [cx,cy]=w.center;
      const entry=p>0&&p<1?Math.sin(Math.PI*p)*.85+settle*smooth(p/.16)*.4:0;
      const idle=canSwim()?smooth((t-TOTAL)/.65):0;
      const d=shape(w,Math.max(0,local),entry,idle);
      if(w.node.getAttribute('d')!==d)w.node.setAttribute('d',d);
      w.group.setAttribute('opacity',String(local<=0?0:fade));
      if(p===1)w.group.removeAttribute('transform');
      else w.group.setAttribute('transform','translate('+x.toFixed(3)+' '+y.toFixed(3)+') translate('+cx+' '+cy+') rotate('+turn.toFixed(3)+') scale('+scale.toFixed(4)+' '+(scale*flexScale).toFixed(4)+') translate('+(-cx)+' '+(-cy)+')');
    }
  }
  function complete(){
    assembled=true;
    for(const resolve of waiters.splice(0))resolve();
  }
  function restore(){
    for(const w of waves){w.node.setAttribute('d',w.original);w.group.removeAttribute('transform');w.group.setAttribute('opacity','1');}
  }
  function pause(){if(raf)cancelAnimationFrame(raf);raf=0;previous=null;}
  function stop(){pause();elapsed=Math.max(elapsed,TOTAL);restore();loader.dataset.waveReady="true";complete();}
  function tick(now){
    raf=0;
    if(!enabled()){stop();return;}
    if(document.hidden){pause();complete();return;}
    if(previous!==null)elapsed+=Math.min(.05,Math.max(0,(now-previous)/1000));
    previous=now;draw(elapsed);
    if(elapsed>=TOTAL&&!assembled)complete();
    if(elapsed<TOTAL||canSwim())raf=requestAnimationFrame(tick);
  }
  function sync(){
    if(!enabled()){stop();return;}
    if(document.hidden){pause();complete();return;}
    if(!geometry){geometry=measure();draw(elapsed);loader.dataset.waveReady='true';}
    if(!raf&&(elapsed<TOTAL||canSwim())){previous=null;raf=requestAnimationFrame(tick);}
  }
  window.VimoProfileLoader=Object.freeze({whenAssembled(){
    if(assembled||!enabled()||document.hidden)return Promise.resolve();
    return new Promise(resolve=>waiters.push(resolve));
  }});
  const observer=new MutationObserver(sync);
  observer.observe(loader,{attributes:true,attributeFilter:['hidden','data-stage']});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-motion']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  document.addEventListener('visibilitychange',sync);
  if(motion.addEventListener)motion.addEventListener('change',sync);else motion.addListener?.(sync);
  window.addEventListener('pagehide',()=>{pause();complete()});
  window.addEventListener('pageshow',sync);
  if(enabled())sync();else stop();
})();
