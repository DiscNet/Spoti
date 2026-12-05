(() => {
 'use strict';
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 function depthAt(x,y,time,cell,point){
 const u=x/cell,v=y/cell;
 // Long coherent waves, not independent flashing tiles.
 const base=.7+4.1*Math.sin(u*.24+v*.19-time*.40)+2.35*Math.sin(u*.14-v*.29+time*.30)+.85*Math.cos(v*.52+u*.23+time*.21);
 if(!point||point.amount<=0)return base;
 const d2=((x-point.x)**2+(y-point.y)**2)/(cell*cell);
 // Interaction can only lower the existing surface.
 return base-10.5*point.amount*Math.exp(-d2/8.5);
}
 function glassPixel(x,y,s,z){
 const sat=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 const ease=t=>{t=sat(t);return t*t*(3-2*t)};
 const r=s*.075,half=s*.5-.35,bevel=sat(s*.16+Math.abs(z)*.18,s*.13,s*.28);
 function surface(a,b){
   const qx=Math.abs(a-s*.5)-(half-r),qy=Math.abs(b-s*.5)-(half-r);
   const d=r-Math.hypot(Math.max(qx,0),Math.max(qy,0))-Math.min(Math.max(qx,qy),0);
   const t=ease(d/bevel),dome=Math.max(0,1-((a-s*.5)/(s*.58))**2-((b-s*.5)/(s*.58))**2);
   return {d,h:(4.5+z*.95)*t+1.6*dome*t};
 }
 const a=surface(x,y),dx=(surface(x+.45,y).h-surface(x-.45,y).h)/.9,dy=(surface(x,y+.45).h-surface(x,y-.45).h)/.9;
 const n=Math.sqrt(1+dx*dx+dy*dy),lit=(.48*dx+.55*dy+.683)/n-.683;
 const contact=Math.exp(-Math.max(0,a.d)/1.5);
 const diffuse=.16+.046*z+.10*(1-((x-s*.38)/s)**2-((y-s*.32)/s)**2);
 const signal=diffuse+lit*1.12-contact*.28;
 const alpha=sat(Math.abs(signal)*.93,0,.63)*ease((a.d+.5)/.85);
 return signal>=0?[197,160,236,Math.round(alpha*255)]:[13,9,21,Math.round(alpha*255)];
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
   // Pre-render depth variants once per cell size. Per-frame work is sprite compositing.
   let atlas=null;
   function buildAtlas(cell){
     const spriteSize=cell*2,levels=37,min=-19,max=8,step=(max-min)/(levels-1);
     const strip=document.createElement('canvas');
     strip.width=spriteSize*levels;strip.height=spriteSize;
     const g=strip.getContext('2d');if(!g)return null;
     for(let i=0;i<levels;i++){
       const image=g.createImageData(spriteSize,spriteSize),z=min+i*step;
       for(let y=0;y<spriteSize;y++)for(let x=0;x<spriteSize;x++){
         const rgba=glassPixel((x+.5)/2,(y+.5)/2,cell,z),p=(y*spriteSize+x)*4;
         image.data[p]=rgba[0];image.data[p+1]=rgba[1];image.data[p+2]=rgba[2];image.data[p+3]=rgba[3];
       }
       g.putImageData(image,i*spriteSize,0);
     }
     return {strip,spriteSize,levels,min,step,cell};
   }
   function paint(){
     const {w,h,cell,cols,rows,start}=geometry;
     const point=amount>.001?{x:px,y:py,amount}:null;
     if(!atlas||atlas.cell!==cell)atlas=buildAtlas(cell);
     if(!atlas)return;
     ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=true;
     const {strip,spriteSize,levels,min,step}=atlas;
     const height=Math.max(h,pane.clientHeight);
     for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
       const x=col*cell,y=row*cell,ax=x+cell*.5,ay=start+y+cell*.5;
       const z=depthAt(ax,ay,time,cell,point);
       const level=clamp((z-min)/step,0,levels-1),i=Math.floor(level),f=level-i;
       // Shared ambient light, no isolated LED or strokes.
       const u=ax/w,v=ay/height;
       const light=.58+.42*Math.exp(-((u-.74)**2/.32+(v-.82)**2/.42));
       ctx.globalAlpha=light*(1-f);
       ctx.drawImage(strip,i*spriteSize,0,spriteSize,spriteSize,x,y,cell,cell);
       if(f>.001&&i<levels-1){ctx.globalAlpha=light*f;ctx.drawImage(strip,(i+1)*spriteSize,0,spriteSize,spriteSize,x,y,cell,cell);}
     }
     ctx.globalAlpha=1;pane.dataset.rendered='true';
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
