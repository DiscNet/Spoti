(() => {
 'use strict';
 // Original uploaded texture, retained as the optical profile.
 const texture="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAABCAIAAAB8C6OkAAABa0lEQVR42mXTy43UQBRG4c/P8dvuWZADacByZkUWZDFhkAUrxAoJMoA9SwgB0EDTZlG6plpjlSzLss89969bhYcHcZU0NPTM9EzcssTaWNnYWJgZmRjoaCn5S80X7vlGyQW0dNwwsDIyB3DNHo5CEz0DIzU7Ow0/ecYP/6+GLr5MPkvQcttUYsqce2qqcP7MPd/DuaCIEHrGTO8pNpHT6mIV7JR85TnnEC7CuQufOcOuGfaIaIwGb2ipOFPzgTseoxbqSOPwOcjLdeBpB6dII5GLMHzkxK94s1NHaMdfY+RwwLcoN8V4dPR07Pyh5S2vqLiwRxp9pHE4J+Ap0164jV0eYjXgQsUnXsS8oaKhzdKbszE4ZfuY4GO0lmRqSs40vOcubNO9jdaG2L7lScLb9WBMAS8j0oqPvMyc00npY+SmgOfZnq6PyRjkhipmo+ENr2n5HWnU4Zywqdk1zng67MfgzQFPPdbhXPKOf/cyNraMTcyJAAAAAElFTkSuQmCC";
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 function smooth(a,b,n){const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}
 function createMaterial(w,h,cssWidth,profile){
 const mobile=cssWidth<=720,pitch=mobile?22:36,fw=Math.max(mobile?64:96,Math.min(mobile?112:192,Math.round(w*.48))),fh=mobile?40:56;
 const field=new Float32Array(fw*fh*3);
 const xMap=new Float32Array(w*3),yMap=new Float32Array(w),facet=new Float32Array(w),edge=new Float32Array(w),seam=new Float32Array(w),lightGroove=new Float32Array(w),lightRim=new Float32Array(w),lightFacet=new Float32Array(w);
 // Fixed physical rib profile. The light moves; the glass geometry does not.
 for(let x=0;x<w;x++){
   const X=(x+.5)*cssWidth/w,t=(X/pitch)%1,p=(X/(pitch*12)%1)*profile.length;
   const i=Math.floor(p),f=p-i,m=profile[i%profile.length]*(1-f)+profile[(i+1)%profile.length]*f;
   const bend=(m-.5)*pitch*4.25+(t-.5)*pitch*.54;
   for(let c=0;c<3;c++)xMap[x*3+c]=clamp((X+bend+[.055,0,-.065][c]*pitch)/cssWidth)*(fw-1);
   yMap[x]=(m-.5)*.19+Math.sin(t*Math.PI*2)*.037;
   facet[x]=.22+.92*smooth(.06,.94,m);
   edge[x]=Math.exp(-((t-.88)**2)/.0035);
   seam[x]=1-.72*clamp(Math.exp(-((t-.015)**2)/.002)+Math.exp(-((t-.99)**2)/.002));
   // Fixed asymmetric rib highlights and the recessed shoulder, resolved before rasterization.
   const s=Math.min(t,1-t);
   lightGroove[x]=Math.exp(-((s/.075)**2))*.78+Math.exp(-(((t-.18)/.115)**2))*.42;
   lightRim[x]=Math.exp(-(((t-.84)/.085)**2))*.92+Math.exp(-(((t-.69)/.20)**2))*.16;
   lightFacet[x]=.20+.80*smooth(.04,.92,m);
 }
 // Plum, muted violet, mauve and lilac, sampled from Spoti's visual system.
 const palette=[[113,77,151],[157,116,205],[213,182,255],[153,111,169],[116,89,144]];
 const lightPalette=[[199,173,230],[172,129,219],[231,209,251],[205,162,220],[160,143,204]];
 const blobs=[ [.20,.32,.23,.28,.14,.09,.0], [.68,.26,.21,.26,.18,.15,1.4], [.87,.71,.19,.32,.18,.13,2.7], [.42,.82,.24,.28,.19,.12,4.0], [.54,.12,.15,.20,.16,.09,5.2] ];
 function sample(u,v,c){
   const x=Math.floor(u),y=Math.floor(v),dx=u-x,dy=v-y,xx=Math.min(fw-1,x+1),yy=Math.min(fh-1,y+1);
   const a=field[(y*fw+x)*3+c],b=field[(y*fw+xx)*3+c],d=field[(yy*fw+x)*3+c],e=field[(yy*fw+xx)*3+c];
   return (a+(b-a)*dx)*(1-dy)+(d+(e-d)*dx)*dy;
 }
 const schemes={
  purple:{dark:palette,light:lightPalette,base:[21,18,27],floor:[248,245,253],rim:[250,247,255],groove:[108,78,151],spill:[12,8,19]},
  green:{dark:[[46,117,79],[74,155,111],[159,221,183],[95,143,121],[67,119,99]],light:[[176,219,195],[130,190,158],[216,240,226],[172,215,186],[150,190,171]],base:[15,25,20],floor:[244,251,247],rim:[247,255,250],groove:[65,124,91],spill:[8,18,12]},
  wine:{dark:[[128,55,79],[174,88,112],[232,155,177],[150,85,104],[128,66,91]],light:[[230,187,201],[207,147,169],[250,222,229],[225,174,194],[207,158,176]],base:[28,16,22],floor:[253,245,248],rim:[255,247,250],groove:[146,70,101],spill:[22,8,15]}
 };
 return function render(time,out,spill,lightTheme=false,accent='purple'){
   const scheme=schemes[accent]||schemes.purple,base=scheme.base,floor=scheme.floor,rimColor=scheme.rim,grooveColor=scheme.groove,spillColor=scheme.spill;
   const phase=time*.22,colors=lightTheme?scheme.light:scheme.dark;
   const moving=blobs.map(([x,y,rx,ry,ax,ay,p],i)=>[x+ax*Math.sin(phase*(1+i*.085)+p),y+ay*Math.cos(phase*(.85+i*.11)+p*1.3),rx*(1+.21*Math.sin(phase*1.3+p)),ry*(1+.18*Math.cos(phase*.8+p))]);
   for(let y=0;y<fh;y++){
     const v=y/(fh-1),warpX=.105*Math.sin(v*6.1+phase*1.3)+.045*Math.sin(v*12.3-phase*.8);
     for(let x=0;x<fw;x++){
       const u=x/(fw-1),U=u+warpX+.045*Math.sin(u*7.2+v*5+phase),V=v+.13*Math.sin(u*6.6-phase*.92)+.05*Math.sin(u*12+v*3+phase*1.2);
       let r=0,g=0,b=0,total=0;
       for(let i=0;i<moving.length;i++){
         const [cx,cy,rx,ry]=moving[i],dx=(U-cx)/rx,dy=(V-cy)/ry;
         const weight=Math.exp(-(dx*dx+dy*dy)*1.6);
         total+=weight;r+=colors[i][0]*weight;g+=colors[i][1]*weight;b+=colors[i][2]*weight;
       }
       // Soft liquid boundaries merge on contact, then separate as the fields move.
       const strength=smooth(.12,.84,total),normal=Math.max(.001,total),p=(y*fw+x)*3;
       const highlight=smooth(.78,1.55,total)*34;
       // A shared plum ambient floor; illumination changes, never transparency.
       if(lightTheme){
         const a=.12+.88*strength;
         field[p]=floor[0]+(r/normal-floor[0])*a;
         field[p+1]=floor[1]+(g/normal-floor[1])*a;
         field[p+2]=floor[2]+(b/normal-floor[2])*a;
       }else{
         field[p]=base[0]+(r/normal*1.02+highlight)*strength;
         field[p+1]=base[1]+(g/normal*1.02+highlight)*strength;
         field[p+2]=base[2]+(b/normal*1.02+highlight)*strength;
       }
     }
   }
   for(let y=0;y<h;y++){
     const v=(y+.5)/h;
     for(let x=0;x<w;x++){
       const yy=clamp(v+yMap[x])*(fh-1);
       const r=sample(xMap[x*3],yy,0),g=sample(xMap[x*3+1],yy,1),b=sample(xMap[x*3+2],yy,2);
       const energy=clamp((r+g+b-38)/430),light=(edge[x]*48+Math.max(0,facet[x]-.65)*23)*energy;
       const mult=facet[x]*seam[x],p=(y*w+x)*4;
       // Keep the dark grooves readable against the same ambient floor as the page.
       if(lightTheme){
         const groove=clamp(lightGroove[x]),rim=clamp(lightRim[x]),facetMix=lightFacet[x];
         const diffuse=.50+.40*facetMix,shadow=groove*(.34+.12*facetMix);
         const rr=rimColor[0]+(r-rimColor[0])*diffuse,gg=rimColor[1]+(g-rimColor[1])*diffuse,bb=rimColor[2]+(b-rimColor[2])*diffuse;
         // Purple-gray shadow at the recessed rib, white glint on the opposite face.
         out[p]=clamp(rr+(grooveColor[0]-rr)*shadow+(255-rr)*rim*.86,0,255);
         out[p+1]=clamp(gg+(grooveColor[1]-gg)*shadow+(255-gg)*rim*.86,0,255);
         out[p+2]=clamp(bb+(grooveColor[2]-bb)*shadow+(255-bb)*rim*.86,0,255);
       }else{
         out[p]=clamp(base[0]+(r-base[0])*mult+light*(.7+r/255),0,255);
         out[p+1]=clamp(base[1]+(g-base[1])*mult+light*(.7+g/255),0,255);
         out[p+2]=clamp(base[2]+(b-base[2])*mult+light*(.8+b/255),0,255);
       }
       out[p+3]=255;
     }
   }
   // Continue the same moving illumination below the glass, averaged over whole ribs.
   // This is a separate ambient reflection; the glass itself remains fully opaque.
   if(spill){
     const radius=Math.max(2,Math.round(pitch/cssWidth*w*1.5));
     for(let i=0;i<spill.length;i++){
       const cx=Math.round(i/(spill.length-1)*(w-1));let r=0,g=0,b=0,n=0;
       for(let y=Math.max(0,h-4);y<h;y++)for(let x=Math.max(0,cx-radius);x<=Math.min(w-1,cx+radius);x++){
         const p=(y*w+x)*4;r+=out[p];g+=out[p+1];b+=out[p+2];n++;
       }
       // Match the constant tint on the glass surface (31%).
       spill[i]=lightTheme?[Math.round(r/n*.97+rimColor[0]*.03),Math.round(g/n*.97+rimColor[1]*.03),Math.round(b/n*.97+rimColor[2]*.03)]:[Math.round(r/n*.69+spillColor[0]*.31),Math.round(g/n*.69+spillColor[1]*.31),Math.round(b/n*.69+spillColor[2]*.31)];
     }
   }
 };
}
 // The same material runs in a worker or in the compatibility path.
 if(typeof document==='undefined'){
   let material=null,w=0,h=0,epoch=0;
   self.onmessage=({data:m})=>{
     try{
       if(m.type==='init'){w=m.w;h=m.h;epoch=m.epoch;material=createMaterial(w,h,m.cssWidth,m.profile);return;}
       if(m.type!=='frame'||!material||m.epoch!==epoch)return;
       const begin=performance.now(),pixels=new Uint8ClampedArray(w*h*4),spill=m.spill?Array.from({length:9},()=>[21,18,27]):null;
       material(m.time,pixels,spill,m.lightTheme,m.accent);
       self.postMessage({type:'frame',epoch,w,h,lightTheme:!!m.lightTheme,accent:m.accent,pixels:pixels.buffer,spill,cost:performance.now()-begin},[pixels.buffer]);
     }catch{self.postMessage({type:'failed'})}
   };
   return;
 }
 document.addEventListener('DOMContentLoaded',()=>{
   const pane=document.querySelector('.studio-fluted'),canvas=pane?.querySelector('canvas');
   const site=document.getElementById('site-content'),header=document.getElementById('studio-header'),topbar=header?.querySelector('.studio-topbar');
   if(!pane||!canvas||!site||!header)return;
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)return;
   const contrast=matchMedia('(prefers-contrast: more)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
   const saveData=navigator.connection?.saveData,compact=matchMedia('(max-width:720px),(pointer:coarse)');
   const spill=Array.from({length:9},()=>[21,18,27]);
   let profile=null,frame=0,lastKey='',draw=null,imageData=null,visible=true,dirty=true,elapsed=0,lastTick=0,lastPaint=-Infinity,lastSpill=-Infinity,paintCost=0,needsBounds=true,worker=null,pending=false,epoch=0,timeout=0,cssWidth=0;
   function allowed(){return !document.hidden&&!contrast.matches&&!transparency.matches&&!forced.matches}
   function moving(){return !compact.matches&&allowed()&&visible&&!saveData&&!reduced.matches&&document.documentElement.dataset.motion==='playing'}
   function syncBounds(){
     const bounds=site.getBoundingClientRect();
     const siteTop=bounds.top;
     const scale=site.offsetWidth?bounds.width/site.offsetWidth:1;
     const height=Math.ceil((header.getBoundingClientRect().bottom-siteTop)/(scale||1));
     const barEnd=Math.ceil(((topbar?.getBoundingClientRect().bottom??siteTop)-siteTop)/(scale||1));
     for(const [name,value] of [['--fluted-height',height],['--studio-topbar-end',barEnd]]){
       if(value>0&&site.style.getPropertyValue(name)!==value+'px')site.style.setProperty(name,value+'px');
     }
   }
   function reflect(rgb,now){
     const stops=rgb.map((c,i)=>'rgb('+c.join(',')+') '+(i/(rgb.length-1)*100)+'%');
     site.style.setProperty('--fluted-spill','linear-gradient(90deg,'+stops.join(',')+')');lastSpill=now;
   }
   function fallback(){
     clearTimeout(timeout);worker?.terminate();worker=null;pending=false;lastKey='';draw=null;dirty=true;paintCost=0;
     pane.dataset.renderer='main';schedule();
   }
   try{
     if(typeof Worker==='function'){
       worker=new Worker('/fluted.js?v=accent1');
       pane.dataset.renderer='worker';
       worker.onerror=fallback;
       worker.onmessage=({data:m})=>{
         if(m.type==='failed'){fallback();return}
         if(m.type!=='frame'||m.epoch!==epoch)return;
         clearTimeout(timeout);pending=false;
         if(!allowed()||!visible){dirty=true;return}
         if(m.lightTheme!==(document.documentElement.dataset.vimoTheme==='light')||m.accent!==(document.documentElement.dataset.vimoAccent||'purple')){dirty=true;schedule();return}
         try{
           ctx.putImageData(new ImageData(new Uint8ClampedArray(m.pixels),m.w,m.h),0,0);
           if(m.spill)reflect(m.spill,performance.now());
           pane.dataset.rendered='true';document.dispatchEvent(new Event('spoti:fluted-frame'));
           paintCost=paintCost*.8+m.cost*.2;
         }catch{fallback();return}
         if(moving()||dirty)schedule();
       };
     }
   }catch{worker=null}
   if(!worker)pane.dataset.renderer='main';
   function resize(){
     const width=pane.clientWidth,h=pane.clientHeight;if(width<1||h<1||!profile)return false;
     const mobile=matchMedia('(max-width:720px)').matches,budget=mobile?30000:100000;
     const ratio=Math.min(mobile?.85:1.1,800/width,200/h,Math.sqrt(budget/(width*h)));
     const W=Math.max(1,Math.floor(width*ratio)),H=Math.max(1,Math.floor(h*ratio));
     const key=[W,H,width].join(':');
     if(key===lastKey&&(worker||draw))return true;
     canvas.width=W;canvas.height=H;cssWidth=width;lastKey=key;
     epoch++;pending=false;clearTimeout(timeout);
     if(worker){worker.postMessage({type:'init',w:W,h:H,cssWidth:width,profile,epoch});}
     else {draw=createMaterial(W,H,width,profile);imageData=ctx.createImageData(W,H);}
     dirty=true;return true;
   }
   function schedule(){if(!frame)frame=requestAnimationFrame(render)}
   function render(now){
     frame=0;
     if(needsBounds){syncBounds();needsBounds=false}
     if(!allowed()||!visible){lastTick=0;return}
     if(!profile||((!lastKey||dirty)&&!resize()))return;
     const active=moving();
     if(active){if(lastTick)elapsed+=Math.min((now-lastTick)/1000,.12);lastTick=now}else lastTick=0;
     const interval=Math.max(cssWidth<=720?1000/16:1000/24,Math.min(125,paintCost*(worker?1.7:3)));
     if(!pending&&(dirty||(active&&now-lastPaint>=interval-1))){
       const updateSpill=dirty||now-lastSpill>=350;
       try{
         lastPaint=now;dirty=false;
         if(worker){
           pending=true;worker.postMessage({type:'frame',epoch,time:elapsed,spill:updateSpill,lightTheme:document.documentElement.dataset.vimoTheme==='light',accent:document.documentElement.dataset.vimoAccent||'purple'});
           timeout=setTimeout(fallback,2500);
         }else{
           const begin=performance.now();draw(elapsed,imageData.data,updateSpill?spill:null,document.documentElement.dataset.vimoTheme==='light',document.documentElement.dataset.vimoAccent||'purple');ctx.putImageData(imageData,0,0);
           if(updateSpill)reflect(spill,now);
           pane.dataset.rendered='true';document.dispatchEvent(new Event('spoti:fluted-frame'));paintCost=paintCost*.8+(performance.now()-begin)*.2;
         }
       }catch{fallback();return}
     }
     if(active)schedule();
   }
   function invalidate(){needsBounds=true;dirty=true;schedule()}
   function sync(){lastTick=0;if(frame){cancelAnimationFrame(frame);frame=0}if(allowed())schedule()}
   const image=new Image();
   image.onload=()=>{
     try{
       const strip=document.createElement('canvas');strip.width=image.naturalWidth;strip.height=1;
       const sample=strip.getContext('2d',{willReadFrequently:true});if(!sample)return;
       sample.drawImage(image,0,0,strip.width,1);
       const rgba=sample.getImageData(0,0,strip.width,1).data;
       profile=Float32Array.from({length:strip.width},(_,i)=>rgba[i*4]/255);
       invalidate();
     }catch{/* CSS fallback remains visible. */}
   };
   image.src=texture;
   if('ResizeObserver' in window){const observer=new ResizeObserver(invalidate);observer.observe(header);if(topbar)observer.observe(topbar);}
   else window.addEventListener('resize',invalidate,{passive:true});
   if('IntersectionObserver' in window){const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});observer.observe(pane);}
   for(const query of [contrast,transparency,forced,reduced,compact])query.addEventListener?.('change',()=>{dirty=true;sync()});
   document.addEventListener('visibilitychange',sync);
   document.addEventListener('vimo:theme',()=>{dirty=true;lastSpill=-Infinity;delete pane.dataset.rendered;schedule()});
   document.addEventListener('spoti:motion',sync);
   window.addEventListener('pagehide',()=>{if(frame)cancelAnimationFrame(frame);frame=0;lastTick=0;clearTimeout(timeout)});
   window.addEventListener('pageshow',()=>{if(pending){pending=false;lastKey='';epoch++}invalidate()});
   invalidate();
 },{once:true});
})();
