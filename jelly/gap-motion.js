import {roundedGap} from './rounded-rect.js?v=1';
// Browser capsule sweep: counterpart to the original three-ray terrain limiter.
// Source: StickyRoundedRectangle.maxMovementAllowed / moveAlongSurface.
// Unlike the original fixed-point raycasts, the sweep checks the full circular avatar.
export function capsuleGap(p,r,x,y){
 if(p.halfY>0)return roundedGap(p,r,x,y);
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=x-p.x,dy=y-p.y;
 const lx=dx*c+dy*s,ly=-dx*s+dy*c;
 const px=Math.max(-p.half,Math.min(p.half,lx)),d=Math.hypot(lx-px,ly);
 return d-p.rad-r;
}
export function sweepSurfaceTravel({u,travel,r,surface,obstacles}){
 const start=surface(u),slop=Math.max(.002,r*.005),baseline=obstacles.map(p=>({p,min:Math.min(-slop,capsuleGap(p,r,start.x,start.y))}));
 const blocked=q=>baseline.find(e=>capsuleGap(e.p,r,q.x,q.y)<e.min-1e-7)?.p||null;
 const count=Math.max(1,Math.ceil(Math.abs(travel)/Math.max(.02,r*.12)));
 let safe=0;
 for(let i=1;i<=count;i++){
  const t=i/count,hit=blocked(surface(u+travel*t));
  if(hit){
   let lo=safe,hi=t;
   for(let j=0;j<14;j++){const m=(lo+hi)/2;if(blocked(surface(u+travel*m)))hi=m;else lo=m}
   return {q:surface(u+travel*lo),fraction:lo,blocker:hit};
  }
  safe=t;
 }
 return {q:surface(u+travel),fraction:1,blocker:null};
}
// Bounded cosmetic contact response. No change to the island rest position.
export function gapPush(p,normal,drive,dt,scale){
 if(!p||p.swallowed||!Number.isFinite(drive)||drive<=0||!(dt>0)||!(scale>0)||!(p.mass>0))return;
 const len=Math.hypot(normal.x,normal.y);if(len<1e-8)return;
 const nx=normal.x/len,ny=normal.y/len;
 const along=p.vx*nx+p.vy*ny,cap=scale*.85;
 const delta=Math.max(0,Math.min(cap-along,drive*dt*5/p.mass));
 p.vx+=nx*delta;p.vy+=ny*delta;
}
