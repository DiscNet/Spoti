import {clamp,tone,rgb} from './image-engine.js';
// Explicit pixel geometry, independent of fonts and platform glyph metrics.
// Dot, cross, horizontally divided outline, diagonal X, four perforations, solid.
export const GLYPHS=Object.freeze([
 ['0000000','0000000','0000000','0001000','0000000','0000000','0000000'],
 ['0001000','0001000','0001000','1111111','0001000','0001000','0001000'],
 ['1111111','1000001','1000001','1111111','1000001','1000001','1111111'],
 ['1100011','1110111','0111110','0001000','0111110','1110111','1100011'],
 ['1111111','1001001','1001001','1111111','1001001','1001001','1111111'],
 ['1111111','1111111','1111111','1111111','1111111','1111111','1111111']
].map(g=>Object.freeze(g)));
export function glyphLevel(value){const v=clamp(value);return v<.16?0:v<.34?1:v<.55?2:v<.72?3:v<.89?4:5}
const spectral=[[0,[12,16,31]],[.18,[35,48,113]],[.38,[86,70,223]],[.58,[102,135,255]],[.78,[60,238,255]],[1,[255,255,255]]];
function blend(a,b,t){return a.map((v,i)=>Math.round(v+(b[i]-v)*t))}
export function spectralColor(v){v=clamp(v);for(let i=1;i<spectral.length;i++){const [end,b]=spectral[i], [start,a]=spectral[i-1];if(v<=end)return blend(a,b,(v-start)/(end-start))}return [255,255,255]}
export function cellTone(r,g,b,o){
 const l=(.2126*r+.7152*g+.0722*b)/255,peak=Math.max(r,g,b)/255;
 // Preserve saturated blue/violet emitters that pure luminance would suppress.
 const t=tone(.68*l+.32*peak,o);
 return clamp((t-o.cutoff)/Math.max(.05,1-o.cutoff)*o.gain);
}
export function gridSize(w,h,columns){const scale=1800/Math.max(w,h),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));const cols=Math.max(1,Math.min(Math.round(columns),Math.max(1,Math.floor(260*w/h))));return {w:width,h:height,cols,rows:Math.max(1,Math.min(260,Math.round(cols*h/w)))}}
const css=c=>'rgb('+c.join(',')+')';
function make(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function blurLayer(ctx,layer,radius,alpha){
 if(alpha<=0)return;
 ctx.save();ctx.globalAlpha=alpha;
 if('filter' in ctx){ctx.filter='blur('+radius+'px)';ctx.drawImage(layer,0,0);ctx.filter='none'}
 else{
  // Bilinear down/up sampling supplies a portable low-pass approximation.
  const factor=Math.max(2,radius*2),small=make(Math.max(1,Math.round(layer.width/factor)),Math.max(1,Math.round(layer.height/factor))),sc=small.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(layer,0,0,small.width,small.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(small,0,0,layer.width,layer.height);
 }
 ctx.restore();
}
export function renderGlyphMatrix(bitmap,canvas,o){
 const {w,h,cols,rows}=gridSize(bitmap.width,bitmap.height,o.columns),sx=w/cols,sy=h/rows,pitch=Math.min(sx,sy);
 const sample=make(cols,rows),sc=sample.getContext('2d',{willReadFrequently:true});sc.fillStyle='#000';sc.fillRect(0,0,cols,rows);sc.imageSmoothingQuality='high';sc.drawImage(bitmap,0,0,cols,rows);const data=sc.getImageData(0,0,cols,rows).data;
 const core=make(w,h),cc=core.getContext('2d'),light=make(w,h),lc=light.getContext('2d'),emission=make(cols,rows),ec=emission.getContext('2d');
 const unit=pitch*o.size/7,mono=rgb(o.ink),coreColor=(t,src)=>o.palette==='mono'?blend(mono,[255,255,255],Math.pow(t,5)):o.palette==='source'?blend(src,[255,255,255],Math.pow(t,5)):spectralColor(t);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=(y*cols+x)*4,r=data[i],g=data[i+1],b=data[i+2],t=cellTone(r,g,b,o),k=glyphLevel(t),color=coreColor(t,[r,g,b]),bright=clamp(o.shadow+Math.pow(t,.8)*1.25),cx=(x+.5)*sx,cy=(y+.5)*sy;
  const ink=blend(color,[255,255,255],Math.pow(t,4)*.35),size=k===0?unit*.9:unit;
  const x0=cx-size*3.5,y0=cy-size*3.5;
  cc.globalAlpha=bright;cc.fillStyle=css(k===0?blend([70,88,126],color,t):ink);
  lc.globalAlpha=clamp(Math.pow(t,1.6));lc.fillStyle=css(color);
  for(let gy=0;gy<7;gy++){const row=GLYPHS[k][gy];for(let gx=0;gx<7;){if(row[gx]==='0'){gx++;continue}let end=gx+1;while(end<7&&row[end]==='1')end++;const xx=x0+gx*size,yy=y0+gy*size,ww=(end-gx)*size+.08;cc.fillRect(xx,yy,ww,size+.08);lc.fillRect(xx,yy,ww,size+.08);gx=end}}
  ec.fillStyle=css(color.map(v=>Math.round(v*Math.pow(t,1.7))));ec.fillRect(x,y,1,1);
 }
 canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');ctx.fillStyle='#020307';ctx.fillRect(0,0,w,h);
 // Wide chromatic emission plus short-range bloom, separate from sharp geometry.
 const field=make(w,h),fc=field.getContext('2d');fc.imageSmoothingEnabled=true;fc.imageSmoothingQuality='high';fc.drawImage(emission,0,0,w,h);
 ctx.globalCompositeOperation='lighter';
 blurLayer(ctx,field,pitch*1.8,clamp(o.bloom*.43));blurLayer(ctx,light,pitch*.6,clamp(o.bloom*.8));blurLayer(ctx,light,pitch*.16,clamp(o.bloom*.45));
 // Subtle channel displacement, not a full RGB glitch.
 if(o.fringe>0){for(const [color,offset] of [['#ff2770',-1],['#287aff',1]]){
  const tint=make(w,h),tc=tint.getContext('2d');tc.drawImage(light,0,0);tc.globalCompositeOperation='source-in';tc.fillStyle=color;tc.fillRect(0,0,w,h);
  ctx.globalAlpha=o.fringe*.32;ctx.drawImage(tint,offset*pitch*.12*o.fringe,0);
 }}
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 if(o.soft>0)blurLayer(ctx,core,pitch*.07*o.soft,1);else ctx.drawImage(core,0,0);
 return {mode:'glyph-matrix',meta:cols+' × '+rows+' símbolos · '+w+' × '+h+' px'};
}
