/* VimoBr optical playground. The CPU path uses the exact navigation optical math. */
(()=>{
'use strict';
  const V7=Object.freeze({ior:1.90,depth:65,bevel:45,zoom:15,dispersion:1.70,shine:1});
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/Math.max(1e-6,b-a));return t*t*(3-2*t)};
  function distance(x,y,w,h,r){
    const qx=Math.abs(x)-w/2+r,qy=Math.abs(y)-h/2+r;
    return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r;
  }
  function opticalV7(x,y,w,h,r,bevelScale=1,depthScale=1){
    const hw=w/2,hh=h/2,half=Math.min(hw,hh),d=distance(x,y,w,h,r);
    const form=smooth(.01,.12,(Math.max(hw,hh)-r)/Math.max(hw,hh,1));
    const blend=form*smooth(1,half*.65,-d),e=mix(.45,Math.max(3,half*.34),blend);
    const nx=(distance(x+e,y,w,h,r)-distance(x-e,y,w,h,r))/(2*e);
    const ny=(distance(x,y+e,w,h,r)-distance(x,y-e,w,h,r))/(2*e);
    const nl=Math.max(.0001,Math.hypot(nx,ny)),gx=mix(nx/nl,nx,form),gy=mix(ny/nl,ny,form);
    const radial=Math.max(.0001,Math.hypot(x,y,form*half*.22));
    const bevel=Math.min(V7.bevel*bevelScale,half*.83),s=clamp(-d/Math.max(1,bevel));
    const rim=smooth(.02,.24,s)*(1-smooth(.38,.84,s));
    const shoulder=smooth(.10,.34,s)*(1-smooth(.22,.56,s)),core=smooth(.34,.9,s);
    const slope=(2.45+2.3*rim+.8*shoulder)*Math.hypot(gx,gy),z0=1+.12*core,norm=Math.hypot(slope,z0);
    const nz=z0/norm,nxy=slope/norm,eta=1/V7.ior,k=eta*nz-Math.sqrt(Math.max(0,1-eta*eta*(1-nz*nz)));
    const travel=V7.depth*depthScale*(.72+.26*rim+.08*shoulder);
    const amount=Math.min(Math.abs(k*nxy*travel/Math.max(.22,eta-k*nz)),bevel*(.34+.22*rim));
    const mag=V7.zoom*(.0022+.0056*core),base=amount*(.14+1.15*rim+.18*shoulder),pinch=amount*(.05+.17*core);
    const chroma=V7.dispersion*2.8*(.08+.92*rim+.10*shoulder)*(1-.96*core)*clamp(travel/45,0,1.2)*smooth(1,1.15,V7.ior);
    const coverage=1-smooth(-.55,.55,d);
    return {dx:(-x*mag-gx*base-x/radial*pinch)*coverage,dy:(-y*mag-gy*base-y/radial*pinch)*coverage,cx:gx*chroma*coverage,cy:gy*chroma*coverage,d,gx,gy,coverage};
  }
  // Five weighted spectral samples, as in v7; no blur or saturation pass.
  const spectral=[[-1,[0,0,.44]],[-.5,[0,.13,.38]],[0,[.18,.74,.18]],[.5,[.38,.13,0]],[1,[.44,0,0]]];

