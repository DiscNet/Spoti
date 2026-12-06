export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export function maskValue(r,g,b,mode){
 const light=(.2126*r+.7152*g+.0722*b)/255;
 if(mode==='light')return light;
 if(mode==='warm')return clamp((r-Math.max(g,b)*.82)/100);
 if(mode==='saturation')return (Math.max(r,g,b)-Math.min(r,g,b))/255;
 return 1;
}
export function glyphFor(r,g,b,chars){
 const light=clamp((.2126*r+.7152*g+.0722*b)/255);
 return chars[Math.min(chars.length-1,Math.floor(light*chars.length))]||' ';
}
export function outputSize(w,h,limit){
 const scale=Math.min(1,limit/Math.max(w,h));
 return [Math.max(2,Math.floor(w*scale/2)*2),Math.max(2,Math.floor(h*scale/2)*2)];
}
export function makeRenderer(){
 const base=document.createElement('canvas'),scratch=document.createElement('canvas'),sample=document.createElement('canvas');
 const bc=base.getContext('2d',{alpha:false}),sc=scratch.getContext('2d',{alpha:false}),gc=sample.getContext('2d',{willReadFrequently:true});
 function resize(c,w,h){if(c.width!==w||c.height!==h){c.width=w;c.height=h}}
 function avg(ctx,src,offsets,w,h){
  ctx.globalAlpha=1;ctx.drawImage(src,0,0,w,h);
  // Normalize each successive weighted sample to avoid darkening the image.
  let sum=1;
  for(const {dx,dy,scale,weight,cx,cy} of offsets){
   ctx.globalAlpha=weight/(sum+weight);sum+=weight;
   const sw=w*scale,sh=h*scale;
   ctx.drawImage(src,(w-sw)*cx+dx,(h-sh)*cy+dy,sw,sh);
  }
  ctx.globalAlpha=1;
 }
 return function render(video,target,s){
  if(video.readyState<2)return;
  const w=target.width,h=target.height,ctx=target.getContext('2d',{alpha:false}),nativeFilter='filter' in ctx;
  resize(base,w,h);bc.drawImage(video,0,0,w,h);
  ctx.globalAlpha=1;if(nativeFilter)ctx.filter='none';ctx.shadowBlur=0;ctx.drawImage(base,0,0);
  const amount=s.amount*Math.max(w,h)/720;
  if(!s.original&&amount>0&&s.blur!=='none'){
   const taps=8;
   if(s.blur==='gaussian'){
    // Native Gaussian when available; otherwise two Gaussian-weighted spatial passes.
    if(nativeFilter){ctx.filter='blur('+amount+'px)';ctx.drawImage(base,-amount,-amount,w+2*amount,h+2*amount);ctx.filter='none'}
    else{
     resize(scratch,w,h);const radius=amount*1.8;
     const offsets=axis=>Array.from({length:taps},(_,i)=>{const t=Math.ceil((i+1)/2)/4,sign=i%2?1:-1,d=sign*t*radius;return {dx:axis==='x'?d:0,dy:axis==='y'?d:0,scale:1+radius*2/Math.min(w,h),weight:Math.exp(-t*t*2),cx:.5,cy:.5}});
     avg(sc,base,offsets('x'),w,h);avg(ctx,scratch,offsets('y'),w,h);
    }
   }else if(s.blur==='motion'){
    const theta=s.angle*Math.PI/180,span=amount*2,zoom=1+2*span/Math.min(w,h);
    avg(ctx,base,Array.from({length:taps},(_,i)=>{const t=(i%2?1:-1)*Math.ceil((i+1)/2)/4;return {dx:Math.cos(theta)*span*t,dy:Math.sin(theta)*span*t,scale:zoom,weight:1,cx:.5,cy:.5}}),w,h);
   }else if(s.blur==='radial'){
    avg(ctx,base,Array.from({length:taps},(_,i)=>({dx:0,dy:0,scale:1+(i+1)/taps*amount/Math.max(w,h)*7,weight:1,cx:s.cx,cy:s.cy})),w,h);
   }
  }
  if(s.original||!s.ascii)return;
  const cols=Math.max(1,Math.min(s.cols,w)),cell=w/cols,rows=Math.max(1,Math.round(h/cell)),ch=h/rows;
  resize(sample,cols,rows);gc.drawImage(base,0,0,cols,rows);const pixels=gc.getImageData(0,0,cols,rows).data;
  const chars=Array.from(s.chars||'.e/+*=2').slice(0,32);
  if(s.layer==='pure'){ctx.fillStyle='#100e15';ctx.fillRect(0,0,w,h)}
  ctx.font=Math.max(1,cell*.95)+'px ui-monospace, Consolas, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.shadowColor=s.color==='custom'?s.ink:'#fff2db';ctx.shadowBlur=s.glow*Math.max(w,h)/720;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const i=4*(y*cols+x),r=pixels[i],g=pixels[i+1],b=pixels[i+2],m=maskValue(r,g,b,s.mask);
   if(m<=s.threshold)continue;
   const alpha=s.opacity*(s.mask==='all'?1:clamp((m-s.threshold)/Math.max(.05,1-s.threshold)*2.4));
   ctx.globalAlpha=alpha;ctx.fillStyle=s.color==='source'?'rgb('+r+','+g+','+b+')':s.color==='custom'?s.ink:'#fff3db';
   ctx.fillText(glyphFor(r,g,b,chars),(x+.5)*cell,(y+.5)*ch);
  }
  ctx.globalAlpha=1;ctx.shadowBlur=0;
 };
}
