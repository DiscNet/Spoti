(() => {
 'use strict';
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 function makeGrid(w,h){
 const cols=Math.max(5,Math.min(25,Math.round(w/(w<720?49:72))));
 const size=w/cols,rows=Math.ceil(h/size)+1,tiles=[];
 for(let c=0;c<cols;c++){
   const u=(c+.5)/cols;
   // Stepped contour with a shallow valley and two peaks, like the references.
   const contour=.44+.23*Math.cos(u*Math.PI*3.2-.8)+.10*Math.sin(u*10.5);
   const count=Math.max(1,Math.min(rows,Math.round(rows*contour)+1));
   for(let r=0;r<count;r++){
     const x=c*size,y=h-(r+1)*size;
     const glow=clamp(.25+.48*Math.exp(-((u-.69)**2)/.12)+.19*(1-r/rows));
     const rest=1.2+2.8*(.5+.5*Math.sin(c*1.9+r*2.4));
     tiles.push({x,y,cx:x+size/2,cy:y+size/2,s:size,rest,z:rest,glow});
   }
 }
 return tiles.sort((a,b)=>a.y-b.y||a.x-b.x);
}
 function targetDepth(tile,point){
 if(!point)return tile.rest;
 const d=Math.hypot(tile.cx-point.x,tile.cy-point.y)/tile.s;
 const center=Math.exp(-d*d/1.75);
 const ring=Math.exp(-((d-1.75)**2)/.43);
 return tile.rest+(point.press?-13:19)*center+(point.press?7:-4)*ring;
}
 document.addEventListener('DOMContentLoaded',()=>{
   const pane=document.querySelector('.studio-relief'),canvas=pane?.querySelector('canvas');
   if(!pane||!canvas)return;
   const ctx=canvas.getContext('2d');if(!ctx)return;
   const reduced=matchMedia('(prefers-reduced-motion: reduce)');
   const high=matchMedia('(prefers-contrast: more)'),forced=matchMedia('(forced-colors: active)');
   let tiles=[],w=0,h=0,point=null,touchId=null,releaseAt=0,visible=true,raf=0,last=0,dirty=true;
   function enabled(){return visible&&!document.hidden&&!reduced.matches&&!high.matches&&!forced.matches&&document.documentElement.dataset.motion==='playing'}
   function rounded(x,y,a,b,r){
     r=Math.min(r,a/2,b/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+a-r,y);ctx.quadraticCurveTo(x+a,y,x+a,y+r);ctx.lineTo(x+a,y+b-r);ctx.quadraticCurveTo(x+a,y+b,x+a-r,y+b);ctx.lineTo(x+r,y+b);ctx.quadraticCurveTo(x,y+b,x,y+b-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
   }
   function paint(){
     ctx.clearRect(0,0,w,h);
     for(const t of tiles){
       const {s,z,rest,glow}=t;
       const lift=z-rest,pressure=clamp(-lift/13),raised=clamp(lift/19);
       const scale=1+lift*.006,side=(s-1.1)*scale;
       const x=t.cx-side/2+(t.cx-w/2)*lift*.0009;
       const y=t.cy-side/2-lift*.28;
       const bevel=Math.max(1.3,s*.062);
       const light=glow*.76+raised*.50-pressure*.17;
       // Draw the visible sidewalls before the illuminated glass face.
       if(z>0){
         const depth=clamp(z*.47,0,12);
         ctx.beginPath();ctx.moveTo(x+1,y+side-2);ctx.lineTo(x+side-1,y+side-2);ctx.lineTo(x+side-1,y+side+depth);ctx.lineTo(x+4,y+side+depth);ctx.closePath();
         const wall=ctx.createLinearGradient(x,y+side-2,x,y+side+depth);
         wall.addColorStop(0,'rgba(122,91,154,'+(.24+raised*.38)+')');wall.addColorStop(1,'rgba(13,10,20,.65)');ctx.fillStyle=wall;ctx.fill();
       }
       rounded(x,y,side,side,bevel);
       const face=ctx.createLinearGradient(x,y,x+side,y+side);
       face.addColorStop(0,'rgba(175,143,210,'+clamp(.055+light*.19)+')');
       face.addColorStop(.48,'rgba(104,75,139,'+clamp(.075+light*.20)+')');
       face.addColorStop(1,'rgba(54,39,75,'+clamp(.17+pressure*.25)+')');
       ctx.fillStyle=face;ctx.fill();
       ctx.save();ctx.clip();
       const core=ctx.createRadialGradient(x+side*.45,y+side*.41,0,x+side*.48,y+side*.46,side*.67);
       core.addColorStop(0,'rgba(213,182,255,'+clamp(.02+light*.21)+')');core.addColorStop(.55,'rgba(159,119,207,'+clamp(light*.09)+')');core.addColorStop(1,'rgba(24,17,37,'+(.13+pressure*.27)+')');
       ctx.fillStyle=core;ctx.fillRect(x,y,side,side);ctx.restore();
       ctx.strokeStyle='rgba(213,182,255,'+clamp(.065+light*.17)+')';ctx.lineWidth=.7;ctx.stroke();
       ctx.beginPath();ctx.moveTo(x+bevel,y+.75);ctx.lineTo(x+side-bevel,y+.75);
       ctx.strokeStyle='rgba(236,214,255,'+clamp(.06+light*.20)+')';ctx.lineWidth=.8;ctx.stroke();
     }
     pane.dataset.rendered='true';
   }
   function size(){
     const box=pane.getBoundingClientRect(),nw=Math.round(box.width),nh=Math.round(box.height);
     if(!nw||!nh)return false;
     if(nw!==w||nh!==h||!tiles.length){
       w=nw;h=nh;const ratio=Math.min(devicePixelRatio||1,1.6,1600/w,420/h);
       canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
       tiles=makeGrid(w,h);point=null;touchId=null;releaseAt=0;
     }
     return true;
   }
   function schedule(){if(!raf)raf=requestAnimationFrame(frame)}
   function frame(now){
     raf=0;if(document.hidden||!visible){last=0;return}
     if(dirty&&!size())return;
     if(!tiles.length)return;
     const active=enabled();
     if(!active){point=null;touchId=null;releaseAt=0}
     if(releaseAt&&now>=releaseAt){point=null;releaseAt=0}
     const dt=last?Math.min(48,now-last):16;last=now;
     let unsettled=false;
     for(const t of tiles){
       const target=targetDepth(t,point),difference=target-t.z;
       if(!active||Math.abs(difference)<.04)t.z=target;
       else{t.z+=difference*(1-Math.exp(-dt/(point?86:150)));unsettled=true}
     }
     paint();dirty=false;
     if(active&&(unsettled||releaseAt))schedule();else last=0;
   }
   function invalidate(){dirty=true;schedule()}
   function setPoint(event,press){
     if(!enabled())return;
     const rect=pane.getBoundingClientRect();
     point={x:clamp(event.clientX-rect.left,0,rect.width),y:clamp(event.clientY-rect.top,0,rect.height),press};releaseAt=0;schedule();
   }
   pane.addEventListener('pointermove',event=>{
     if(event.pointerType==='mouse'||event.pointerType==='pen'){if(touchId===null)setPoint(event,event.buttons!==0);}
     else if(touchId===event.pointerId)setPoint(event,true);
   },{passive:true});
   pane.addEventListener('pointerdown',event=>{
     if(!enabled()||!event.isPrimary)return;
     if(event.pointerType!=='mouse')touchId=event.pointerId;
     setPoint(event,true);
   },{passive:true});
   function end(event){
     if(event.pointerType==='mouse'){if(point)setPoint(event,false);return}
     if(touchId!==event.pointerId)return;
     touchId=null;if(point){releaseAt=performance.now()+120;schedule()}
   }
   window.addEventListener('pointerup',end,{passive:true});
   window.addEventListener('pointercancel',event=>{if(touchId===event.pointerId){touchId=null;point=null;releaseAt=0;schedule()}},{passive:true});
   pane.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'||event.pointerType==='pen'){point=null;releaseAt=0;schedule()}},{passive:true});
   function reset(){point=null;touchId=null;releaseAt=0;last=0;if(raf)cancelAnimationFrame(raf);raf=0;dirty=true;if(!document.hidden&&visible)schedule()}
   if('ResizeObserver' in window)new ResizeObserver(invalidate).observe(pane);else window.addEventListener('resize',invalidate,{passive:true});
   if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;reset()}).observe(pane);
   document.addEventListener('spoti:motion',reset);document.addEventListener('visibilitychange',reset);
   for(const q of [reduced,high,forced])q.addEventListener?.('change',reset);
   window.addEventListener('pagehide',()=>{if(raf)cancelAnimationFrame(raf);raf=0;last=0});
   window.addEventListener('pageshow',invalidate);
   invalidate();
 },{once:true});
})();
