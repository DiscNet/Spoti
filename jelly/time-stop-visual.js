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
 return {x,y,radius:reduce?coverage:coverage*(.07+.93*progress),coverage,opacity:reduce?.22:.999*release,progress,release,remaining:stop.remaining};
}
export function temporalProtected(stop,b){
 return !!stop&&!!b&&!b.eliminated&&!b.hiddenTime&&!b.blink&&(b.seat===stop.seat||stop.team!=null&&b.team?.id===stop.team);
}
// A white difference pass is a GPU-backed RGB complement of the scene.
// It avoids getImageData, pixel loops and offscreen allocations in the frame loop.
export function drawTimeStopNegative(g,frame,width,height){
 if(!frame||frame.opacity<=0)return false;
 g.save();
 try{
  if(frame.radius<frame.coverage){g.beginPath();g.arc(frame.x,frame.y,frame.radius,0,Math.PI*2);g.clip()}
  g.globalAlpha=frame.opacity;g.globalCompositeOperation='difference';g.fillStyle='#fff';
  g.fillRect(0,0,width,height);
 }finally{g.restore()}
 return true;
}
