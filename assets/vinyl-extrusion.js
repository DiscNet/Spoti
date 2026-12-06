/* Violet vinyl / grain extrusion. The artwork is generated from the actual
   platter's circular coordinate system, not a detached reference image.
   Fixed light-space ribbons inherit the deck's existing perspective and tilt. */
const TAU=Math.PI*2;
const point=(r,a)=>[50+r*Math.cos(a),50+r*Math.sin(a)];
const rad=a=>a*Math.PI/180;
export const ribbons=Object.freeze([
 {r:47.3,inner:43.3,start:88,end:161,length:43,tint:0},
 {r:39.5,inner:34.8,start:70,end:146,length:37,tint:1},
 {r:46.8,inner:42.6,start:13,end:69,length:34,tint:2},
 {r:31.9,inner:27.4,start:46,end:117,length:29,tint:1},
 {r:45.0,inner:40.5,start:59,end:102,length:47,tint:2}
].map(Object.freeze));
export function ribbonBounds(b){
 const from=rad(b.start),to=rad(b.end);
 const [x0,y0]=point(b.r,from),[x1,y1]=point(b.r,to);
 const bottom=from<=Math.PI/2&&to>=Math.PI/2?50+b.r:Math.max(y0,y1);
 return {from,to,x0,y0,x1,y1,bottom};
}
export function grainAt(x,y){
 let n=Math.imul(x+1,374761393)^Math.imul(y+1,668265263);
 n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
const inks=[
 ['#e4c7ff','#a468e7','#5020a3','#311064'],
 ['#f1dcff','#ba7cf7','#6526c4','#3b167d'],
 ['#d8b4ff','#9954ed','#4915a8','#230d55']
];
function drawExtrusion(canvas,width){
 const height=Math.ceil(width*1.48),ctx=canvas.getContext('2d');if(!ctx)return;
 canvas.width=width;canvas.height=height;
 const scale=width/100;
 const scratch=document.createElement('canvas');scratch.width=width;scratch.height=height;
 const layer=scratch.getContext('2d',{willReadFrequently:true});if(!layer)return;
 for(const b of ribbons){
   const {from,to,x0,y0,x1,y1,bottom}=ribbonBounds(b);
   const [i0,j0]=point(b.inner,from),[i1,j1]=point(b.inner,to);
   layer.setTransform(1,0,0,1,0,0);layer.clearRect(0,0,width,height);
   layer.setTransform(scale,0,0,scale,0,0);
   // Sweep the curved outer groove along the local downward axis. Each
   // curtain is a continuous face capped by a real annular segment.
   const path=new Path2D();path.moveTo(x0,y0);
   path.arc(50,50,b.r,from,to,false);
   path.lineTo(x1,y1+b.length);
   path.arc(50,50+b.length,b.r,to,from,true);
   path.closePath();
   const colors=inks[b.tint],left=Math.min(x0,x1),right=Math.max(x0,x1);
   const face=layer.createLinearGradient(left,0,Math.max(left+.5,right),0);
   face.addColorStop(0,colors[0]);face.addColorStop(.18,colors[1]);face.addColorStop(.67,colors[2]);face.addColorStop(1,colors[3]);
   layer.globalAlpha=.88;layer.fillStyle=face;layer.fill(path);layer.globalAlpha=1;
   // Lengthwise dissolution. Pixel grain is added after compositing so
   // it continues smoothly through the transparent tail, not in a flat overlay.
   layer.globalCompositeOperation='destination-in';
   const fade=layer.createLinearGradient(0,Math.min(y0,y1)-1,0,bottom+b.length);
   fade.addColorStop(0,'rgba(255,255,255,.98)');fade.addColorStop(.30,'rgba(255,255,255,.85)');
   fade.addColorStop(.57,'rgba(255,255,255,.48)');fade.addColorStop(.83,'rgba(255,255,255,.10)');fade.addColorStop(1,'rgba(255,255,255,0)');
   layer.fillStyle=fade;layer.fillRect(0,0,100,148);layer.globalCompositeOperation='source-over';
   // Upper cap: thin concentric arcs continue the existing vinyl grooves.
   const cap=new Path2D();cap.moveTo(x0,y0);cap.arc(50,50,b.r,from,to,false);
   cap.lineTo(i1,j1);cap.arc(50,50,b.inner,to,from,true);cap.closePath();
   const capLight=layer.createLinearGradient(left,0,Math.max(left+.5,right),0);
   capLight.addColorStop(0,'#e7d1ff');capLight.addColorStop(.42,colors[1]);capLight.addColorStop(1,colors[2]);
   layer.globalAlpha=.78;layer.fillStyle=capLight;layer.fill(cap);
   layer.globalAlpha=.56;layer.strokeStyle='#edceff';layer.lineWidth=.21;
   layer.beginPath();layer.arc(50,50,b.r,from,to,false);layer.stroke();
   layer.globalAlpha=1;ctx.drawImage(scratch,0,0);
 }
 // Fine fixed grain (no animated noise or SVG filter per frame).
 const im=ctx.getImageData(0,0,width,height),d=im.data;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const p=(y*width+x)*4,a=d[p+3];if(!a)continue;
   const n=grainAt(x,y)-.5,grain=n*67;
   d[p]=Math.max(0,Math.min(255,d[p]+grain));
   d[p+1]=Math.max(0,Math.min(255,d[p+1]+grain*.78));
   d[p+2]=Math.max(0,Math.min(255,d[p+2]+grain*.58));
   // More porous near the fading ends, with opaque crisp leading arcs.
   d[p+3]=Math.max(0,Math.min(255,a+n*(a<175?96:23)));
 }
 ctx.putImageData(im,0,0);
}
function mount(){
 const platter=document.querySelector('#panel-spotify .platter'),vinyl=platter?.querySelector('.vinyl');
 if(!platter||!vinyl||platter.querySelector('.vinyl-extrusion'))return;
 const canvas=document.createElement('canvas');canvas.className='vinyl-extrusion';canvas.setAttribute('aria-hidden','true');
 if(!canvas.getContext('2d'))return;
 vinyl.after(canvas);
 let last=0,frame=0;
 const refresh=()=>{
   frame=0;const w=platter.clientWidth;if(!w)return;
   const cap=matchMedia('(max-width:720px)').matches?400:640;
   const size=Math.min(cap,Math.max(160,Math.round(w*Math.min(devicePixelRatio||1,1.5)/16)*16));
   if(size===last)return;
   try{drawExtrusion(canvas,size);last=size;canvas.dataset.rendered='true'}catch{canvas.hidden=true}
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(refresh)};
 if('ResizeObserver' in window)new ResizeObserver(schedule).observe(platter);
 else window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('spoti:tool',schedule);schedule();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
}
