export const MAX_AREA=1920*1080;
export function even(n){return Math.max(2,Math.round(n/2)*2)}
export function dimensions(w,h,ratio=w/h){
 if(![w,h,ratio].every(n=>Number.isFinite(n)&&n>0))throw Error('Dimensões inválidas.');
 let width=ratio>=w/h?w:h*ratio,height=width/ratio;
 const s=Math.min(1,1920/width,1920/height,Math.sqrt(MAX_AREA/(width*height)));
 width=even(width*s);height=even(height*s);
 while(width*height>MAX_AREA){if(width>=height)width-=2;else height-=2}
 return [width,height];
}
export function geometry(sw,sh,dw,dh,mode='crop',zoom=1,x=.5,y=.5){
 if(![sw,sh,dw,dh].every(n=>Number.isFinite(n)&&n>0))throw Error('Dimensões inválidas.');
 const base=mode==='contain'?Math.min(dw/sw,dh/sh):Math.max(dw/sw,dh/sh);
 const factor=base*Math.max(1,Math.min(3,Number(zoom)||1));
 const w=sw*factor,h=sh*factor,clamp=n=>Math.max(0,Math.min(1,Number(n)||0));
 return {x:((dw-w)*(w>dw?clamp(x):.5))||0,y:((dh-h)*(h>dh?clamp(y):.5))||0,w,h};
}
export function trimBounds(start,end,duration){
 if(![start,end,duration].every(Number.isFinite)||duration<=0)throw Error('Duração inválida.');
 const min=Math.min(.1,duration);
 start=Math.max(0,Math.min(duration-min,start));end=Math.max(start+min,Math.min(duration,end));
 return [start,end];
}