const $=id=>document.getElementById(id),panel=$('panel-liquid-glass-lab'),stage=$('lg-stage'),background=$('lg-background'),lens=$('lg-lens'),gpu=$('lg-gpu'),cpu=$('lg-cpu');
if(!panel||!stage||!background||!lens||!gpu||!cpu)return;
const context=background.getContext('2d',{alpha:false,willReadFrequently:true}),cc=cpu.getContext('2d');if(!context||!cc)return;
const shapes=['pill','rounded','circle','square'];
const initial=panel.dataset.initialShape;
let shape=shapes.includes(initial)?initial:'pill',x=clamp(Number(panel.dataset.initialX??50),0,100),y=clamp(Number(panel.dataset.initialY??50),0,100),frame=0,revision=0,sceneKey='',scenePixels=null,geometryKey='',geometry=null,lastCpu=0,timer=0,exportAssets=null,exportPromise=null,drag=null;
const compact=matchMedia('(max-width:720px), (pointer:coarse)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
let spring=null,lastFrame=0,usingCPU=false,morphing=false,stageVisible=true;
const position={x,y,vx:0,vy:0};let lastPaintKey='',sizeKey='',maxWidth=1,maxHeight=1;
function visible(){return stageVisible&&!panel.hidden&&!document.hidden&&stage.clientWidth>0&&stage.clientHeight>0}
function dimensions(W,H,kind){
 const s=Math.min(1,W/340,H/270);
 let w,h,r;
 if(kind==='circle'||kind==='square'){w=h=Math.round(156*s);r=kind==='circle'?w/2:12*s}
 else{w=Math.round(220*s);h=Math.round(94*s);r=kind==='pill'?h/2:18*s}
 w=Math.min(w,W-8);h=Math.min(h,H-8);return {w:Math.max(1,w),h:Math.max(1,h),r:Math.max(0,Math.min(r,w/2,h/2))}
}

// Closed-form critically damped spring. Exact integration is independent of display refresh rate.
function advanceAxis(state,key,velocity,target,dt,omega,snap=false){
 const error=state[key]-target,v=state[velocity];
 if(snap||(Math.abs(error)<.015&&Math.abs(v)<.12)){state[key]=target;state[velocity]=0;return false}
 const b=v+omega*error,e=Math.exp(-omega*dt);
 state[key]=target+(error+b*dt)*e;
 state[velocity]=(v-omega*b*dt)*e;
 return true;
}
function advanceGeometry(state,target,dt,snap=false){
 let moving=false;
 for(const [key,velocity] of [['w','vw'],['h','vh'],['r','vr']]){
  moving=advanceAxis(state,key,velocity,target[key],dt,12,snap)||moving;
 }
 return moving;
}
function currentGeometry(W,H){
 const target=dimensions(W,H,shape),s=spring||target;
 const w=clamp(s.w,1,W-8),h=clamp(s.h,1,H-8),r=clamp(s.r,0,Math.min(w,h)/2);
 return {w,h,r};
}
function backgroundScene(W,H){
 const k=Math.min(devicePixelRatio||1,compact.matches?1:1.5,920/W,650/H),sw=Math.max(1,Math.round(W*k)),sh=Math.max(1,Math.round(H*k));
 const key=[W,H,sw,sh].join(':');if(key===sceneKey)return;
 sceneKey=key;revision++;scenePixels=null;background.width=sw;background.height=sh;
 context.setTransform(sw/W,0,0,sh/H,0,0);

 const gradient=context.createLinearGradient(0,0,W,H);
 gradient.addColorStop(0,'#141f42');gradient.addColorStop(.45,'#343a76');gradient.addColorStop(1,'#0b182e');
 context.fillStyle=gradient;context.fillRect(0,0,W,H);
 // Aurora: broad refractive color boundaries, with no grid, outlines, rings or glyphs.
 const bands=[['#3b5a9c','#9ab8fc','#273269',0],['#805f9f','#d0a6d7','#41376d',.19],['#ce795d','#f3c994','#80435f',.39],['#1e556b','#75c4c7','#182f4b',.63]];
 for(const [c0,c1,c2,y] of bands){
  context.beginPath();context.moveTo(-W*.2,H*(y+.20));
  context.bezierCurveTo(W*.15,H*(y-.20),W*.35,H*(y+.63),W*.64,H*(y+.26));
  context.bezierCurveTo(W*.84,H*(y-.02),W*1.02,H*(y+.22),W*1.22,H*(y-.05));
  context.lineTo(W*1.25,H*(y+.30));
  context.bezierCurveTo(W*.76,H*(y+.58),W*.73,H*(y+.22),W*.46,H*(y+.57));
  context.bezierCurveTo(W*.18,H*(y+.82),W*.04,H*(y+.12),-W*.2,H*(y+.54));
  context.closePath();
  const g=context.createLinearGradient(0,H*y,W,H*(y+.55));g.addColorStop(0,c0);g.addColorStop(.5,c1);g.addColorStop(1,c2);
  context.fillStyle=g;context.fill();
 }
 const m=Math.max(W,H),glow=context.createRadialGradient(W*.68,H*.18,0,W*.68,H*.18,m*.7);
 glow.addColorStop(0,'#ffdfb52b');glow.addColorStop(1,'#ffdfb500');context.fillStyle=glow;context.fillRect(0,0,W,H);
}
function geometryFor(w,h,r,cw,ch){
 const key=[w,h,r,cw,ch].join(':');if(key===geometryKey)return geometry;
 const kx=cw/w,ky=ch/h,map=new Float32Array(cw*ch*7),bs=h<=60?.63:h<=85?.78:1,ds=h<=60?.65:h<=85?.8:1,px=Math.max(1/kx,1/ky);
 for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){
  const xx=(i+.5)/kx,yy=(j+.5)/ky,p=opticalV7(xx-w/2,yy-h/2,w,h,r,bs,ds),n=(j*cw+i)*7;
  const facing=(-.64*p.gx-.77*p.gy)/Math.hypot(.64,.77),a=smooth(.05,.94,facing),b=smooth(.22,.98,-facing),flank=1-Math.abs(facing);
  const edge=Math.exp(-(((p.d+.14)/Math.max(.64,px*.85))**2)),skirt=Math.exp(-(((p.d+.62)/Math.max(1.25,px))**2));
  map[n]=xx+p.dx;map[n+1]=yy+p.dy;map[n+2]=p.cx;map[n+3]=p.cy;map[n+4]=p.coverage;
  map[n+5]=clamp(edge*(.10+.71*a+.51*b)+skirt*(.07*a+.035*b),0,.93);map[n+6]=skirt*(.035+.17*flank+.09*b);
 }
 geometryKey=key;geometry={map,image:cc.createImageData(cw,ch)};return geometry;
}
function cpuDraw(W,H,left,top,w,h,r){
 const k=Math.min(morphing?(compact.matches?.38:.55):(compact.matches?.65:1),220/w,160/h),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
 if(cpu.width!==cw||cpu.height!==ch){cpu.width=cw;cpu.height=ch}
 if(!scenePixels)scenePixels=context.getImageData(0,0,background.width,background.height).data;
 const sw=background.width,sh=background.height,raw=scenePixels,{map,image}=geometryFor(w,h,r,cw,ch),out=image.data;
 function sample(x,y,c){
  x=clamp(x*sw/W-.5,0,sw-1);y=clamp(y*sh/H-.5,0,sh-1);
  const i=Math.floor(x),j=Math.floor(y),ix=Math.min(i+1,sw-1),jy=Math.min(j+1,sh-1),fx=x-i,fy=y-j;
  return mix(mix(raw[(j*sw+i)*4+c],raw[(j*sw+ix)*4+c],fx),mix(raw[(jy*sw+i)*4+c],raw[(jy*sw+ix)*4+c],fx),fy)/255;
 }
 for(let i=0,j=0;i<map.length;i+=7,j+=4){
  const a=map[i+4];if(a<=0){out[j+3]=0;continue}
  const xx=left+map[i],yy=top+map[i+1],cx=map[i+2],cy=map[i+3];
  let rr=sample(xx,yy,0),gg=sample(xx,yy,1),bb=sample(xx,yy,2);
  if(Math.abs(cx)+Math.abs(cy)>.001){rr=.44*sample(xx+cx,yy+cy,0)+.38*sample(xx+cx*.5,yy+cy*.5,0)+.18*rr;gg=.13*sample(xx+cx*.5,yy+cy*.5,1)+.74*gg+.13*sample(xx-cx*.5,yy-cy*.5,1);bb=.44*sample(xx-cx,yy-cy,2)+.38*sample(xx-cx*.5,yy-cy*.5,2)+.18*bb}
  const lum=.2126*rr+.7152*gg+.0722*bb,dark=map[i+6]*(.35+.65*lum),spec=map[i+5];
  out[j]=255*clamp(mix(mix(rr,.94,.010)*(1-dark),1,spec));out[j+1]=255*clamp(mix(mix(gg,.965,.010)*(1-dark),.995,spec));out[j+2]=255*clamp(mix(mix(bb,1,.010)*(1-dark),.992,spec));out[j+3]=255*a;
 }
 cc.putImageData(image,0,0);lastCpu=performance.now();
}
// Sample the actual already-rendered lens, once after motion settles.
 // No second shader, perpetual animation or pixel readback.
