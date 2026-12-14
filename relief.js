(() => {
 'use strict';
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 function seed(col,row,salt){
 let n=Math.imul(col+1,374761393)^Math.imul(row+1,668265263)^Math.imul(salt+1,1274126177);
 n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
}
 function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
 function tileTargets(t,time,cell,height,point){
 const u=t.col+.5,v=t.row+.5,phase=t.phase+t.speed*time;
 const wave=9.1*Math.sin(u*.27+v*.32-time*.83+t.offset)+4.55*Math.sin(u*.18-v*.26+time*.54);
 const depth=1+wave*t.amplitude+1.8*Math.sin(phase);
 const onset=clamp(.24+.09*Math.sin(u*.26)+.05*Math.cos(u*.51+1.2)+t.threshold,.16,.43);
 const coverage=smooth(onset,onset+.34+t.fade,v*cell/Math.max(cell,height));
 const opacity=coverage*(.69+.18*Math.sin(phase*.72+t.alphaPhase)+.10*Math.cos(u*.19+v*.23-time*.52));
 const dist=point?((u*cell-point.x)**2+(v*cell-point.y)**2)/(cell*cell):Infinity;
 return {depth,opacity:clamp(opacity),press:point?-14*point.amount*Math.exp(-dist/8.5):0};
}
 function makeTile(col,row,time,cell,height){
 const t={col,row,phase:seed(col,row,0)*Math.PI*2,speed:.54+seed(col,row,1)*.53,
 amplitude:.84+seed(col,row,2)*.26,offset:(seed(col,row,3)-.5)*.48,
 threshold:(seed(col,row,4)-.5)*.14,fade:(seed(col,row,5)-.5)*.10,
 alphaPhase:seed(col,row,6)*Math.PI*2,stiffness:19+seed(col,row,7)*10,
 damping:8.2+seed(col,row,8)*2.2,alphaSpeed:2+seed(col,row,9)*2.2,
 velocity:0,press:0,neighbors:[]};
 const target=tileTargets(t,time,cell,height,null);
 t.z=target.depth;t.alpha=target.opacity;return t;
}
 function advanceTiles(tiles,time,dt,cell,height,point){
 for(const t of tiles){
   const target=tileTargets(t,time,cell,height,point);
   let z=0,a=0,n=0;
   for(const neighbor of t.neighbors){z+=neighbor.z;a+=neighbor.alpha;n++}
   const link=n?z/n-t.z:0,alphaLink=n?a/n-t.alpha:0;
   t.nextV=t.velocity+(t.stiffness*(target.depth-t.z)+7.5*link-t.damping*t.velocity)*dt;
   t.nextZ=clamp(t.z+t.nextV*dt,-18,18);
   t.nextAlpha=clamp(t.alpha+(t.alphaSpeed*(target.opacity-t.alpha)+.65*alphaLink)*dt);
   t.nextPress=Math.min(0,t.press+(target.press-t.press)*(1-Math.exp(-dt*(target.press<t.press?11:5.5))));
 }
 for(const t of tiles){t.velocity=t.nextV;t.z=t.nextZ;t.alpha=t.nextAlpha;t.press=t.nextPress;}
}
 function projectedFace(s,z){
 const lift=Math.tanh((z+2)/11);
 return {lift,half:s*(.465+.006*lift),radius:s*.073,ox:-s*.018*lift,oy:-s*.031*lift};
}
 const reliefColors={purple:[[193,160,230],[22,16,32],[112,80,150],[20,14,30]],green:[[151,210,177],[13,27,19],[67,137,94],[12,24,18]],wine:[[222,155,182],[32,15,23],[151,72,104],[30,13,21]]};
 function glassPixel(x,y,s,z,accent='purple'){
 const colors=reliefColors[accent]||reliefColors.purple;
 const sat=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 const smooth=t=>{t=sat(t);return t*t*(3-2*t)};
 // Thin frosted-glass relief: shallow sidewalls and soft optical depth.
 // Signed height controls both projected position and optical shading.
 const {lift,half,radius,ox,oy}=projectedFace(s,z);
 const cx=s/2+ox,cy=s/2+oy;
 function dist(a,b,c,d){
   const qx=Math.abs(a-c)-(half-radius),qy=Math.abs(b-d)-(half-radius);
   return radius-Math.hypot(Math.max(qx,0),Math.max(qy,0))-Math.min(Math.max(qx,qy),0);
 }
 const d=dist(x,y,cx,cy),base=dist(x,y,s/2,s/2);
 const feather=s*.065;
 const face=smooth((d+feather*.4)/feather);
 // Swept cross-section between the base plane and raised/recessed face.
 const vx=ox,vy=oy,den=vx*vx+vy*vy;
 const along=den>1e-8?sat(((x-s/2)*vx+(y-s/2)*vy)/den):0;
 const swept=Math.max(d,base,dist(x,y,s/2+vx*along,s/2+vy*along));
 const wall=smooth((swept+feather*.65)/feather)*(1-face);
 const u=(x-cx)/half,v=(y-cy)/half;
 function surface(a,b){
   const du=(a-cx)/half,dv=(b-cy)/half;
   const edge=smooth(dist(a,b,cx,cy)/(s*.22));
   const dome=Math.exp(-1.55*(du*du+dv*dv));
   return (s*.065+z*.30)*edge+s*.033*dome*edge;
 }
 const e=.7,dx=(surface(x+e,y)-surface(x-e,y))/(2*e),dy=(surface(x,y+e)-surface(x,y-e))/(2*e);
 const normal=Math.sqrt(1+dx*dx+dy*dy);
 const lit=(.43*dx+.48*dy+.765)/normal-.765;
 const broad=Math.exp(-1.35*((u+.28)**2+(v+.34)**2));
 const inner=Math.exp(-Math.max(0,d)/(s*.12));
 // Broad reflections, diffuse shadows, no isolated LED center or hard outline.
 const signal=.085+.018*z+.13*broad+lit*.58-inner*(.035+.048*Math.max(0,-lift));
 const fA=face*sat(Math.abs(signal)*.92,0,.43);
 const faceRGB=signal>=0?colors[0]:colors[1];
 const wallA=wall*(.035+.105*Math.abs(lift));
 const wallRGB=lift>=0?colors[2]:colors[3];
 const contactA=(1-face)*(1-wall)*.045*Math.abs(lift)*Math.exp(-Math.max(0,-swept)/(s*.05));
 const a=fA+wallA*(1-fA)+contactA*(1-fA)*(1-wallA);
 if(a<1e-6)return [0,0,0,0];
 const out=faceRGB.map((c,i)=>Math.round((c*fA+wallRGB[i]*wallA*(1-fA) +colors[3][i]*contactA*(1-fA)*(1-wallA))/a));
 return [...out,Math.round(sat(a,0,.46)*255)];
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
   const saveData=Boolean(navigator.connection?.saveData),compact=matchMedia('(max-width:720px),(pointer:coarse)');
   let frame=0,last=0,lastPaint=-Infinity,time=0,dirty=true,inView=true,geometry=null,desired=null,touchId=null,amount=0,px=0,py=0,paintCost=0;
   let tileMap=new Map(),visibleTiles=[],tileSize=0,previousHeight=0;
   const tileKey=(c,r)=>c+':'+r;
   function reconcile(g,cell,height){
     if(tileSize!==cell){tileMap.clear();tileSize=cell;}
     const first=Math.round(g.start/cell),next=new Map();
     const low=Math.max(0,first-2),high=Math.min(Math.ceil(height/cell),first+g.rows+2);
     for(let row=low;row<high;row++)for(let col=0;col<g.cols;col++){
       const key=tileKey(col,row),t=tileMap.get(key)||makeTile(col,row,time,cell,height);
       if(previousHeight!==height)t.alpha=tileTargets(t,time,cell,height,null).opacity;
       t.light=undefined;
       next.set(key,t);
     }
     for(const t of next.values())t.neighbors=[[t.col-1,t.row],[t.col+1,t.row],[t.col,t.row-1],[t.col,t.row+1]].map(([c,r])=>next.get(tileKey(c,r))).filter(Boolean);
     tileMap=next;visibleTiles=Array.from(next.values());previousHeight=height;
   }
   function allowed(){return !document.hidden&&!contrast.matches&&!forced.matches}
   function moving(){return !compact.matches&&inView&&allowed()&&!reduced.matches&&!saveData&&document.documentElement.dataset.motion==='playing'}
   function schedule(){if(!compact.matches&&!frame)frame=requestAnimationFrame(render)}
   function measure(){
     const r=pane.getBoundingClientRect(),cell=(compact.matches?23:30)*1.12;
     const scale=pane.offsetWidth?r.width/pane.offsetWidth:1;
     const factor=scale||1;
     const width=pane.clientWidth,height=pane.clientHeight;
     const top=Math.max(0,-r.top/factor-2*cell),bottom=Math.min(height,(window.innerHeight-r.top)/factor+2*cell);
     if(!width||bottom<=top||r.right<=0||r.left>=window.innerWidth){geometry=null;return false}
     const g=windowGrid(width,height,top,bottom,cell);
     if(!g.rows){geometry=null;return false}
     const h=g.rows*cell,w=g.cols*cell,budget=compact.matches?180000:650000;
     const ratio=Math.min(window.devicePixelRatio||1,compact.matches?.85:1.2,1500/w,1100/h,Math.sqrt(budget/(w*h)));
     const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
     if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
     canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.style.transform='translateY('+g.start+'px)';
     ctx.setTransform(W/w,0,0,H/h,0,0);
     geometry={...g,w,h,cell,left:r.left,top:r.top,scale:factor,pageHeight:height};
     reconcile(g,cell,height);
     return true;
   }
   // Render the same glass sprites progressively; never block the UI building an atlas.
   let atlas=null,building=null,buildTimer=0,accent=document.documentElement.dataset.vimoAccent||'purple';
   function buildAtlas(cell){
     if(building?.cell===cell)return;
     if(buildTimer)clearTimeout(buildTimer);
     const mobile=compact.matches,spriteSize=Math.ceil(cell*(mobile?1:1.4)),levels=mobile?33:49,min=-32,max=19,step=(max-min)/(levels-1);
     const strip=document.createElement('canvas');
     strip.width=spriteSize*levels;strip.height=spriteSize;
     const g=strip.getContext('2d');if(!g)return;
     const job={strip,spriteSize,levels,min,step,cell,index:0,pixel:0,image:g.createImageData(spriteSize,spriteSize)};
     building=job;
     function work(){
       buildTimer=0;
       if(building!==job)return;
       if(document.hidden){buildTimer=setTimeout(work,250);return}
       const deadline=performance.now()+4;
       do{
         const z=min+job.index*step;
         const end=Math.min(spriteSize*spriteSize,job.pixel+64);
         for(let j=job.pixel;j<end;j++){
           const x=j%spriteSize,y=Math.floor(j/spriteSize),rgba=glassPixel((x+.5)*cell/spriteSize,(y+.5)*cell/spriteSize,cell,z,accent);
           job.image.data.set(rgba,j*4);
         }
         job.pixel=end;
         if(job.pixel===spriteSize*spriteSize){
           g.putImageData(job.image,job.index*spriteSize,0);
           job.index++;job.pixel=0;
         }
       }while(job.index<levels&&performance.now()<deadline);
       if(job.index<levels){buildTimer=setTimeout(work,16);return}
       atlas=job;building=null;lastPaint=-Infinity;schedule();
     }
     buildTimer=setTimeout(work,16);
   }
   function paint(){
     const {w,h,cell,cols,rows,start}=geometry;
     if(!atlas||atlas.cell!==cell){buildAtlas(cell);return}
     ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=true;
     const {strip,spriteSize,levels,min,step}=atlas;
     const height=geometry.pageHeight,first=Math.round(start/cell);
     for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
       const t=tileMap.get(tileKey(col,first+row));
       if(!t||t.alpha<.004)continue;
       const x=col*cell,y=row*cell,ax=x+cell*.5,ay=start+y+cell*.5;
       const level=clamp((t.z+t.press-min)/step,0,levels-1),i=Math.floor(level),f=level-i;
       const u=ax/w,v=ay/height;
       const light=t.light??(t.light=.72+.28*Math.exp(-((u-.74)**2/.32+(v-.82)**2/.42)));
       // Uniform per-cell opacity; no global gradient mask.
       const alpha=t.alpha*light;
       ctx.globalAlpha=alpha*(1-f);
       ctx.drawImage(strip,i*spriteSize,0,spriteSize,spriteSize,x,y,cell,cell);
       if(f>.001&&i<levels-1){ctx.globalAlpha=alpha*f;ctx.drawImage(strip,(i+1)*spriteSize,0,spriteSize,spriteSize,x,y,cell,cell);}
     }
     ctx.globalAlpha=1;pane.dataset.rendered='true';
   }
   function render(now){
     frame=0;if(compact.matches||!allowed()||!inView){last=0;return}
     const active=moving(),interval=Math.max(compact.matches?1000/14:1000/24,Math.min(125,paintCost*3));
     if((active||dirty)&&now-lastPaint<interval-1){schedule();return}
     if(dirty){if(!measure()){last=0;return}dirty=false}
     if(!geometry)return;
     const dt=last?Math.min(100,now-last):16;last=now;
     if(active){
       time+=dt/1000;
       if(desired){
         const x=(desired.x-geometry.left)/geometry.scale,y=(desired.y-geometry.top)/geometry.scale;
         if(amount<.01){px=x;py=y}
         const a=1-Math.exp(-dt/82);px+=(x-px)*a;py+=(y-py)*a;
       }
       amount+=((desired?1:0)-amount)*(1-Math.exp(-dt/(desired?90:220)));
       if(!desired&&amount<.005)amount=0;
       const point=amount>.001?{x:px,y:py,amount}:null;
       const steps=Math.max(1,Math.ceil(dt/25));
       for(let i=0;i<steps;i++)advanceTiles(visibleTiles,time,dt/1000/steps,geometry.cell,geometry.pageHeight,point);
     }else{
       amount=0;desired=null;touchId=null;
       for(const t of visibleTiles)t.press=0;
     }
     const begin=performance.now();paint();lastPaint=now;paintCost=paintCost*.8+(performance.now()-begin)*.2;
     if(active)schedule();else last=0;
   }
   function invalidate(){dirty=true;lastPaint=-Infinity;schedule()}
   function sync(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;desired=null;touchId=null;amount=0;for(const t of visibleTiles)t.press=0;invalidate()}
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
   window.addEventListener('scroll',()=>{if(touchId!==null){desired=null;touchId=null}dirty=true;schedule()},{passive:true});
   window.addEventListener('resize',invalidate,{passive:true});
   if('ResizeObserver' in window){const observer=new ResizeObserver(invalidate);observer.observe(pane)}
   if('IntersectionObserver' in window){const visibility=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()});visibility.observe(pane)}
   document.addEventListener('vimo:theme',()=>{const next=document.documentElement.dataset.vimoAccent||'purple';if(next!==accent){accent=next;atlas=null;building=null;clearTimeout(buildTimer);delete pane.dataset.rendered;invalidate()}});
   document.addEventListener('spoti:motion',sync);document.addEventListener('visibilitychange',sync);
   for(const q of [reduced,contrast,forced,compact])q.addEventListener?.('change',sync);
   window.addEventListener('pagehide',()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0});
   window.addEventListener('pageshow',invalidate);
   invalidate();
 },{once:true});
})();
