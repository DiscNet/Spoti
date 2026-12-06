import {clamp,tone,rgb} from './image-engine.js';
import {gridSize} from './glyph-matrix.js';
// Stable integer hash: adjusting the effect does not randomly reshuffle its code.
export function noise(x,y,seed=0,lane=0){let h=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(seed+lane*31,1274126177);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296}
export function tileTone(r,g,b,o){const l=(.2126*r+.7152*g+.0722*b)/255,peak=Math.max(r,g,b)/255;return clamp((tone(l*.8+peak*.2,o)-o.cutoff)/(1-o.cutoff)*o.gain)}
export function quantized(t,levels){return Math.round(clamp(t)*(Math.max(2,levels)-1))/(Math.max(2,levels)-1)}
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*clamp(t)));
export function paletteColor(t,src,o){
 const custom=o.palette==='custom',dark=rgb(custom?o.shadow:'#072345'),mid=rgb(custom?o.mid:'#328eaa'),light=rgb(custom?o.light:'#eefaff'),bg=rgb(custom?o.bg:'#020611');
 if(o.palette==='source'){const peak=Math.max(1,...src);return mix(mix(bg,src.map(v=>Math.round(v/peak*255)),Math.pow(t,.85)),[255,255,255],Math.pow(t,5))}
 return t<.35?mix(bg,dark,t/.35):t<.68?mix(dark,mid,(t-.35)/.33):mix(mid,light,(t-.68)/.32);
}
const css=v=>'rgb('+v.join(',')+')';
function make(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function layer(ctx,c,r,a,dx=0,dy=0){
 if(a<=0)return;ctx.save();ctx.globalAlpha=clamp(a);
 if('filter' in ctx){ctx.filter=r>0?'blur('+r+'px)':'none';ctx.drawImage(c,dx,dy)}
 else if(r>1){const scale=Math.max(2,r*1.6),small=make(Math.max(1,Math.round(c.width/scale)),Math.max(1,Math.round(c.height/scale)));const sc=small.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(c,0,0,small.width,small.height);ctx.imageSmoothingEnabled=true;ctx.drawImage(small,dx,dy,c.width,c.height)}
 else ctx.drawImage(c,dx,dy);ctx.restore();
}
export function renderDataMosaic(bitmap,canvas,o){
 const {w,h,cols,rows}=gridSize(bitmap.width,bitmap.height,o.columns),sx=w/cols,sy=h/rows,pitch=Math.min(sx,sy);
 const sample=make(cols,rows),sc=sample.getContext('2d',{willReadFrequently:true});sc.fillStyle='#000';sc.fillRect(0,0,cols,rows);sc.imageSmoothingQuality='high';sc.drawImage(bitmap,0,0,cols,rows);const data=sc.getImageData(0,0,cols,rows).data;
 const blocks=make(w,h),bc=blocks.getContext('2d'),type=make(w,h),tc=type.getContext('2d'),field=make(cols,rows),fc=field.getContext('2d'),bg=o.palette==='custom'?o.bg:'#020611';
 const chars=Array.from(o.chars||'08SX123456789%@').filter(c=>c.trim()&&c.codePointAt(0)>=32).slice(0,64);if(!chars.length)chars.push('8');
 tc.textAlign='center';tc.textBaseline='middle';tc.font=(pitch*o.size)+'px ui-monospace, Consolas, monospace';
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=4*(y*cols+x),src=[data[i],data[i+1],data[i+2]],t=tileTone(...src,o),q=quantized(t,o.levels),color=paletteColor(q,src,o),seed=o.seed;
  // Use the source intensity, not a drawn silhouette; coarse tiles remain square.
  fc.fillStyle=css(paletteColor(clamp(t*.9+.025),src,o));fc.fillRect(x,y,1,1);
  const left=x*sx,top=y*sy,gap=pitch*o.gap;
  if(q>0){bc.fillStyle=css(color);bc.globalAlpha=o.blocks*clamp(Math.pow(t,.68)*1.25);bc.fillRect(left+gap/2,top+gap/2,sx-gap+.08,sy-gap+.08)}
  const count=o.layout==='single'?1:o.layout==='mixed'?(noise(x,y,seed,1)>.45?2:1):2;
  for(let k=0;k<count;k++){
   const r=noise(x,y,seed,4+k),visibility=clamp((t-o['text-cutoff'])/Math.max(.05,1-o['text-cutoff'])*2);
   if(r>o.density*visibility)continue;
   const ch=chars[Math.floor(noise(x,y,seed,10+k)*chars.length)];
   // Bright tiles have darker printed codes; dim cells have cyan emission.
   let ink=o.textMode==='custom'?rgb(o.ink):o.textMode==='dark'?[17,56,72]:o.textMode==='light'?[224,250,255]:q>.68?[67,109,128]:[177,235,247];
   if(noise(x,y,seed,20+k)<o.variety)ink=mix(ink,noise(x,y,seed,24+k)>.5?[195,108,95]:[61,131,235],.62);
   tc.fillStyle=css(ink);tc.globalAlpha=o['text-opacity']*visibility*(.45+.55*noise(x,y,seed,30+k));
   tc.fillText(ch,left+sx*(k+.5)/count,top+sy*.52,sx/count*.94);
  }
 }
 canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const atmosphere=make(w,h),ac=atmosphere.getContext('2d');ac.imageSmoothingEnabled=true;ac.imageSmoothingQuality='high';ac.drawImage(field,0,0,w,h);
 layer(ctx,atmosphere,pitch*2.5,o.ambient);
 ctx.globalCompositeOperation='lighter';
 layer(ctx,blocks,pitch*o.radius,Math.min(1,o.bloom*.6));
 layer(ctx,blocks,pitch*o.radius*.36,Math.min(1,o.bloom*.45));
 if(o.fringe>0){const tint=make(w,h),cc=tint.getContext('2d');for(const [color,dir] of [['#205aff',1],['#54ffb4',-1]]){cc.globalCompositeOperation='source-over';cc.clearRect(0,0,w,h);cc.drawImage(blocks,0,0);cc.globalCompositeOperation='source-in';cc.fillStyle=color;cc.fillRect(0,0,w,h);layer(ctx,tint,pitch*.15,o.fringe*.24,dir*pitch*.12*o.fringe)}}
 ctx.globalCompositeOperation='source-over';layer(ctx,blocks,pitch*.055*o.soft,1);layer(ctx,type,pitch*.035*o.soft,1);
 // Fine display noise and horizontal scanline texture, independent of cell size.
 if(o.grain>0){const gw=Math.ceil(w/4),gh=Math.ceil(h/4),grain=make(gw,gh),gc=grain.getContext('2d'),pixels=gc.createImageData(gw,gh);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const i=4*(y*gw+x),v=noise(x,y,o.seed,51);pixels.data[i]=v>.5?63:0;pixels.data[i+1]=v>.5?104:0;pixels.data[i+2]=v>.5?140:0;pixels.data[i+3]=Math.round(Math.abs(v-.5)*2*o.grain*255)}gc.putImageData(pixels,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(grain,0,0,w,h);ctx.imageSmoothingEnabled=true}
 if(o.scan>0){ctx.fillStyle='rgba(0,0,0,'+o.scan+')';for(let y=0;y<h;y+=4)ctx.fillRect(0,y,w,1)}
 if(o.vignette>0){const r=Math.hypot(w,h)/2,g=ctx.createRadialGradient(w*.5,h*.5,r*.3,w*.5,h*.5,r);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,'+o.vignette+')');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
 return {mode:'data-mosaic',meta:cols+' × '+rows+' blocos · '+w+' × '+h+' px'};
}
