export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export function tone(lum,o){const t=Math.pow(clamp((lum-.5)*o.contrast+.5+o.brightness),1/o.gamma);return o.invert?1-t:t;}
export const luminance=(r,g,b)=>(.2126*r+.7152*g+.0722*b)/255;
export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function coverage(lum,o){const t=tone(lum,o);return o.dark?t:1-t;}
export function nearest(value,levels){let lo=0,hi=levels.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(levels[mid].density<value)lo=mid+1;else hi=mid;}return lo&&Math.abs(levels[lo-1].density-value)<=Math.abs(levels[lo].density-value)?levels[lo-1]:levels[lo];}
export function quantize(values,w,h,levels,dither){const work=Float32Array.from(values),out=[];for(let y=0;y<h;y++){const row=[];for(let x=0;x<w;x++){const i=y*w+x,v=clamp(work[i]),g=nearest(v,levels);row.push(g.char);if(dither){const e=v-g.density;if(x+1<w)work[i+1]+=e*7/16;if(y+1<h){if(x>0)work[i+w-1]+=e*3/16;work[i+w]+=e*5/16;if(x+1<w)work[i+w+1]+=e/16;}}}out.push(row);}return out;}
export const escapeHtml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function fit(w,h,max){const s=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))];}

export function mixColor(a,b,t){
 const x=rgb(a),y=rgb(b),k=clamp(t);
 return 'rgb('+x.map((v,i)=>Math.round(v+(y[i]-v)*k)).join(',')+')';
}
// Midtones receive the middle ink; strong marks approach the primary ink.
export function paletteInk(lum,o){return o.mid?mixColor(o.mid,o.ink,coverage(lum,o)):o.ink;}

// Recursively constructed Bayer threshold matrices. Every entry is a distinct rank.
export function bayerMatrix(n){
 if(![2,4,8].includes(n))throw Error('Matriz inválida.');
 let a=[[0,2],[3,1]];
 while(a.length<n){
  const m=a.length,b=Array.from({length:m*2},()=>Array(m*2));
  for(let y=0;y<m;y++)for(let x=0;x<m;x++){const v=a[y][x]*4;b[y][x]=v;b[y][x+m]=v+2;b[y+m][x]=v+3;b[y+m][x+m]=v+1;}a=b;
 }
 return a.map(row=>row.map(v=>(v+.5)/(n*n)));
}
// Palette indices: 0 shadow, 1 magenta/midtone, 2 cool accent, 3 highlight.
// The ordered threshold chooses a flat color, never a blended RGB shade.
export function orderedPixel(r,g,b,x,y,o,matrix){
 const n=matrix.length,threshold=clamp(.5+(matrix[y%n][x%n]-.5)*o.strength);
 const l=tone(luminance(r,g,b),o),black=clamp(o.blackpoint,0,.45),white=clamp(o.whitepoint,black+.11,1);
 const v=clamp((l-black)/(white-black)),mid=clamp((o.midpoint-black)/(white-black),.08,.92);
 const cool=o.coolAccent&&Math.max(g,b)-r>12&&(g+b)/2-r>7;
 if(v<=0)return 0;if(v>=1)return 3;
 const ink=cool?2:1;
 if(v<mid)return v/mid>threshold?ink:0;
 return (v-mid)/(1-mid)>threshold?3:ink;
}

// LED matrix: constant physical emitter size, intensity from source luminance.
export function ledGrid(width,height,columns){
 const cols=Math.max(1,Math.min(Math.round(columns),Math.floor(280*width/height)||1));
 const rows=Math.max(1,Math.min(280,Math.round(height/width*cols)));
 const scale=1800/Math.max(width,height);
 const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
 return {w,h,cols,rows,pitch:Math.min(w/cols,h/rows),stepX:w/cols,stepY:h/rows};
}
export function ledLevel(lum,o){
 const t=tone(lum,o),floor=clamp(o.cutoff,0,.95);
 const light=clamp((t-floor)/(1-floor)*o.gain);
 return Math.round(Math.pow(light,1.3)*32);
}
export function ledStops(level,o){
 const t=clamp(level/32),off=clamp(o.off,0,.15),a=off+(1-off)*t;
 const radius=clamp(o.radius,.15,.38),edge=radius/.85;
 const emission=o.emission,core=mixColor(emission,o.core,Math.pow(t,1.5));
 const halo=clamp(o.glow*t*t*.22,0,.5);
 return [
  {at:0,color:core,alpha:a},
  {at:edge*.65,color:core,alpha:a},
  {at:edge*.92,color:emission,alpha:a*.92},
  {at:edge*1.12,color:emission,alpha:Math.max(a*.10,halo)},
  {at:Math.max(edge*1.12+.015,.61),color:emission,alpha:halo*.25},
  {at:1,color:emission,alpha:0}
 ];
}
