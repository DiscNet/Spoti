(() => {
 'use strict';
 // Displacement source retained from the uploaded monochrome rib texture.
 const texture="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAABCAIAAAB8C6OkAAABa0lEQVR42mXTy43UQBRG4c/P8dvuWZADacByZkUWZDFhkAUrxAoJMoA9SwgB0EDTZlG6plpjlSzLss89969bhYcHcZU0NPTM9EzcssTaWNnYWJgZmRjoaCn5S80X7vlGyQW0dNwwsDIyB3DNHo5CEz0DIzU7Ow0/ecYP/6+GLr5MPkvQcttUYsqce2qqcP7MPd/DuaCIEHrGTO8pNpHT6mIV7JR85TnnEC7CuQufOcOuGfaIaIwGb2ipOFPzgTseoxbqSOPwOcjLdeBpB6dII5GLMHzkxK94s1NHaMdfY+RwwLcoN8V4dPR07Pyh5S2vqLiwRxp9pHE4J+Ap0164jV0eYjXgQsUnXsS8oaKhzdKbszE4ZfuY4GO0lmRqSs40vOcubNO9jdaG2L7lScLb9WBMAS8j0oqPvMyc00npY+SmgOfZnq6PyRjkhipmo+ENr2n5HWnU4Zywqdk1zng67MfgzQFPPdbhXPKOf/cyNraMTcyJAAAAAElFTkSuQmCC";
 function paintRibs(w,h,cssWidth,profile){
 const pixels=new Uint8ClampedArray(w*h*4);
 const pitch=cssWidth<720?22:36;
 const scale=cssWidth/w,extent=cssWidth;
 const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
 const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
 // Two curved caustic bands around a dark diagonal channel, based on the visual reference.
 // Each channel samples the same light field at a different refracted horizontal position.
 function field(u,v,channel){
   const arcA=.20+.87*v-.27*Math.sin(Math.PI*v);
   const arcB=.85-.42*v+.18*Math.sin(Math.PI*v);
   const d1=Math.abs(u-arcA),d2=Math.abs(u-arcB);
   const broadA=Math.exp(-d1*d1/.010),broadB=Math.exp(-d2*d2/.016);
   const coreA=Math.exp(-d1*d1/.0018),coreB=Math.exp(-d2*d2/.0027);
   const warm=Math.exp(-((u-arcA-.038)**2)/.0025)*Math.exp(-((v-.25)**2)/.14);
   const cool=Math.exp(-((u-arcB+.045)**2)/.004);
   const low=[13,10,21][channel];
   return low+broadA*[61,32,107][channel]+broadB*[49,32,96][channel]
     +coreA*[123,103,132][channel]+coreB*[100,124,139][channel]
     +warm*[70,14,4][channel]+cool*[3,31,51][channel];
 }
 for(let x=0;x<w;x++){
   const X=(x+.5)*scale;
   const t=(X/pitch)%1;
   // Original image profile: twelve ribs compressed into one horizontal strip.
   const sample=(X/(pitch*12)%1)*profile.length;
   const i=Math.floor(sample),f=sample-i;
   const m=profile[i%profile.length]*(1-f)+profile[(i+1)%profile.length]*f;
   const bend=(m-.5)*pitch*1.95+(t-.5)*pitch*.34;
   const facet=.24+.80*smooth(.04,.84,m);
   const edge=Math.exp(-((t-.89)**2)/.0022);
   const seam=Math.exp(-((t-.01)**2)/.0015)+Math.exp(-((t-1)**2)/.0015);
   for(let y=0;y<h;y++){
     const v=(y+.5)/h,base=X/extent;
     const r=field(base+(bend+pitch*.12)/extent,v,0);
     const g=field(base+bend/extent,v,1);
     const blue=field(base+(bend-pitch*.15)/extent,v,2);
     const energy=clamp((r+g+blue-44)/480);
     const bloom=(edge*44+Math.pow(clamp(m),4)*20)*energy;
     const shadow=1-.63*clamp(seam);
     const p=(y*w+x)*4;
     pixels[p]=clamp(r*facet*shadow+bloom*1.03,0,255);
     pixels[p+1]=clamp(g*facet*shadow+bloom*.88,0,255);
     pixels[p+2]=clamp(blue*facet*shadow+bloom*1.32,0,255);
     pixels[p+3]=255;
   }
 }
 return pixels;
}
 document.addEventListener('DOMContentLoaded',()=>{
   const pane=document.querySelector('.studio-fluted'),canvas=pane?.querySelector('canvas');
   const site=document.getElementById('site-content'),shelf=document.querySelector('.tool-shelf'),mast=document.querySelector('.mast');
   if(!pane||!canvas||!site||!shelf||!mast)return;
   const ctx=canvas.getContext('2d',{alpha:false});
   if(!ctx)return;
   const contrast=matchMedia('(prefers-contrast: more)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)'),forced=matchMedia('(forced-colors: active)');
   let profile=null,frame=0,lastKey='';
   function render(){
     frame=0;
     const height=Math.ceil(shelf.getBoundingClientRect().bottom-site.getBoundingClientRect().top);
     if(height>0)site.style.setProperty('--fluted-height',height+'px');
     if(!profile||contrast.matches||transparency.matches||forced.matches||document.hidden)return;
     const width=pane.clientWidth,h=pane.clientHeight;
     if(width<1||h<1)return;
     // Render only when dimensions change; capped pixel budget, no continuous animation loop.
     const ratio=Math.min(1.35,1280/width,360/h,window.devicePixelRatio||1);
     const W=Math.max(1,Math.round(width*ratio)),H=Math.max(1,Math.round(h*ratio));
     const key=[W,H,width].join(':');if(key===lastKey)return;
     try{
       canvas.width=W;canvas.height=H;
       const image=ctx.createImageData(W,H);
       image.data.set(paintRibs(W,H,width,profile));
       ctx.putImageData(image,0,0);
       pane.dataset.rendered='true';lastKey=key;
     }catch{delete pane.dataset.rendered;}
   }
   function schedule(){if(!frame)frame=requestAnimationFrame(render)}
   const image=new Image();
   image.onload=()=>{
     try{
       const strip=document.createElement('canvas');strip.width=image.naturalWidth;strip.height=1;
       const sample=strip.getContext('2d',{willReadFrequently:true});
       if(!sample)return;
       sample.drawImage(image,0,0,strip.width,1);
       const rgba=sample.getImageData(0,0,strip.width,1).data;
       profile=Float32Array.from({length:strip.width},(_,i)=>rgba[i*4]/255);
       schedule();
     }catch{/* CSS fallback remains visible. */}
   };
   image.src=texture;
   if('ResizeObserver' in window){const observer=new ResizeObserver(schedule);observer.observe(site);observer.observe(shelf);observer.observe(mast);}
   else window.addEventListener('resize',schedule,{passive:true});
   for(const query of [contrast,transparency,forced])query.addEventListener?.('change',schedule);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
   schedule();
 },{once:true});
})();
