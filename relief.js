(() => {
 'use strict';
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 function depthAt(x,y,time,cell,point){
 const u=x/cell,v=y/cell;
 // Long coherent waves, not independent flashing tiles.
 const base=-1.2+2.5*Math.sin(u*.31+v*.23-time*.48)+1.55*Math.sin(u*.17-v*.38+time*.34)+.65*Math.cos(v*.72+u*.24+time*.25);
 if(!point||point.amount<=0)return base;
 const d2=((x-point.x)**2+(y-point.y)**2)/(cell*cell);
 // Interaction can only lower the existing surface.
 return base-8.5*point.amount*Math.exp(-d2/8.5);
}
 function windowGrid(width,height,top,bottom,cell){
 const start=Math.max(0,Math.floor(top/cell)*cell),end=Math.min(height,Math.ceil(bottom/cell)*cell);
 const cols=Math.ceil(width/cell),rows=Math.max(0,Math.ceil((end-start)/cell));
 return {start,end,cols,rows};
}
 document.addEventListener('DOMContentLoaded',()=>{
   const site=document.getElementById('site-content'),pane=site?.querySelector('.studio-relief'),canvas=pane?.querySelector('canvas');
   if(!site||!pane||!canvas)return;
   const ctx=canvas.getContext('2d');if(!ctx)return;
   const reduced=matchMedia('(prefers-reduced-motion: reduce)'),contrast=matchMedia('(prefers-contrast: more)'),forced=matchMedia('(forced-colors: active)');
   const saveData=Boolean(navigator.connection?.saveData);
   let frame=0,last=0,lastPaint=-Infinity,time=0,dirty=true,geometry=null,contact=null,desired=null,touchId=null,amount=0,px=0,py=0;
   function allowed(){return !document.hidden&&!contrast.matches&&!forced.matches}
   function moving(){return allowed()&&!reduced.matches&&!saveData&&document.documentElement.dataset.motion==='playing'}
   function schedule(){if(!frame)frame=requestAnimationFrame(render)}
   function measure(){
     const r=pane.getBoundingClientRect(),cell=site.clientWidth<=720?23:30;
     const width=Math.ceil(r.width),height=Math.ceil(r.height);
     const top=Math.max(0,-r.top-2*cell),bottom=Math.min(height,window.innerHeight-r.top+2*cell);
     if(!width||bottom<=top||r.right<=0||r.left>=window.innerWidth){geometry=null;return false}
     const g=windowGrid(width,height,top,bottom,cell);
     if(!g.rows){geometry=null;return false}
     const h=g.rows*cell,w=g.cols*cell,ratio=Math.min(window.devicePixelRatio||1,1.35,1500/w,1100/h,Math.sqrt(1100000/(w*h)));
     const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
     if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
     canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.style.transform='translateY('+g.start+'px)';
     ctx.setTransform(W/w,0,0,H/h,0,0);
     geometry={...g,w,h,cell,left:r.left,top:r.top};
     return true;
   }
   function paint(){
     const {w,h,cell,cols,rows,start}=geometry;
     const point=amount>.001?{x:px,y:py,amount}:null;
     ctx.clearRect(0,0,w,h);
     // Use connected, nearly flush square faces. No rounding, isolated glow, outlines or scaling.
     for(let row=0;row<rows;row++){
       for(let col=0;col<cols;col++){
         const x=col*cell,y=row*cell,ax=x+cell*.5,ay=start+y+cell*.5;
         const z=depthAt(ax,ay,time,cell,point);
         const right=depthAt(ax+cell,ay,time,cell,point),bottom=depthAt(ax,ay+cell,time,cell,point);
         const left=depthAt(ax-cell,ay,time,cell,point),above=depthAt(ax,ay-cell,time,cell,point);
         const shade=clamp(.045+(z+2)*.007+(left-right+above-bottom)*.006,.016,.105);
         ctx.fillStyle='rgba(177,143,216,'+shade.toFixed(3)+')';ctx.fillRect(x,y,cell,cell);
         const inset=clamp(1+Math.abs(z)*.18,1,3.5);
         // Inner bevels change with the surface slope. The seams stay fixed.
         const hiX=clamp(.048+(z-left)*.019,.022,.17),hiY=clamp(.053+(z-above)*.019,.022,.18);
         const shX=clamp(.075+(z-right)*.024,.025,.28),shY=clamp(.08+(z-bottom)*.024,.025,.30);
         ctx.fillStyle='rgba(218,190,255,'+hiY.toFixed(3)+')';ctx.fillRect(x,y,cell,inset);
         ctx.fillStyle='rgba(218,190,255,'+hiX.toFixed(3)+')';ctx.fillRect(x,y+inset,inset,cell-inset);
         ctx.fillStyle='rgba(15,11,24,'+shX.toFixed(3)+')';ctx.fillRect(x+cell-inset,y,inset,cell);
         ctx.fillStyle='rgba(15,11,24,'+shY.toFixed(3)+')';ctx.fillRect(x,y+cell-inset,cell,inset);
         if(z<-3){
           const recess=clamp((-z-3)*.018,0,.19);
           ctx.fillStyle='rgba(17,12,26,'+recess.toFixed(3)+')';ctx.fillRect(x+inset,y+inset,cell-2*inset,cell-2*inset);
         }
       }
     }
     pane.dataset.rendered='true';
   }
   function render(now){
     frame=0;if(!allowed()){last=0;return}
     if(dirty){if(!measure()){last=0;return}dirty=false}
     if(!geometry)return;
     const active=moving(),dt=last?Math.min(100,now-last):16;last=now;
     if(active){
       time+=dt/1000;
       if(desired){
         const x=desired.x-geometry.left,y=desired.y-geometry.top;
         if(amount<.01){px=x;py=y}
         const a=1-Math.exp(-dt/82);px+=(x-px)*a;py+=(y-py)*a;
       }
       amount+=((desired?1:0)-amount)*(1-Math.exp(-dt/(desired?90:220)));
       if(!desired&&amount<.005)amount=0;
     }else{amount=0;desired=null;contact=null;touchId=null}
     if(!active||now-lastPaint>=1000/24-2||lastPaint===-Infinity){paint();lastPaint=now}
     if(active)schedule();else last=0;
   }
   function invalidate(){dirty=true;lastPaint=-Infinity;schedule()}
   function sync(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;desired=null;contact=null;touchId=null;amount=0;invalidate()}
   function locate(e){
     if(!moving())return;
     const r=pane.getBoundingClientRect();
     if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){desired=null;return}
     desired={x:e.clientX,y:e.clientY};schedule();
   }
   site.addEventListener('pointermove',e=>{
     if(e.pointerType==='mouse'||(e.pointerType==='pen'&&touchId===null))locate(e);
     else if(e.pointerId===touchId)locate(e);
   },{passive:true,capture:true});
   site.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0)return;
     if(e.pointerType!=='mouse')touchId=e.pointerId;
     locate(e);
   },{passive:true,capture:true});
   function release(e){if(e.pointerId===touchId){touchId=null;desired=null}}
   window.addEventListener('pointerup',release,{passive:true});
   window.addEventListener('pointercancel',release,{passive:true});
   site.addEventListener('pointerleave',()=>{desired=null;touchId=null},{passive:true});
   window.addEventListener('blur',()=>{desired=null;touchId=null});
   window.addEventListener('scroll',()=>{if(touchId!==null){desired=null;touchId=null}invalidate()},{passive:true});
   window.addEventListener('resize',invalidate,{passive:true});
   if('ResizeObserver' in window){const observer=new ResizeObserver(invalidate);observer.observe(pane)}
   document.addEventListener('spoti:motion',sync);document.addEventListener('visibilitychange',sync);
   for(const q of [reduced,contrast,forced])q.addEventListener?.('change',sync);
   window.addEventListener('pagehide',()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0});
   window.addEventListener('pageshow',invalidate);
   invalidate();
 },{once:true});
})();
