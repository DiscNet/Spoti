/* Shape-aware optical refraction, baked only when control dimensions change.
 * SVG backdrop displacement works in Chromium; other engines keep the readable CSS material.
 * No scene capture, external assets, animation loop, or new dependency.
 */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const root=document.documentElement;
  const reduceTransparency=matchMedia('(prefers-reduced-transparency: reduce)');
  const contrast=matchMedia('(prefers-contrast: more)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const chromium=/Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent)&&!/CriOS\/|EdgiOS\//.test(navigator.userAgent);
  const optical=chromium&&CSS.supports('backdrop-filter','url("#spoti-glass-test")');
  const compact=matchMedia('(max-width: 720px), (pointer: coarse)');
  const nodes=[...document.querySelectorAll('.category-tabs,.tool-tabs,.chat-launch,.form-row,.form-row .field,.lab-preview-switch,.lab-effects,#ai-form,.audio-action')];
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');
  Object.assign(svg.style,{position:'fixed',top:'0',left:'0',pointerEvents:'none',overflow:'hidden'});
  const defs=document.createElementNS(NS,'defs');svg.append(defs);document.body.append(svg);
  function element(tag,attributes){
    const el=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attributes)) el.setAttribute(k,String(v));
    return el;
  }
  // Signed distance to a rounded rectangle; derivative gives the surface normal.
  function distance(x,y,w,h,r){
    const qx=Math.abs(x-w/2)-(w/2-r),qy=Math.abs(y-h/2)-(h/2-r);
    return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r;
  }
  function bake(w,h,r,depth,scale){
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,512/Math.max(w,h));
    canvas.width=Math.max(2,Math.ceil(w*ratio));canvas.height=Math.max(2,Math.ceil(h*ratio));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
    const pixels=ctx.createImageData(canvas.width,canvas.height);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const px=(x+.5)*w/canvas.width,py=(y+.5)*h/canvas.height;
      const d=distance(px,py,w,h,r), t=Math.max(0,Math.min(1,-d/depth));
      const i=(y*canvas.width+x)*4;
      let dx=0,dy=0;
      if(d<=0&&t<1){
        const gx=distance(px+.5,py,w,h,r)-distance(px-.5,py,w,h,r);
        const gy=distance(px,py+.5,w,h,r)-distance(px,py-.5,w,h,r);
        const len=Math.hypot(gx,gy)||1;
        // Convex rim: steepest at the edge, smooth zero displacement in the center.
        const bend=Math.min(depth*.88,scale*.48)*Math.pow(1-t,2);
        dx=-gx/len*bend;dy=-gy/len*bend;
      }
      pixels.data[i]=Math.round(255*(.5+dx/scale));
      pixels.data[i+1]=Math.round(255*(.5+dy/scale));
      pixels.data[i+2]=128;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);return canvas.toDataURL('image/png');
  }
  const filters=new Map();
  function clear(node){
    if(!filters.has(node)&&!node.dataset.optical)return;
    filters.get(node)?.filter.remove();filters.delete(node);
    delete node.dataset.optical;node.style.removeProperty('--glass-filter');
  }
  function refresh(node){
    if(compact.matches||!optical||reduceTransparency.matches||contrast.matches){clear(node);return}
    const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
    const w=node.offsetWidth||Math.round(rect.width),h=node.offsetHeight||Math.round(rect.height);
    if(!optical||reduceTransparency.matches||contrast.matches||w<12||h<12||style.display==='none'||w*h>240000||
      (node.matches('.form-row')&&style.display==='grid')||
      (node.matches('.form-row .field')&&getComputedStyle(node.parentElement).display!=='grid')){clear(node);return}
    const r=Math.min(w/2,h/2,parseFloat(style.borderTopLeftRadius)||0);
    const depth=Math.min(16,Math.max(6,r*.62),h*.32),scale=depth*2.3;
    const key=[w,h,r].join(':');if(filters.get(node)?.key===key)return;
    clear(node);
    try{
      const id='spoti-optic-'+nodes.indexOf(node);
      const f=element('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,width:w,height:h,'color-interpolation-filters':'sRGB'});
      f.append(element('feImage',{href:bake(w,h,r,depth,scale),x:0,y:0,width:w,height:h,preserveAspectRatio:'none',result:'normalMap'}));
      f.append(element('feDisplacementMap',{in:'SourceGraphic',in2:'normalMap',scale,xChannelSelector:'R',yChannelSelector:'G'}));
      defs.append(f);filters.set(node,{key,filter:f});
      node.style.setProperty('--glass-filter','url("#'+id+'")');node.dataset.optical='ready';
    }catch{clear(node)}
  }
  // Persistent liquid lens: independent spring-driven edges retain velocity on retarget.
  const segments=[...document.querySelectorAll('.category-tabs,.tool-tabs,.lab-preview-switch,.lab-effects')];
  const lenses=new Map();
  for(const nav of segments){
    const lens=document.createElement('span');
    lens.className='glass-traveller';lens.setAttribute('aria-hidden','true');lens.hidden=true;
    nav.prepend(lens);
    lenses.set(nav,{lens,edges:null,target:null,velocity:[0,0,0,0]});
  }
  let animation=0,lastTime=0;
  const canMove=()=>!document.hidden&&!reducedMotion.matches&&root.dataset.motion!=='paused';
  function paint(state){
    const [l,r,t,b]=state.edges;
    state.lens.style.transform='translate3d('+l.toFixed(3)+'px,'+t.toFixed(3)+'px,0)';
    state.lens.style.width=Math.max(1,r-l).toFixed(3)+'px';
    state.lens.style.height=Math.max(1,b-t).toFixed(3)+'px';
  }
  function snap(state){state.edges=state.target.slice();state.velocity.fill(0);paint(state)}
  function tick(now){
    animation=0;
    const elapsed=lastTime?Math.min((now-lastTime)/1000,.04):1/60;lastTime=now;
    let moving=false;
    for(const state of lenses.values()){
      if(!state.target||!state.edges||state.lens.hidden)continue;
      if(!canMove()){snap(state);continue}
      const steps=Math.max(1,Math.ceil(elapsed/(1/120))),dt=elapsed/steps;
      // Leading edge moves faster than trailing edge for subtle elastic stretching.
      const direction=(state.target[0]+state.target[1])-(state.edges[0]+state.edges[1]);
      const rates=direction>=0?[16,21,19,19]:[21,16,19,19];
      for(let step=0;step<steps;step++)for(let i=0;i<4;i++){
        const rate=rates[i];
        const acceleration=rate*rate*(state.target[i]-state.edges[i])-2*.93*rate*state.velocity[i];
        state.velocity[i]+=acceleration*dt;
        state.edges[i]+=state.velocity[i]*dt;
      }
      const unsettled=state.edges.some((v,i)=>Math.abs(v-state.target[i])>.12||Math.abs(state.velocity[i])>.5);
      if(unsettled){paint(state);moving=true}else snap(state);
    }
    if(moving)animation=requestAnimationFrame(tick);else lastTime=0;
  }
  function indicator(nav){
    const state=lenses.get(nav);
    const button=nav.querySelector('button[aria-pressed="true"]:not([hidden]),button[aria-selected="true"]:not([hidden])');
    if(!button||!nav.offsetWidth||!button.offsetWidth){
      if(!state.lens.hidden)state.lens.hidden=true;
      delete nav.dataset.glassTraveller;state.edges=null;state.target=null;state.velocity.fill(0);return;
    }
    const x=button.offsetLeft,y=button.offsetTop,w=button.offsetWidth,h=button.offsetHeight;
    const target=[x,x+w,y,y+h];
    const unchanged=state.target&&target.every((v,i)=>v===state.target[i]);
    state.target=target;
    if(!state.edges||state.lens.hidden||!canMove())snap(state);
    if(state.lens.hidden)state.lens.hidden=false;
    nav.dataset.glassTraveller='';
    if(!unchanged&&canMove()&&!animation){lastTime=0;animation=requestAnimationFrame(tick)}
  }
  function updateIndicators(){segments.forEach(indicator)}
  let frame=0;
  function schedule(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;updateIndicators();nodes.forEach(refresh)});
  }
  if('ResizeObserver' in window){
    const resize=new ResizeObserver(schedule);
    nodes.forEach(n=>resize.observe(n));
    for(const nav of segments)for(const button of nav.querySelectorAll('button'))resize.observe(button);
  }
  for(const nav of segments){
    new MutationObserver(schedule).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-pressed','aria-selected','hidden']});
  }
  window.addEventListener('resize',schedule,{passive:true});
  for(const mq of [reduceTransparency,contrast,compact])mq.addEventListener('change',schedule);
  reducedMotion.addEventListener('change',updateIndicators);
  document.addEventListener('spoti:motion',updateIndicators);
  document.addEventListener('visibilitychange',updateIndicators);
  document.addEventListener('spoti:tool',schedule);
  // Only the light position moves, not the artwork or the hit target.
  for(const node of nodes){
    let pointerFrame=0,last;
    node.addEventListener('pointermove',event=>{
      if(event.pointerType!=='mouse'||reducedMotion.matches||root.dataset.motion==='paused')return;
      last=event;if(pointerFrame)return;
      pointerFrame=requestAnimationFrame(()=>{
        pointerFrame=0;if(!last)return;const r=node.getBoundingClientRect();if(!r.width||!r.height)return;
        node.style.setProperty('--glass-x',((last.clientX-r.left)/r.width*100).toFixed(1)+'%');
        node.style.setProperty('--glass-y',((last.clientY-r.top)/r.height*100).toFixed(1)+'%');
      });
    },{passive:true});
    node.addEventListener('pointerleave',()=>{last=null;node.style.removeProperty('--glass-x');node.style.removeProperty('--glass-y')},{passive:true});
  }
  schedule();
})();
