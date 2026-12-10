import {roundedNearest,roundedLineInterval} from './rounded-rect.js?v=1';
// Jelly Canvas: geometric pinch detection and temporal confirmation.
// These tolerances are game-port calibration, not original Unity constants.
export const CRUSH_RULE=Object.freeze({opposition:-.90,contactSlop:.03,maxGapRatio:.55,minClosureRatio:.18,holdSeconds:.10,openingTolerance:.001});
export function capsuleCrushContact(b,p){
 if(!p||p.swallowed||!Number.isFinite(b.r)||b.r<=0)return null;
 if(p.halfY>0){const q=roundedNearest(p,b.r,b.x,b.y);return {id:p.id,nx:q.nx,ny:q.ny,gap:q.gap}}
 const ux=Math.cos(p.angle),uy=Math.sin(p.angle);
 const dx=b.x-p.x,dy=b.y-p.y,t=Math.max(-p.half,Math.min(p.half,dx*ux+dy*uy));
 const x=dx-t*ux,y=dy-t*uy,d=Math.hypot(x,y);
 if(d<1e-8)return null;
 return {id:p.id,nx:x/d,ny:y/d,gap:d-p.rad-b.r};
}
// Intersect the infinite line through the avatar with the actual capsule.
// The capsule is the union of its central rectangle and two end circles.
export function capsuleLineInterval(p,origin,nx,ny){
 if(!p||p.swallowed)return null;
 if(p.halfY>0)return roundedLineInterval(p,origin,nx,ny);
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=origin.x-p.x,dy=origin.y-p.y;
 const x=dx*c+dy*s,y=-dx*s+dy*c,vx=nx*c+ny*s,vy=-nx*s+ny*c;
 const ranges=[];let lo=-Infinity,hi=Infinity,valid=true;
 for(const [pos,vel,bound] of [[x,vx,p.half],[y,vy,p.rad]]){
  if(Math.abs(vel)<1e-9){if(Math.abs(pos)>bound)valid=false;continue}
  const a=(-bound-pos)/vel,b=(bound-pos)/vel;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
 }
 if(valid&&lo<=hi&&Number.isFinite(lo)&&Number.isFinite(hi))ranges.push([lo,hi]);
 for(const end of [-p.half,p.half]){
  const ex=x-end,ey=y,along=ex*vx+ey*vy,disc=along*along-(ex*ex+ey*ey-p.rad*p.rad);
  if(disc>=-1e-8){const root=Math.sqrt(Math.max(0,disc));ranges.push([-along-root,-along+root])}
 }
 if(!ranges.length)return null;
 return [Math.min(...ranges.map(a=>a[0])),Math.max(...ranges.map(a=>a[1]))];
}
function gapAlong(a,b,body,nx,ny){
 const ia=capsuleLineInterval(a,body,nx,ny),ib=capsuleLineInterval(b,body,nx,ny);
 return ia&&ib?ib[0]-ia[1]:null;
}
export function crushPair(body,platforms){
 if(!body||body.eliminated||!Number.isFinite(body.r)||body.r<=0)return null;
 const r=body.r,k=CRUSH_RULE,contacts=platforms.map(p=>({p,c:capsuleCrushContact(body,p)})).filter(e=>e.c&&e.c.gap<=r*k.contactSlop);
 let best=null;
 for(let i=0;i<contacts.length;i++)for(let j=i+1;j<contacts.length;j++){
  let a=contacts[i],b=contacts[j];if(a.p.id>b.p.id)[a,b]=[b,a];
  if(a.p.id===b.p.id||a.c.nx*b.c.nx+a.c.ny*b.c.ny>k.opposition)continue;
  const x=a.c.nx-b.c.nx,y=a.c.ny-b.c.ny,len=Math.hypot(x,y),nx=x/len,ny=y/len;
  const gap=gapAlong(a.p,b.p,body,nx,ny);
  if(gap===null||gap>2*r*k.maxGapRatio)continue;
  if(!best||gap<best.gap)best={a:a.p.id,b:b.p.id,gap,nx,ny};
 }
 return best;
}
// Snapshot prior collider geometry so translation, rotation and actual growth
// are distinguished from the avatar simply walking into a stationary gap.
export function snapshotCrushPlatforms(platforms){
 return new Map(platforms.map(({id,x,y,angle,rad,half,halfY,swallowed})=>[id,{id,x,y,angle,rad,half,halfY,swallowed}]));
}
export function advanceCrush(body,platforms,previous,previousRadius,dt){
 const k=CRUSH_RULE,r=body.r,pair=crushPair(body,platforms);
 if(!pair){delete body.crushState;return false}
 const key=pair.a+':'+pair.b;
 const oldGap=gapAlong(previous?.get(pair.a),previous?.get(pair.b),body,pair.nx,pair.ny);
 // Compare both geometries at the SAME player position. Player motion alone
 // cannot generate compression. Enlargement can genuinely close the clearance.
 const growth=Number.isFinite(previousRadius)?2*(r-previousRadius):0;
 const closure=(oldGap===null?0:oldGap-pair.gap)+growth;
 let state=body.crushState;
 if(!state||state.key!==key||closure < -r*k.openingTolerance)state={key,closure:0,age:0};
 state.closure=Math.max(0,state.closure+closure);
 if(state.closure>=r*k.minClosureRatio)state.age+=dt;else state.age=0;
 body.crushState=state;
 return state.age+1e-9>=k.holdSeconds;
}
