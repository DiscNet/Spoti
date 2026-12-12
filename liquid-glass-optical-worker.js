/* CPU fallback for the optimized optical renderer. Geometry maps are cached per lens. */
'use strict';
const maps=new Map();
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
self.onmessage=({data:m})=>{
 const {id,key,serial,cw,ch,sw,sh}=m;
 if(m.map)maps.set(id,{key,map:new Float32Array(m.map)});
 const cache=maps.get(id);if(!cache||cache.key!==key){self.postMessage({id,serial,error:true});return}
 const raw=new Uint8ClampedArray(m.raw),map=cache.map,out=new Uint8ClampedArray(cw*ch*4);
 function sample(x,y,c){
  x=clamp(x,0,sw-1);y=clamp(y,0,sh-1);
  const ix=Math.floor(x),iy=Math.floor(y),jx=Math.min(ix+1,sw-1),jy=Math.min(iy+1,sh-1),fx=x-ix,fy=y-iy;
  return mix(mix(raw[(iy*sw+ix)*4+c],raw[(iy*sw+jx)*4+c],fx),mix(raw[(jy*sw+ix)*4+c],raw[(jy*sw+jx)*4+c],fx),fy)/255;
 }
 for(let i=0,j=0;i<map.length;i+=8,j+=4){
  const a=map[i+4];if(a<=0)continue;
  const x=map[i],y=map[i+1],cx=map[i+2],cy=map[i+3];let rr=sample(x,y,0),gg=sample(x,y,1),bb=sample(x,y,2);
  if(map[i+7]>.001){rr=.44*sample(x+cx,y+cy,0)+.38*sample(x+cx*.5,y+cy*.5,0)+.18*rr;gg=.13*sample(x+cx*.5,y+cy*.5,1)+.74*gg+.13*sample(x-cx*.5,y-cy*.5,1);bb=.44*sample(x-cx,y-cy,2)+.38*sample(x-cx*.5,y-cy*.5,2)+.18*bb}
  const lum=.2126*rr+.7152*gg+.0722*bb,dark=map[i+6]*(.35+.65*lum),spec=map[i+5];
  out[j]=255*clamp(mix(mix(rr,.94,.010)*(1-dark),1,spec));out[j+1]=255*clamp(mix(mix(gg,.965,.010)*(1-dark),.995,spec));out[j+2]=255*clamp(mix(mix(bb,1,.010)*(1-dark),.992,spec));out[j+3]=255*a;
 }
 self.postMessage({id,key,serial,cw,ch,out:out.buffer},[out.buffer]);
};
