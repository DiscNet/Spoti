import {clamp,rgb,luminance} from './image-engine.js';
import {noise} from './data-mosaic.js';
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,t)=>{const v=clamp((t-a)/Math.max(.00001,b-a));return v*v*(3-2*v)};
const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],clamp(t)));
export function dimensions(ratio,max,bitmap){
 const r=bitmap?bitmap.width/bitmap.height:ratio.split(':').map(Number).reduce((a,b)=>a/b);
 return r>=1?[max,Math.max(1,Math.round(max/r))]:[Math.max(1,Math.round(max*r)),max];
}
export function boundary(x,o){
 // Low left shoulder, descending central staircase, raised right shelf.
 const base=.49+(x-.5)*o.slope+Math.sin((x-.13)*Math.PI*1.55)*o.wave*.44;
 return clamp(base+o.edge-.49,.02,.98);
}
export function maskAt(x,y,o,cols,rows){
 const sx=(Math.floor(x*cols)+.5)/cols,sy=(Math.floor(y*rows)+.5)/rows;
 const xx=lerp(x,sx,o.steps),yy=lerp(y,sy,o.steps);
 const edge=boundary(xx,o),f=Math.max(.001,o.feather);
 const primary=smooth(edge-f,edge+f,yy);
 // Second chromatic corner; remains spatially separate from the lower field.
 const corner=smooth(.80,.99,xx)* (1-smooth(.05,.24,yy));
 return Math.max(primary,corner);
}
function field(x,y,p,o){
 const warm=Math.exp(-((x-.06)**2/.105+(y-.47)**2/.045)*(1.5-o.softness*.9));
 const coral=Math.exp(-((x-.29)**2/.055+(y-.59)**2/.055)*(1.5-o.softness*.9));
 const green=Math.exp(-((x-.9)**2/.19+(y-.43)**2/.09)*(1.5-o.softness*.9));
 const navy=smooth(.46,1,y)*smooth(.16,.76,x);
 let c=mix(p.cyan,p.dark,navy*.94);
 c=mix(c,p.green,green*.98);c=mix(c,p.coral,coral*.9);c=mix(c,p.warm,warm*.94);
 c=mix(c,p.green,smooth(.75,1,x)*(1-smooth(.02,.22,y)));
 return c;
}
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const css=a=>'rgb('+a.map(Math.round).join(',')+')';
export function renderPixelGradient(bitmap,canvas,o){
 const fromImage=o.source==='image';if(fromImage&&!bitmap)throw Error('Selecione uma imagem para aplicar o efeito.');
 // Work at a bounded field resolution, then apply high-resolution grain separately.
 const [w,h]=dimensions(o.ratio,Math.min(3600,Math.max(1800,o.resolution)),fromImage?bitmap:null);
 const [fw,fh]=dimensions(o.ratio,Math.min(720,Math.max(w,h)),fromImage?bitmap:null);
 const cols=Math.max(1,Math.min(o.columns,Math.floor(180*w/h)||1)),rows=Math.max(1,Math.min(180,Math.round(cols*h/w)));
 const p={paper:rgb(o.paper),green:rgb(o.green),cyan:rgb(o.cyan),warm:rgb(o.warm),coral:rgb(o.coral),dark:rgb(o.dark)};
 const low=make(fw,fh),lc=low.getContext('2d'),pixels=lc.createImageData(fw,fh);
 let src=null,tiles=null;
 if(fromImage){const s=make(fw,fh),sc=s.getContext('2d',{willReadFrequently:true});sc.fillStyle=o.paper;sc.fillRect(0,0,fw,fh);sc.drawImage(bitmap,0,0,fw,fh);src=sc.getImageData(0,0,fw,fh).data;const t=make(cols,rows),tc=t.getContext('2d',{willReadFrequently:true});tc.drawImage(s,0,0,cols,rows);tiles=tc.getImageData(0,0,cols,rows).data}
 for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
  const u=(x+.5)/fw,v=(y+.5)/fh,cx=Math.min(cols-1,Math.floor(u*cols)),cy=Math.min(rows-1,Math.floor(v*rows)),px=(cx+.5)/cols,py=(cy+.5)/rows,i=4*(y*fw+x);
  let c,m;
  if(fromImage){const ti=4*(cy*cols+cx),a=[src[i],src[i+1],src[i+2]],b=[tiles[ti],tiles[ti+1],tiles[ti+2]];c=mix(a,b,o.pixel);const l=lerp(luminance(...a),luminance(...b),o.steps),f=Math.max(.001,o.feather);m=1-smooth(o.threshold-f,o.threshold+f,l);}
  else{c=field(lerp(u,px,o.pixel),lerp(v,py,o.pixel),p,o);m=maskAt(u,v,o,cols,rows);}
  const paper=mix(p.paper,[255,255,255],.07*(1-v));
  const edge=smooth(.01,.22,m)*(1-smooth(.4,.92,m));
  c=mix(c,p.green,edge*.7*(fromImage?0:1));
  c=mix(paper,c,m);
  for(let k=0;k<3;k++)pixels.data[i+k]=c[k];pixels.data[i+3]=255;
 }
 lc.putImageData(pixels,0,0);canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');
 // Staircase contours are sampled directly at output cell boundaries when feather=0.
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(low,0,0,w,h);
 const dx=w/cols,dy=h/rows;
 if(o.variation>0){for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const n=noise(x,y,o.seed,6);ctx.globalAlpha=Math.abs(n-.5)*o.variation*.12;ctx.fillStyle=n>.5?'#ffffff':'#000000';ctx.fillRect(x*dx,y*dy,dx,dy)}ctx.globalAlpha=1}
 if(o.grain>0){
  const size=o['grain-size'],gw=Math.ceil(w/size),gh=Math.ceil(h/size),g=make(gw,gh),gc=g.getContext('2d'),d=gc.createImageData(gw,gh);
  // Fast deterministic PRNG for independent fine-grain film texture.
  let state=(o.seed+1)*1664525>>>0;
  for(let i=0;i<d.data.length;i+=4){state=(Math.imul(state,1664525)+1013904223)>>>0;const n=(state>>>8)/16777216,v=n>.5?255:0;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=Math.round(Math.abs(n-.5)*2*o.grain*255)}
  gc.putImageData(d,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(g,0,0,w,h);ctx.imageSmoothingEnabled=true;
 }
 if(o.grid>0){ctx.strokeStyle=o['grid-color'];ctx.lineWidth=o.line*w/1800;
  for(let x=1;x<cols;x++){ctx.globalAlpha=o.grid*(.5+.5*noise(x,0,o.seed,8));ctx.beginPath();ctx.moveTo(x*dx,0);ctx.lineTo(x*dx,h);ctx.stroke()}
  for(let y=1;y<rows;y++){ctx.globalAlpha=o.grid*(.5+.5*noise(0,y,o.seed,9));ctx.beginPath();ctx.moveTo(0,y*dy);ctx.lineTo(w,y*dy);ctx.stroke()}
  ctx.globalAlpha=1;
 }
 return {mode:'pixel-gradient',meta:cols+' × '+rows+' células · '+w+' × '+h+' px'};
}
