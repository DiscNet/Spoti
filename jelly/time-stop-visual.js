// Original web implementation of a radial negative-color postprocess.
// Reference identifiers observed in the supplied build: TimeStopSphere, Custom/GrabInvert.
// Timing is driven by replicated simulation state, never by a separate wall clock.
export const TIME_STOP_VISUAL=Object.freeze({duration:10,expandSeconds:.359,releaseSeconds:.38});
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export function timeStopFrame(stop,width,height,origin,reduce=false){
 if(!stop||!Number.isFinite(stop.remaining)||stop.remaining<=0||stop.remaining>TIME_STOP_VISUAL.duration||!(width>0&&height>0))return null;
 const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 const center=valid(stop.center)?stop.center:valid(origin)?origin:{x:width/2,y:height/2};
 const x=Math.max(0,Math.min(width,center.x)),y=Math.max(0,Math.min(height,center.y));
 const coverage=Math.hypot(Math.max(x,width-x),Math.max(y,height-y))+2;
 const age=TIME_STOP_VISUAL.duration-stop.remaining;
 const progress=smooth(age/TIME_STOP_VISUAL.expandSeconds);
 const release=smooth(stop.remaining/TIME_STOP_VISUAL.releaseSeconds);
 return {x,y,radius:reduce?coverage:coverage*(.07+.93*progress),coverage,opacity:release,progress,release,remaining:stop.remaining};
}
export function temporalProtected(stop,b){
 return !!stop&&!!b&&!b.eliminated&&!b.hiddenTime&&!b.blink&&(b.seat===stop.seat||stop.team!=null&&b.team?.id===stop.team);
}
// Dedicated framebuffer: snapshot the completed scene, invert the copy, and
// composite it inside the expanding circle. No readback in the game loop.
const negativeBuffers=new WeakMap();
function newSurface(source,w,h){
 if(source.ownerDocument){const c=source.ownerDocument.createElement('canvas');c.width=w;c.height=h;return c}
 if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
 return null;
}
export function drawTimeStopNegative(g,frame,width,height,createSurface=newSurface){
 if(!frame||frame.opacity<=0)return false;
 const source=g.canvas;
 let buffer=null;
 if(source&&source.width>0&&source.height>0){
  buffer=negativeBuffers.get(source);
  if(!buffer){buffer=createSurface(source,source.width,source.height);if(buffer)negativeBuffers.set(source,buffer)}
  if(buffer){
   if(buffer.width!==source.width)buffer.width=source.width;
   if(buffer.height!==source.height)buffer.height=source.height;
   const c=buffer.getContext('2d');
   if(!c)buffer=null;
   else{
    c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter='none';
    c.globalCompositeOperation='copy';c.drawImage(source,0,0);
    c.globalCompositeOperation='difference';c.fillStyle='#fff';c.fillRect(0,0,buffer.width,buffer.height);
    c.globalCompositeOperation='source-over';
   }
  }
 }
 g.save();
 try{
  if(source&&g.setTransform)g.setTransform(source.width/width,0,0,source.height/height,0,0);
  g.globalAlpha=frame.opacity;g.filter='none';g.shadowBlur=0;g.shadowColor='transparent';g.shadowOffsetX=g.shadowOffsetY=0;
  if(frame.radius<frame.coverage){g.beginPath();g.arc(frame.x,frame.y,frame.radius,0,Math.PI*2);g.clip()}
  if(buffer){g.globalCompositeOperation='source-over';g.drawImage(buffer,0,0,width,height)}
  else{g.globalCompositeOperation='difference';g.fillStyle='#fff';g.fillRect(0,0,width,height)}
 }finally{g.restore()}
 return true;
}
// Original web reconstruction: lavender tint from the serialized channeling
// aura, independent of sprite loading and device pixel ratio.
export const TIME_STOP_CHARGE=9;
export function chargeAuraFrame(age,r,reduce=false){
 if(!Number.isFinite(age)||!Number.isFinite(r)||r<=0||age<0)return null;
 const progress=clamp(age/TIME_STOP_CHARGE),t=reduce?0:age;
 const radius=r*(3.1+.85*progress);
 return {progress,t,radius,opacity:.76+.22*progress,entry:smooth(age/.22)};
}
export function drawTimeChargeAura(g,position,r,age,reduce=false){
 const f=chargeAuraFrame(age,r,reduce);
 if(!f||!Number.isFinite(position?.x+position?.y))return false;
 const {x,y}=position,rr=f.radius,alpha=f.opacity*(.72+.28*f.entry);
 g.save();
 try{
  g.globalCompositeOperation='source-over';
  const glow=g.createRadialGradient(x,y,r*.3,x,y,rr*1.45);
  glow.addColorStop(0,'rgba(190,176,229,0)');
  glow.addColorStop(.42,'rgba(190,176,229,'+alpha*.40+')');
  glow.addColorStop(.68,'rgba(161,132,222,'+alpha*.52+')');
  glow.addColorStop(1,'rgba(190,176,229,0)');
  g.fillStyle=glow;g.fillRect(x-rr*1.45,y-rr*1.45,rr*2.9,rr*2.9);
  g.globalAlpha=alpha;
  for(let i=0;i<3;i++){
   const a=f.t*(i%2?-1.5:1.25)+i*Math.PI*2/3;
   g.lineCap='round';g.strokeStyle=i===1?'#f1e9ff':'#bfb0e6';g.lineWidth=Math.max(.8,r*(i===1?.10:.16));
   g.beginPath();g.arc(x,y,rr*(.83+i*.085),a,a+Math.PI*(.54+.18*f.progress));g.stroke();
  }
  for(let i=0;i<18;i++){
   const a=i*2.399963+f.t*(i%2?-.72:.91),phase=(f.t*.58+i*.173)%1;
   const distance=rr*(.7+.6*(1-phase)),px=x+Math.cos(a)*distance,py=y+Math.sin(a)*distance;
   g.globalAlpha=alpha*(.28+.72*Math.sin(Math.PI*phase));g.fillStyle=i%4===0?'#fff8ff':'#beb0e5';
   const d=Math.max(.8,r*(.055+.085*(1-phase)));g.beginPath();g.ellipse(px,py,d,d*(1.25+phase),a,0,Math.PI*2);g.fill();
  }
 }finally{g.restore()}
 return true;
}
