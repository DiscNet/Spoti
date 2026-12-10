// Oriented rounded rectangles: inner half extents hx/hy and bevel radius.
// Ordinary Jelly islands have hy=0, i.e. the existing capsule geometry.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function localPoint(p,x,y){const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=x-p.x,dy=y-p.y;return {x:dx*c+dy*s,y:-dx*s+dy*c}}
export function worldPoint(p,x,y){const c=Math.cos(p.angle),s=Math.sin(p.angle);return {x:p.x+x*c-y*s,y:p.y+x*s+y*c}}
export function rectPerimeter(p,r=0){return 4*(p.half+(p.halfY||0))+2*Math.PI*(p.rad+r)}
function pieces(p,r){const x=p.half,y=p.halfY||0,R=p.rad+r,a=Math.PI*R/2;return [
 {length:2*x,x:-x,y:-y-R,nx:0,ny:-1,dx:1,dy:0},
 {length:a,x,y:-y,angle:-Math.PI/2},
 {length:2*y,x:x+R,y:-y,nx:1,ny:0,dx:0,dy:1},
 {length:a,x,y,angle:0},
 {length:2*x,x,y:y+R,nx:0,ny:1,dx:-1,dy:0},
 {length:a,x:-x,y,angle:Math.PI/2},
 {length:2*y,x:-x-R,y,nx:-1,ny:0,dx:0,dy:-1},
 {length:a,x:-x,y:-y,angle:Math.PI}
]}
function pieceAt(s,t,R){if(s.angle!==undefined){const a=s.angle+t/R;return {x:s.x+R*Math.cos(a),y:s.y+R*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)}}return {x:s.x+t*s.dx,y:s.y+t*s.dy,nx:s.nx,ny:s.ny}}
export function roundedSurface(p,r,u){
 const total=rectPerimeter(p,r),R=p.rad+r;u=((u%total)+total)%total;let t=u,q;
 for(const s of pieces(p,r)){if(s.length<=0)continue;if(t<=s.length){q=pieceAt(s,t,R);break}t-=s.length}
 q??=pieceAt(pieces(p,r)[0],0,R);const c=Math.cos(p.angle),d=Math.sin(p.angle);return {...worldPoint(p,q.x,q.y),nx:q.nx*c-q.ny*d,ny:q.nx*d+q.ny*c,u}
}
export function roundedGap(p,r,x,y){const q=localPoint(p,x,y),a=Math.abs(q.x)-p.half,b=Math.abs(q.y)-(p.halfY||0);return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0)-p.rad-r}
export function roundedNearest(p,r,x,y){
 const q=localPoint(p,x,y),R=p.rad+r;let best=Infinity,offset=0,u=0;
 for(const s of pieces(p,r)){
  if(s.length>0){let t;if(s.angle!==undefined){let a=Math.atan2(q.y-s.y,q.x-s.x)-s.angle;a=((a+Math.PI*2)%(Math.PI*2));const candidates=[0,s.length];if(a<=Math.PI/2)candidates.push(a*R);t=candidates.reduce((best,t)=>{const v=pieceAt(s,t,R),w=pieceAt(s,best,R);return (q.x-v.x)**2+(q.y-v.y)**2<(q.x-w.x)**2+(q.y-w.y)**2?t:best},0)}else t=clamp((q.x-s.x)*s.dx+(q.y-s.y)*s.dy,0,s.length);
   const v=pieceAt(s,t,R),d=(q.x-v.x)**2+(q.y-v.y)**2;if(d<best){best=d;u=offset+t}
  }offset+=s.length
 }
 return {...roundedSurface(p,r,u),gap:roundedGap(p,r,x,y)}
}
export function roundedLineInterval(p,o,nx,ny){
 if(!p||p.swallowed)return null;const q=localPoint(p,o.x,o.y),c=Math.cos(p.angle),s=Math.sin(p.angle),vx=nx*c+ny*s,vy=-nx*s+ny*c,hx=p.half,hy=p.halfY||0,r=p.rad,ranges=[];
 function slab(a,b){let lo=-Infinity,hi=Infinity;for(const [x,v,h] of [[q.x,vx,a],[q.y,vy,b]]){if(Math.abs(v)<1e-9){if(Math.abs(x)>h)return;continue}const t1=(-h-x)/v,t2=(h-x)/v;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2))}if(lo<=hi&&Number.isFinite(lo)&&Number.isFinite(hi))ranges.push([lo,hi])}
 slab(hx+r,hy);slab(hx,hy+r);
 for(const x of [-hx,hx])for(const y of [-hy,hy]){const a=q.x-x,b=q.y-y,d=a*vx+b*vy,disc=d*d-a*a-b*b+r*r;if(disc>=-1e-8){const root=Math.sqrt(Math.max(0,disc));ranges.push([-d-root,-d+root])}}
 return ranges.length?[Math.min(...ranges.map(v=>v[0])),Math.max(...ranges.map(v=>v[1]))]:null
}
export function roundedContact(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,axes=[],corners=p=>[-1,1].flatMap(i=>[-1,1].map(j=>worldPoint(p,i*p.half,j*(p.halfY||0))));
 for(const p of [a,b]){const c=Math.cos(p.angle),s=Math.sin(p.angle);axes.push({x:c,y:s},{x:-s,y:c})}
 for(const [p,q] of [[a,b],[b,a]])for(const corner of corners(p)){const l=localPoint(q,corner.x,corner.y),near=worldPoint(q,clamp(l.x,-q.half,q.half),clamp(l.y,-(q.halfY||0),q.halfY||0));axes.push({x:near.x-corner.x,y:near.y-corner.y})}
 let best=null;for(const ax of axes){const len=Math.hypot(ax.x,ax.y);if(len<1e-9)continue;let nx=ax.x/len,ny=ax.y/len,d=dx*nx+dy*ny;
 const extent=p=>p.rad+p.half*Math.abs(Math.cos(p.angle)*nx+Math.sin(p.angle)*ny)+(p.halfY||0)*Math.abs(-Math.sin(p.angle)*nx+Math.cos(p.angle)*ny);
 const depth=extent(a)+extent(b)-Math.abs(d);if(depth<=0)return null;if(d<0){nx=-nx;ny=-ny}if(!best||depth<best.depth)best={nx,ny,depth}}
 return best
}
