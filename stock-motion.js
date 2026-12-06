(() => {
'use strict';
// Original procedural artwork, not a screenshot. One shared optical field and independently
// refracting ribs; no per-rib DOM layers, no downloads, no impact on the home artwork.
const site=document.getElementById('site-content'),ambient=site?.querySelector('.ambient');
if(!site||!ambient||!window.SpotiNavigation)return;
const layer=document.createElement('div'),canvas=document.createElement('canvas');
layer.className='stock-motion';layer.setAttribute('aria-hidden','true');layer.append(canvas);ambient.append(layer);
const ctx=canvas.getContext('2d',{alpha:false});
const source=document.createElement('canvas'),soft=document.createElement('canvas');
const art=source.getContext('2d'),blur=soft.getContext('2d');
if(!ctx||!art||!blur){layer.remove();return}
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),contrast=matchMedia('(prefers-contrast: more), (forced-colors: active), (prefers-reduced-transparency: reduce)');
const mobile=matchMedia('(max-width:720px)');
const profiles={
 instagram:[.18,.12,.05,1.2],youtube:[.76,-.14,-.18,2.1],'download-other':[.42,.05,.12,3.0],
 'local-audio':[.95,.19,-.09,4.0],'image-lab':[.08,-.06,.19,5.2],
 'image-generator':[.55,.13,.03,6.1],'image-upscale':[.31,-.16,.11,7.0],
 'image-other':[.68,.08,-.13,8.2],'video-cut':[.85,-.12,.14,9.3],'video-lab':[.48,.16,-.16,10.5]
};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const seed=i=>{const n=Math.sin(i*127.1+91.7)*43758.5453;return n-Math.floor(n)};
let w=0,h=0,sw=0,sh=0,bands=[],raf=0,last=0,clock=0,active=false,inView=true,tool='',phaseStart=0;
let from=profiles.instagram.slice(),target=from.slice(),current=from.slice();
const canMove=()=>active&&inView&&!document.hidden&&!reduced.matches&&!contrast.matches&&document.documentElement.dataset.motion==='playing';
function resize(){
 if(!active||contrast.matches)return;
 const r=layer.getBoundingClientRect();if(r.width<1||r.height<1)return;
 const scale=Math.min(1,(mobile.matches?510:920)/r.width);
 const nw=Math.max(1,Math.round(r.width*scale)),nh=Math.max(1,Math.round(r.height*scale));
 if(nw===w&&nh===h)return;
 w=canvas.width=nw;h=canvas.height=nh;
 sw=source.width=soft.width=Math.ceil(w*1.46);
 sh=source.height=soft.height=Math.ceil(h*1.65);
 const count=mobile.matches?13:20;
 bands=Array.from({length:count},(_,i)=>({x:Math.round(i*w/count),end:Math.round((i+1)*w/count),seed:seed(i+1),phase:seed(i+51)*Math.PI*2,amp:.55+seed(i+71)*.65,delay:seed(i+91)*.16}));
}
function glow(x,y,r,c){
 const g=art.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');
 art.fillStyle=g;art.fillRect(0,0,sw,sh);
}
function shape(p,time){
 const X=(sw-w)/2,Y=(sh-h)/2,unit=Math.min(w,h),drift=Math.sin(time*.23)*.036;
 art.setTransform(1,0,0,1,0,0);art.fillStyle='#15101f';art.fillRect(0,0,sw,sh);
 glow(X+w*(.24+p[1]+drift),Y+h*.35,unit*1.1,'#38218e');
 glow(X+w*(.75+p[2]),Y+h*.29,unit*.95,'#7a39a1');
 glow(X+w*.51,Y+h*.77,unit*.9,'#3342a0');
 glow(X+w*(.56-p[1]),Y+h*.39,unit*.62,'#8158db');
 // Oversized geometric silhouettes, deliberately cropped like the supplied editorial.
 art.save();art.translate(X+w*(.50+p[1]*.35),Y+h*(.46+p[2]*.28));art.rotate(-.17+p[0]*.32);
 art.lineCap='butt';art.lineJoin='round';art.strokeStyle='#14121a';art.fillStyle='#14121a';
 art.shadowColor='#aa85ff';art.shadowBlur=unit*.065;
 art.lineWidth=unit*.20;
 art.beginPath();art.moveTo(-w*.67,-h*.27);art.lineTo(-w*.18,-h*.27);art.lineTo(-w*.44,h*.65);art.stroke();
 art.beginPath();art.arc(w*.055,-h*.21,unit*.24,Math.PI*.94,Math.PI*2.0);art.stroke();
 art.beginPath();art.moveTo(w*.055+unit*.24,-h*.21);art.quadraticCurveTo(w*.13,h*.04,w*.015,h*.12);art.lineTo(w*.015,h*.48);art.lineTo(w*.22,h*.48);art.stroke();
 art.lineWidth=unit*.16;
 art.beginPath();art.arc(w*.26,h*.09,unit*.16,0,Math.PI*2);art.stroke();
 art.beginPath();art.moveTo(w*.64,-h*.38);art.lineTo(w*.29,h*.79);art.stroke();
 art.beginPath();art.arc(w*.65,h*.64,unit*.19,0,Math.PI*2);art.stroke();
 art.restore();
 // Optical defocus is progressive down the artwork, not a uniform blur on the UI.
 blur.clearRect(0,0,sw,sh);blur.save();blur.filter='blur('+Math.max(4,Math.round(unit*.023))+'px)';blur.drawImage(source,0,0);blur.restore();
 blur.globalCompositeOperation='destination-in';const mask=blur.createLinearGradient(0,Y+h*.13,0,Y+h*.85);
 mask.addColorStop(0,'transparent');mask.addColorStop(1,'#000');blur.fillStyle=mask;blur.fillRect(0,0,sw,sh);blur.globalCompositeOperation='source-over';
 art.drawImage(soft,0,0);
}
function draw(){
 if(!w||!h)return;
 const age=clock-phaseStart;const progress=ease(age/1.05);
 current=from.map((v,i)=>mix(v,target[i],progress));
 shape(current,clock);
 const X=(sw-w)/2,Y=(sh-h)/2;
 ctx.fillStyle='#15101f';ctx.fillRect(0,0,w,h);
 // The continuous stock changes from smooth to ribbed and back, with a hold at each end.
 // Each rib owns a distinct phase, amplitude and delay, not a shared moving rectangle.
 const cycle=(clock%12)/12;
 const envelope=contrast.matches?0:reduced.matches||document.documentElement.dataset.motion!=='playing' ? .72 :
   cycle<.20?0:cycle<.42?ease((cycle-.20)/.22):cycle<.70?1:cycle<.92?1-ease((cycle-.70)/.22):0;
 const switchPulse=Math.sin(Math.PI*clamp(age/1.05))* .48;
 for(const b of bands){
  const bw=b.end-b.x;if(bw<1)continue;
  const a=clamp(envelope+switchPulse*(.5+b.seed));
  const wave=Math.sin(clock*(.61+b.seed*.28)+b.phase);
  const local=ease(clamp((a-b.delay)/(1-b.delay)));
  const shift=local*h*(.035+ .16*b.amp)*wave;
  const step=mobile.matches?3:5;
  for(let j=0;j<step;j++){
   const x=b.x+Math.round(bw*j/step),end=b.x+Math.round(bw*(j+1)/step),width=end-x;if(!width)continue;
   const t=(j+.5)/step,refraction=Math.sin(t*Math.PI*2+b.phase*.32);
   const dy=shift+local*h*.061*refraction*b.amp;
   const dx=local*bw*(.55*Math.sin(b.phase)+.26*Math.cos(t*Math.PI*2));
   const sx=clamp(X+x+dx,0,sw-width),sy=clamp(Y+dy,0,sh-h);
   ctx.drawImage(source,sx,sy,width,h,x,0,width,h);
  }
  if(local>.01){
   const shine=ctx.createLinearGradient(b.x,0,b.end,0);
   shine.addColorStop(0,'rgba(4,2,12,'+(.22*local)+')');
   shine.addColorStop(.15,'rgba(173,148,255,'+(.075*local)+')');
   shine.addColorStop(.7,'rgba(0,0,0,0)');
   shine.addColorStop(1,'rgba(196,177,255,'+(.20*local)+')');
   ctx.fillStyle=shine;ctx.fillRect(b.x,0,bw,h);
  }
 }
}
function frame(now){
 raf=0;if(!canMove())return;
 if(!last)last=now;
 const dt=now-last;if(dt>= (mobile.matches?50:33)){clock+=Math.min(dt,100)/1000;last=now;draw()}
 raf=requestAnimationFrame(frame);
}
function refresh(){
 if(raf){cancelAnimationFrame(raf);raf=0}last=0;
 if(!active||contrast.matches)return;
 resize();draw();if(canMove())raf=requestAnimationFrame(frame);
}
function sync(){
 const next=window.SpotiNavigation.current(),profile=profiles[next];
 if(!profile){active=false;tool='';delete site.dataset.stockActive;refresh();return}
 const wasActive=active;active=true;site.dataset.stockActive='true';
 if(next!==tool){from=wasActive?current.slice():profile.slice();target=profile.slice();phaseStart=clock;tool=next;
 if(!wasActive||!canMove()){from=target.slice();current=target.slice();phaseStart=clock-1.05;}}
 refresh();
}
document.addEventListener('spoti:tool',sync);
document.addEventListener('spoti:motion',refresh);
document.addEventListener('visibilitychange',refresh);
for(const mq of [reduced,contrast,mobile])mq.addEventListener?.('change',refresh);
if('ResizeObserver' in window)new ResizeObserver(()=>{if(active)refresh()}).observe(layer);
else window.addEventListener('resize',refresh,{passive:true});
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;refresh()}).observe(layer);
sync();
})();