const sample=$('lg-copy-sample');
const sampleCtx=sample?.getContext('2d',{alpha:false});
let sampleKey='';
function paintExportSample(W,H,left,top,w,h,source,key){
 if(!sampleCtx||!sample||sampleKey===key)return;
 try{
  const sw=sample.width,sh=sample.height;
  const scale=Math.max(w/(sw*.70),h/(sh*.72),.01),cropW=sw*scale,cropH=sh*scale;
  const originX=clamp(left+w/2-cropW/2,0,Math.max(0,W-cropW));
  const originY=clamp(top+h/2-cropH/2,0,Math.max(0,H-cropH));
  sampleCtx.setTransform(sw/cropW,0,0,sh/cropH,-originX*sw/cropW,-originY*sh/cropH);
  sampleCtx.fillStyle='#343a76';sampleCtx.fillRect(originX,originY,cropW,cropH);
  sampleCtx.drawImage(background,0,0,W,H);
  sampleCtx.drawImage(source,left,top,w,h);
  sampleCtx.setTransform(1,0,0,1,0,0);
  sampleKey=key;sample.dataset.ready='true';
 }catch{}
}
function draw(now){
 frame=0;if(!visible()){lastFrame=0;return}
 const W=stage.clientWidth,H=stage.clientHeight;if(W<12||H<12)return;
 // CPU fallback runs at bounded cadence during a morph; the last full-quality frame is repainted at rest.
 const wait=usingCPU?32-(performance.now()-lastCpu):0;
 if(wait>2){if(!timer)timer=setTimeout(()=>{timer=0;schedule()},wait);return}
 const dt=Math.min(.064,Math.max(.001,(now-(lastFrame||now-16))/1000));lastFrame=now;
 backgroundScene(W,H);
 const target=dimensions(W,H,shape);
 if(!spring)spring={...target,vw:0,vh:0,vr:0};
 const snap=reduced.matches||document.documentElement.dataset.motion==='paused';
 morphing=advanceGeometry(spring,target,dt,snap);
 const mx=advanceAxis(position,'x','vx',x,dt,drag?30:20,snap);
 const my=advanceAxis(position,'y','vy',y,dt,drag?30:20,snap);
 const {w,h,r}=currentGeometry(W,H),left=(W-w)*clamp(position.x,0,100)/100,top=(H-h)*clamp(position.y,0,100)/100;
 const nextSizeKey=W+':'+H;
 if(sizeKey!==nextSizeKey){sizeKey=nextSizeKey;const sizes=shapes.map(s=>dimensions(W,H,s));maxWidth=Math.max(...sizes.map(s=>s.w));maxHeight=Math.max(...sizes.map(s=>s.h))}
 // Same continuous geometry for the compositor and optics; no independent CSS tween.
 const paintKey=[revision,w,h,r,left,top,morphing,compact.matches].join(':');
 if(lastPaintKey===paintKey&&(sampleKey===paintKey||morphing||mx||my||drag||!sampleCtx)){if(morphing||mx||my)schedule();else lastFrame=0;return}
 lastPaintKey=paintKey;
 const k=Math.min(devicePixelRatio||1,compact.matches?1:1.5,480/maxWidth,260/maxHeight);
 const accelerated=window.VimoGlassOptimized?.draw({surface:gpu,scene:background,revision,box:{left,top,width:w,height:h},bg:{left:0,top:0,width:W,height:H},w,h,cw:Math.max(1,Math.round(maxWidth*k)),ch:Math.max(1,Math.round(maxHeight*k)),radius:r});
 usingCPU=!accelerated;
 lens.style.width=w+'px';lens.style.height=h+'px';lens.style.transform='translate3d('+left+'px,'+top+'px,0)';
 gpu.hidden=!accelerated;cpu.hidden=!!accelerated;
 if(!accelerated)cpuDraw(W,H,left,top,w,h,r);
 if(!morphing&&!mx&&!my&&!drag)paintExportSample(W,H,left,top,w,h,accelerated?gpu:cpu,paintKey);
 const status=$('lg-renderer'),label=accelerated?'Refração WebGL':'Refração por CPU';if(status&&status.textContent!==label)status.textContent=label;
 if(morphing||mx||my)schedule();else lastFrame=0;
}
function schedule(){if(!frame&&visible())frame=requestAnimationFrame(draw)}
const positionControls=['x','y'].map(key=>({key,input:$('lg-'+key),out:$('lg-'+key+'-value')}));
const shapeControls=[...panel.querySelectorAll('[data-lg-shape]')];let displayedShape='';
function syncControls(){
 for(const {key,input,out} of positionControls){const v=String(Math.round(key==='x'?x:y));if(input&&input.value!==v)input.value=v;if(out&&out.textContent!==v+'%')out.textContent=v+'%'}
 if(displayedShape!==shape){displayedShape=shape;for(const b of shapeControls)b.setAttribute('aria-pressed',String(b.dataset.lgShape===shape))}
 schedule();
}
function move(e,offset){
 const rect=stage.getBoundingClientRect(),W=stage.clientWidth,H=stage.clientHeight,{w,h}=currentGeometry(W,H);
 const px=(e.clientX-rect.left)*W/rect.width,py=(e.clientY-rect.top)*H/rect.height;
 x=clamp((px-offset.x)/Math.max(1,W-w)*100,0,100);y=clamp((py-offset.y)/Math.max(1,H-h)*100,0,100);syncControls();
}
stage.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;const rect=stage.getBoundingClientRect(),W=stage.clientWidth,H=stage.clientHeight,{w,h}=currentGeometry(W,H);
 const px=(e.clientX-rect.left)*W/rect.width,py=(e.clientY-rect.top)*H/rect.height,left=(W-w)*clamp(position.x,0,100)/100,top=(H-h)*clamp(position.y,0,100)/100;
 drag={id:e.pointerId,x:px>=left&&px<=left+w&&py>=top&&py<=top+h?px-left:w/2,y:px>=left&&px<=left+w&&py>=top&&py<=top+h?py-top:h/2};
 stage.setPointerCapture(e.pointerId);move(e,drag);
});
stage.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)move(e,drag)});
for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,e=>{if(drag?.id===e.pointerId){drag=null;clearTimeout(timer);timer=0;schedule()}});
stage.addEventListener('keydown',e=>{const step=e.shiftKey?10:2;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();x=clamp(x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),0,100);y=clamp(y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0),0,100);syncControls()});
for(const key of ['x','y'])$('lg-'+key)?.addEventListener('input',e=>{if(key==='x')x=Number(e.target.value);else y=Number(e.target.value);syncControls()});
panel.querySelectorAll('[data-lg-shape]').forEach(b=>b.addEventListener('click',()=>{if(shapes.includes(b.dataset.lgShape)){shape=b.dataset.lgShape;syncControls()}}));
$('lg-reset')?.addEventListener('click',()=>{x=y=50;syncControls()});
const copy=$('lg-copy'),feedback=$('lg-feedback'),exportField=$('lg-export');
const assetPaths=['/liquid-glass-optical-gpu.js?v=lab1','/liquid-glass-lab.js?v=5','/liquid-glass-lab.css?v=4'];
function loadExport(){
 if(!copy||exportAssets)return Promise.resolve(exportAssets);
 if(!exportPromise){exportPromise=Promise.all(assetPaths.map(async path=>{const response=await fetch(path,{cache:'force-cache'});if(!response.ok)throw Error('HTTP '+response.status);return response.text()})).then(a=>exportAssets=a).catch(e=>{exportPromise=null;throw e})}
 return exportPromise;
}
function exportHTML(){
 const [engine,app,css]=exportAssets,clone=panel.cloneNode(true);clone.hidden=false;
 clone.dataset.initialX=String(x);clone.dataset.initialY=String(y);clone.dataset.initialShape=shape;
 clone.querySelectorAll('#lg-copy,#lg-feedback,#lg-export').forEach(el=>el.remove());
 const safe=s=>s.replace(/<\/script/gi,'<\\/script'),safeCss=s=>s.replace(/<\/style/gi,'<\\/style');
 return '<!doctype html>\n<!-- Reproduza este Liquid Glass V7 utilizando o shader original e a geometria escolhida. Preserve a refração real, sem substituir por blur CSS. -->\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VimoBr — Liquid Glass</title><style> :root{color-scheme:dark;--ink:#f3edf9;--muted:#b8a9c9;--accent:#d5b6ff;--surface:#211b2d;--raised:#392b4d;--rule:#ffffff25;--sans:system-ui;--display:Georgia}*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;padding:24px;background:#15121b;color:var(--ink);font:14px system-ui}button,input{font:inherit}button{cursor:pointer;background:none;color:inherit;border:0}'+safeCss(css)+'</style></head><body>'+clone.outerHTML+'<script>'+safe(engine)+'</'+'script><script>'+safe(app)+'</'+'script></body></html>';
}
let copyReset=0;
function copyState(state,title,detail){
 if(!copy)return;
 copy.dataset.copyState=state;copy.disabled=state==='loading';
 copy.setAttribute('aria-busy',String(state==='loading'));
 $('lg-copy-label').textContent=title;$('lg-copy-detail').textContent=detail;
 $('lg-copy-action').textContent={idle:'Copiar',loading:'Preparando',success:'Copiado',manual:'Selecionar',error:'Repetir'}[state]||'Copiar';
}
function resetCopyLater(){clearTimeout(copyReset);copyReset=setTimeout(()=>copyState('idle','Copiar efeito para IA','O vidro, pronto para outro projeto.'),2600)}
if(copy)copy.addEventListener('click',async()=>{
 if(copy.disabled)return;clearTimeout(copyReset);copyState('loading','Preparando código','Reunindo os arquivos do efeito');
 try{
  if(!exportAssets)await loadExport();const value=exportHTML();
  try{
   await navigator.clipboard.writeText(value);
   copyState('success','Efeito copiado','Pronto para colar na sua IA');
   feedback.textContent='Código HTML completo copiado. Cole diretamente na IA.';exportField.hidden=true;resetCopyLater();
  }catch{
   exportField.hidden=false;exportField.value=value;exportField.focus();exportField.select();
   copyState('manual','Copiar código manualmente','Código selecionado abaixo');
   feedback.textContent='Selecione e copie o código completo abaixo.';resetCopyLater();
  }
 }catch{
  copyState('error','Tentar novamente','Não foi possível carregar os arquivos');
  feedback.textContent='Não foi possível carregar o código. Tente copiar novamente.';resetCopyLater();
 }
});
function onOpen(){if(visible()){lastPaintKey='';schedule();if(copy)loadExport().catch(()=>{})}else{if(frame)cancelAnimationFrame(frame);frame=0;lastFrame=0;clearTimeout(timer);timer=0;drag=null}}
if('ResizeObserver' in window)new ResizeObserver(schedule).observe(stage);
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{stageVisible=entry.isIntersecting;onOpen()}).observe(stage);
reduced.addEventListener?.('change',schedule);document.addEventListener('spoti:motion',schedule);
window.addEventListener('resize',schedule,{passive:true});
document.addEventListener('spoti:tool',onOpen);document.addEventListener('visibilitychange',onOpen);document.addEventListener('spoti:glass-restored',()=>{lastPaintKey='';schedule()});
syncControls();onOpen();
})();
