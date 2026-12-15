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
    return {node,group:node.parentElement,original,segments:parsePath(original),center:centers[i],route:routes[i],index:i};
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
  // Expand shorthand curves once, so their reflected handles never change
  // implicitly when the ribbon bends. Preserve endpoint tangent directions.
  function parsePath(d){
    const tokens=d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g);
    const out=[];let i=0,cmd='',prev='',point=[0,0],first=point,handle=null;
    const pair=()=>[Number(tokens[i++]),Number(tokens[i++])];
    const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    while(i<tokens.length){
      if(/[A-Za-z]/.test(tokens[i]))cmd=tokens[i++];
      if(cmd==='Z'){out.push({type:'Z'});point=first;prev='Z';cmd='';continue;}
      if(cmd==='M'){point=pair();first=point;out.push({type:'M',end:point});cmd='L';prev='M';continue;}
      const a=point;let b,c,z;
      if(cmd==='C'){b=pair();c=pair();z=pair();}
      else if(cmd==='S'){b=(prev==='C'||prev==='S')&&handle?[2*a[0]-handle[0],2*a[1]-handle[1]]:a;c=pair();z=pair();}
      else if(cmd==='Q'){const q=pair();z=pair();b=lerp(a,q,2/3);c=lerp(z,q,2/3);}
      else if(cmd==='L'){z=pair();b=lerp(a,z,1/3);c=lerp(a,z,2/3);}
      else throw new Error('Unexpected Vimo wave path: '+cmd);
      out.push({type:'C',start:a,c1:b,c2:c,end:z});
      point=z;handle=c;prev=cmd;
    }
    return out;
  }
  // A broad travelling flex, weighted towards the tips, with a restrained
  // second harmonic. All three ribbons share the same field once assembled.
  function waveField(x,local,global,entry,idle,index){
    const s=(x-224)/200;
    const weight=.24+.76*s*s;
    const phase=local*2*Math.PI/1.65-s*2.25+index*.20;
    const rest=global*2*Math.PI/3.6-s*1.85;
    const dy=weight*(entry*(29*Math.sin(phase)+3.2*Math.sin(2*phase-.7))+
      idle*(12*Math.sin(rest)+1.4*Math.sin(2*rest-.65)));
    const dx=weight*(entry*2.8*Math.cos(phase)+idle*1.2*Math.cos(rest));
    return [dx,dy];
  }
  function shape(w,local,global,entry,idle){
    if(entry===0&&idle===0)return w.original;
    const cache=new Map(),field=x=>waveField(x,local,global,entry,idle,w.index);
    function sample(x){
      if(cache.has(x))return cache.get(x);
      const [dx,dy]=field(x),a=field(x-.2),b=field(x+.2);
      const v={dx,dy,ddx:(b[0]-a[0])/.4,ddy:(b[1]-a[1])/.4};
      cache.set(x,v);return v;
    }
    function point(p){const v=sample(p[0]);return [p[0]+v.dx,p[1]+v.dy];}
    function tangent(p,h){
      const v=sample(p[0]),x=h[0]-p[0],y=h[1]-p[1];
      return [p[0]+v.dx+x*(1+v.ddx),p[1]+v.dy+y+x*v.ddy];
    }
    const fmt=p=>p.map(n=>n.toFixed(2)).join(' ');
    return w.segments.map(s=>{
      if(s.type==='Z')return 'Z';
      if(s.type==='M')return 'M '+fmt(point(s.end));
      return 'C '+fmt(tangent(s.start,s.c1))+' '+fmt(tangent(s.end,s.c2))+' '+fmt(point(s.end));
    }).join(' ');
  }
  function draw(t){
    for(const w of waves){
      const r=w.route,g=geometry[w.index],local=t-r.delay,p=clamp(local/r.duration);
      const u=smooth(p),fade=smooth(p/.18),settle=1-smooth((p-.64)/.36);
      const x=bezier(g.x,g.c1x,g.c2x,0,u);
      const y=bezier(g.y,g.c1y,g.c2y,0,u);
      const turn=r.angle*(1-u)+Math.sin(p*Math.PI)*Math.sin(local*3.1)*8*settle;
      const scale=mix(.48,1,u),flexScale=1+.022*Math.sin(local*2*Math.PI/1.65)*settle*smooth(p/.18);
      const [cx,cy]=w.center;
      const entry=p>0&&p<1?smooth(p/.17)*(1-smooth((p-.48)/.52)):0;
      const idle=canSwim()?smooth((t-TOTAL)/.65):0;
      const d=shape(w,Math.max(0,local),Math.max(0,t-TOTAL),entry,idle);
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
