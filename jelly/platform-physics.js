import {roundedContact} from './rounded-rect.js?v=1';
import {resizeDimensions} from './platform-transform.js?v=1';
// Level6: source archive MonoBehaviours GameSessionHandler (268),
// BoplBody (247–252), AnimateVelocity (294–299), StickyRoundedRectangle.
// Curve keys are the recovered AnimationCurve time/value/tangent samples.
// This is a floating-platform browser approximation, not Unity's DetPhysics solver.
export const MAP_ENTRY_KEYS=Object.freeze([
 [0,0,4.964,4.964],[.2159,1.072,1.261,1.261],
 [.4528,.9577,.03211,.03211],[.5764,1.016,.01585,.01585],
 [.7105,.9904,.02894,.02894],[.8333,1.003,.01327,.01327],
 [.9398,.9988,-.01076,-.01076],[.9994,1,.0174,.0174]
].map(Object.freeze));
// ControlPlatform prefab (sharedassets0.assets #2170), Ability #2158,
// ControlPlatform.UpdateSim (984), DPhysicsRoundedRect.AddForceAtPosition
// (729), PhysTools.ApplyImpulseToBody (824), level6 BoplBody #247–252.
export const PLATFORM_CARRY=Object.freeze({id:9,impulse:10,homeLerp:2,edgeMargin:5,largeInertia:400,smallInertia:50,entryTicks:10,cooldown:1,simulationHz:60,deadzone:.4/10});
export const PLATFORM_RULES=Object.freeze({entrySeconds:2,maxDelay:.3,entryRadius:100,positionSpring:10,positionDamping:3,largeMass:40,smallMass:15,friction:.3,rotationSpring:18,rotationDamping:5,maxOffset:2.5,maxAngle:.22});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function entryCurve(t){
 t=clamp(t,0,1);
 if(t>=MAP_ENTRY_KEYS.at(-1)[0])return 1;
 for(let i=1;i<MAP_ENTRY_KEYS.length;i++){const a=MAP_ENTRY_KEYS[i-1],b=MAP_ENTRY_KEYS[i];if(t>b[0])continue;
  const d=b[0]-a[0],u=(t-a[0])/d,u2=u*u,u3=u2*u;
  return (2*u3-3*u2+1)*a[1]+(u3-2*u2+u)*d*a[3]+(-2*u3+3*u2)*b[1]+(u3-u2)*d*b[2]
 }return 1
}
export function setPlatformPose(p,x,y,angle){
 p.x=x;p.y=y;p.angle=angle;const c=Math.cos(angle),s=Math.sin(angle);
 p.ax=x-c*p.half;p.ay=y-s*p.half;p.bx=x+c*p.half;p.by=y+s*p.half
}
// Source inverse mass and inertia scale by the old/new scale ratio.
export function setPlatformSize(p,size){
 const next=clamp(size,p.stone?.75:.1,5),prior=p.sizeFactor||1,ratio=next/prior;
 p.sizeFactor=next;if(p.created&&!p.stone&&!p.texture){resizeDimensions(p,p.half*ratio/p.worldUnit,p.halfY*ratio/p.worldUnit,p.rad*ratio/p.worldUnit,p.worldUnit);setPlatformPose(p,p.x,p.y,p.angle);return ratio}p.rad*=ratio;p.half*=ratio;if(p.halfY)p.halfY*=ratio;p.mass*=ratio;p.inertia*=ratio;
 setPlatformPose(p,p.x,p.y,p.angle);return ratio
}
export function preparePlatform(p,map,w,h){
 const k=PLATFORM_RULES;
 p.sizeFactor=1;p.homeX=p.x;p.homeY=p.y;p.homeAngle=p.angle;p.mass=p.baseMass??(p.id===0?k.largeMass:k.smallMass);p.inertia=p.baseInertia??(p.id===0?PLATFORM_CARRY.largeInertia:PLATFORM_CARRY.smallInertia);
 const dx=p.x-w/2,dy=p.y-h/2,len=Math.hypot(dx,dy)||1;
 p.entryX=p.x+dx/len*k.entryRadius*map.scale;p.entryY=p.y+dy/len*k.entryRadius*map.scale;
 p.delay=(p.id*37%7)/6*k.maxDelay;
 p.vx=p.vy=p.omega=p.loadX=p.loadY=p.loadTorque=0;
 setPlatformPose(p,p.entryX,p.entryY,p.homeAngle);return p
}
// Capsule contact: separating axes from both segment normals and endpoint
// pairs. Resolve overlap in inverse-mass proportions; velocity response uses
// a shared normal and the existing platform masses. Web solver, not DetPhysics.
export function islandContact(a,b){
 if(a.halfY>0||b.halfY>0)return roundedContact(a,b);
 const dx=b.x-a.x,dy=b.y-a.y;
 if(Math.hypot(dx,dy)>=a.half+a.rad+b.half+b.rad)return null;
 const au={x:Math.cos(a.angle),y:Math.sin(a.angle)},bu={x:Math.cos(b.angle),y:Math.sin(b.angle)};
 const ends=(p,u)=>[-1,1].map(k=>({x:p.x+k*p.half*u.x,y:p.y+k*p.half*u.y}));
 const ae=ends(a,au),be=ends(b,bu);
 const nearest=(q,p,u)=>{const t=clamp((q.x-p.x)*u.x+(q.y-p.y)*u.y,-p.half,p.half);return {x:p.x+t*u.x,y:p.y+t*u.y}};
 const axes=[{x:-au.y,y:au.x},{x:-bu.y,y:bu.x},{x:dx,y:dy}];
 for(const q of ae){const v=nearest(q,b,bu);axes.push({x:v.x-q.x,y:v.y-q.y})}
 for(const q of be){const v=nearest(q,a,au);axes.push({x:q.x-v.x,y:q.y-v.y})}
 let best=null;
 for(const v of axes){const len=Math.hypot(v.x,v.y);if(len<1e-8)continue;let nx=v.x/len,ny=v.y/len;
  const d=dx*nx+dy*ny,ra=a.rad+a.half*Math.abs(au.x*nx+au.y*ny),rb=b.rad+b.half*Math.abs(bu.x*nx+bu.y*ny),depth=ra+rb-Math.abs(d);
  if(depth<=0)return null;
  if(d<0){nx=-nx;ny=-ny}
  if(!best||depth<best.depth)best={nx,ny,depth};
 }
 return best
}
export function resolveIslandContacts(platforms,scale){
 for(let iteration=0;iteration<10;iteration++){
  let any=false;
  for(let i=0;i<platforms.length;i++)for(let j=i+1;j<platforms.length;j++){
   const a=platforms[i],b=platforms[j];if(a.swallowed||b.swallowed||a.phased||b.phased)continue;const q=islandContact(a,b);if(!q)continue;
   const {nx,ny,depth}=q,ia=1/a.mass,ib=1/b.mass,sum=ia+ib;
   // Propagate active carrying only in the direction of the contact.
   // A passive island adopts a new home when pushed, not when bumped
   // by ordinary player weight or a momentary scene effect.
   const ad=a.carryPush||a.transmittedPush,bd=b.carryPush||b.transmittedPush;
   if(ad&&!b.carryPush&&ad.x*nx+ad.y*ny>.025)b.transmittedPush=ad;
   if(bd&&!a.carryPush&&bd.x*nx+bd.y*ny<-.025)a.transmittedPush=bd;
   const separation=depth+Math.max(.002,scale*.0002);
   setPlatformPose(a,a.x-nx*separation*ia/sum,a.y-ny*separation*ia/sum,a.angle);
   setPlatformPose(b,b.x+nx*separation*ib/sum,b.y+ny*separation*ib/sum,b.angle);
   const closing=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
   // Boulder.Drop uses a restitution of 0.5. Settle small contacts instead
   // of converting gravity into visible jitter each step.
   if(closing<0){
    const restitution=(a.stone||b.stone)&&closing< -2*scale?.5:0;
    const impulse=-(1+restitution)*closing/sum;a.vx-=nx*impulse*ia;a.vy-=ny*impulse*ia;b.vx+=nx*impulse*ib;b.vy+=ny*impulse*ib}
   any=true;
  }
  if(!any)break;
 }
}
export function advancePlatforms(map,dt,players=[],extraContacts=null){
 const k=PLATFORM_RULES;
 if(map.intro<k.entrySeconds+k.maxDelay){
  map.intro=Math.min(k.entrySeconds+k.maxDelay,map.intro+dt);
  for(const p of map.platforms){const t=clamp((map.intro-p.delay)/k.entrySeconds,0,1),u=entryCurve(t);setPlatformPose(p,p.entryX+(p.homeX-p.entryX)*u,p.entryY+(p.homeY-p.entryY)*u,p.homeAngle)}
  return false
 }
 const living=map.platforms.filter(p=>!p.swallowed&&!p.phased);if(!living.length)return true;
 const travel=Math.max(0,...living.map(p=>(Math.hypot(p.vx,p.vy)+Math.abs(p.omega)*(p.half+(p.halfY||0)+p.rad))*dt));
 const stepCount=Math.min(32,Math.max(1,Math.ceil(travel/Math.max(.5,Math.min(...living.map(p=>p.rad))*.25)),Math.ceil(dt*120)));
 const step=dt/stepCount;
 for(let sub=0;sub<stepCount;sub++){for(const p of living){
  let loadY=0,torque=0;
  for(const b of players){if(b.eliminated||b.blink||!b.grounded||b.platformId!==p.id)continue;const offset=clamp((b.x-p.x)/Math.max(1,p.half+p.rad),-1,1);loadY+=30*map.scale/p.mass;torque+=offset*6/p.mass}
  // Boulders are free sticky bodies. Only static islands have spring targets.
  if(p.stone){
   p.vx+=p.loadX*step;p.vy+=(p.loadY+loadY+40*map.scale*(map.gravity??1))*step;p.omega+=(p.loadTorque+torque)*step;
   setPlatformPose(p,p.x+p.vx*step,p.y+p.vy*step,p.angle+p.omega*step);
   p.homeX=p.x;p.homeY=p.y;p.homeAngle=p.angle;continue
  }
  // While inside a hole's field, do not let the web-only home spring
  // cancel the attraction. The ordinary spring resumes outside the field.
  const target=clamp(p.holeWeight??(p.holePulled?1:0),0,1);
  p.holeBlend=(p.holeBlend||0)+(target-(p.holeBlend||0))*(1-Math.exp(-step*12));
  const spring=k.positionSpring*(1-p.holeBlend),drag=k.positionDamping+(0.8-k.positionDamping)*p.holeBlend;
  p.vx+=(spring*(p.homeX-p.x)-drag*p.vx+p.loadX)*step;
  p.vy+=(spring*(p.homeY-p.y)-drag*p.vy+loadY+p.loadY)*step;
  p.omega+=(k.rotationSpring*(p.homeAngle-p.angle)-k.rotationDamping*p.omega+torque+p.loadTorque)*step;
  const limit=(k.maxOffset+30*p.holeBlend)*map.scale;
  // Bound free excursion without snapping a collision-displaced island
  // through a neighbor: when outside the envelope allow gradual return.
  const x=clamp(p.x+p.vx*step,Math.min(p.x,p.homeX-limit),Math.max(p.x,p.homeX+limit)),y=clamp(p.y+p.vy*step,Math.min(p.y,p.homeY-limit),Math.max(p.y,p.homeY+limit)),angle=clamp(p.angle+p.omega*step,p.homeAngle-k.maxAngle,p.homeAngle+k.maxAngle);
  if((x<=p.homeX-limit&&p.vx<0)||(x>=p.homeX+limit&&p.vx>0))p.vx=0;
  if((y<=p.homeY-limit&&p.vy<0)||(y>=p.homeY+limit&&p.vy>0))p.vy=0;
  if(Math.abs(angle-p.homeAngle)>=k.maxAngle)p.omega=0;
  setPlatformPose(p,x,y,angle);
 }resolveIslandContacts(map.platforms,map.scale);
  if(extraContacts){extraContacts(map.platforms,map.scale);resolveIslandContacts(map.platforms,map.scale)}
  // Rebase only after all contact corrections for this substep, preserving
  // the final non-overlapping position rather than the old spring anchor.
  for(const p of map.platforms){if(p.transmittedPush&&!p.carryPush){const margin=PLATFORM_CARRY.edgeMargin*map.scale,w=p.transmittedPush.w;p.homeX=clamp(p.x,margin,w-margin);p.homeY=Math.max(margin,p.y)}}
 }
 for(const p of map.platforms){p.loadX=p.loadY=p.loadTorque=0;p.carryPush=null;p.transmittedPush=null;p.holePulled=false;p.holeWeight=0}
 return true
}
// Original force application is a per-tick impulse (not a continuous force).
// HomePosition = Lerp(position, priorHome, 2 * fixedDeltaTime).
// Canvas coordinates are scaled from the source world units; angular units
// remain radians. The browser spring/limits are retained as approximations.
export function carryPlatform(p,b,input,dt,map,w){
 if(!p||p.swallowed||!b||!map||!Number.isFinite(dt)||dt<=0)return false;
 const k=PLATFORM_CARRY,scale=map.scale;
 let x=input.move?.x??(Number(!!input.right)-Number(!!input.left)),y=input.move?.y??(Number(!!input.down)-Number(!!input.up));
 if(!Number.isFinite(x)||!Number.isFinite(y))return false;
 const len=Math.hypot(x,y);if(len<k.deadzone)x=y=0;else if(len>1){x/=len;y/=len}
 const t=clamp(dt*k.homeLerp,0,1),margin=k.edgeMargin*scale;
 // A driven island moves its own rest pose, and contact can transfer
 // this displacement to the other islands in the same chain.
 p.homeX=clamp(p.x+(p.homeX-p.x)*t,margin,w-margin);
 p.homeY=Math.max(margin,p.y+(p.homeY-p.y)*t);
 if(x||y)p.carryPush={x,y,w};
 const ticks=dt*k.simulationHz,jx=x*k.impulse*ticks,jy=y*k.impulse*ticks;
 p.vx+=jx*scale/p.mass;p.vy+=jy*scale/p.mass;
 const rx=b.x-p.x,ry=b.y-p.y,d=Math.hypot(rx,ry)||1;
 p.omega+=(rx/d*jy-ry/d*jx)/p.inertia;
 return !!(x||y)
}
export function platformContactImpulse(p,b,nx,ny,amount,scale){
 if(!p||!Number.isFinite(amount))return;
 const j=clamp(amount,0,15*scale)/p.mass;
 p.vx-=nx*j;p.vy-=ny*j;
 p.omega+=clamp(((b.x-p.x)*(-ny)-(b.y-p.y)*(-nx))/Math.max(1,p.half+p.rad),-1,1)*j/Math.max(1,scale)*.24
}
// Stylized island recoil for a Jelly Arena scene-effect overlap.
// Use the existing spring animation to carry the collider and recover its pose.
export function nudgeIslandForEffect(p,e,scale){
 if(!p||!e||!Number.isFinite(scale)||scale<=0)return;
 const dx=p.x-e.x,dy=p.y-e.y,dir=Math.hypot(dx,dy)>1?Math.atan2(dy,dx):Math.PI/2;
 const motion=p.mass>=30?6:10;
 p.vx+=Math.cos(dir)*motion*scale;
 p.vy+=Math.sin(dir)*motion*scale;
 p.omega+=Math.max(-1,Math.min(1,(e.x-p.x)/Math.max(1,p.half+p.rad)))*.65;
}
export function platformVelocityAt(p,x,y){return {x:p.vx-p.omega*(y-p.y),y:p.vy+p.omega*(x-p.x)}}
export function transportPoint(point,old,p){
 const delta=p.angle-old.angle,c=Math.cos(delta),s=Math.sin(delta),x=point.x-old.x,y=point.y-old.y;
 point.x=p.x+x*c-y*s;point.y=p.y+x*s+y*c;if(Number.isFinite(point.angle))point.angle+=delta
}
export function platformSnapshot(map){if(!map)return null;const base=map.platforms.slice(0,map.baseCount??map.platforms.length),created=map.platforms.slice(base.length);const state={intro:map.intro,phased:base.map(p=>p.phased||0),phaseDelay:base.map(p=>p.phaseDelay||0),poses:base.map(p=>[p.x,p.y,p.angle,p.vx,p.vy,p.omega]),sizes:base.map(p=>p.sizeFactor||1),swallowed:base.filter(p=>p.swallowed).map(p=>p.id)};if(created.length)state.created=created.map(p=>({id:p.id,x:p.x,y:p.y,angle:p.angle,vx:p.vx,vy:p.vy,omega:p.omega,half:p.half,halfY:p.halfY,rad:p.rad,mass:p.mass,inertia:p.inertia,sizeFactor:p.sizeFactor,copy:!!p.copy,stone:!!p.stone,material:p.material,age:p.age,phaseDelay:p.phaseDelay||0,phased:p.phased||0,texture:p.texture,ownerSeat:p.ownerSeat,ownerSlot:p.ownerSlot,color:p.color,swallowed:!!p.swallowed}));return state}
export function applyPlatformSnapshot(map,state){
 const baseCount=map?.baseCount??map?.platforms.length;
 if(!map||!state||!Number.isFinite(state.intro)||!Array.isArray(state.poses)||state.poses.length!==baseCount||!state.poses.every(v=>Array.isArray(v)&&v.length===6&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e5)))return false;
 if(state.sizes!==undefined&&(!Array.isArray(state.sizes)||state.sizes.length!==baseCount||!state.sizes.every(n=>Number.isFinite(n)&&n>=.1&&n<=5)))return false;
 const created=state.created??[];if(!Array.isArray(created)||created.length>32-baseCount||!created.every((p,i)=>p&&p.id===baseCount+i&&[p.x,p.y,p.angle,p.vx,p.vy,p.omega,p.half,p.halfY,p.rad,p.mass,p.inertia,p.sizeFactor].every(v=>Number.isFinite(v)&&Math.abs(v)<1e6)&&p.half>0&&p.halfY>0&&p.rad>0&&p.mass>0&&p.inertia>0&&p.sizeFactor>=.1&&p.sizeFactor<=5&&[0,1].includes(p.ownerSeat)&&[0,1,2].includes(p.ownerSlot)&&/^#[0-9a-f]{6}$/i.test(p.color)))return false;
 map.intro=clamp(state.intro,0,PLATFORM_RULES.entrySeconds+PLATFORM_RULES.maxDelay);
 for(let i=0;i<baseCount;i++){const p=map.platforms[i],[x,y,a,vx,vy,omega]=state.poses[i];setPlatformSize(p,state.sizes?.[i]??1);setPlatformPose(p,x,y,a);p.vx=vx;p.vy=vy;p.omega=omega;p.phaseDelay=Number.isFinite(state.phaseDelay?.[i])?clamp(state.phaseDelay[i],0,1):0;p.phased=Number.isFinite(state.phased?.[i])?clamp(state.phased[i],0,4):0;p.swallowed=Array.isArray(state.swallowed)&&state.swallowed.includes(p.id)}
 map.platforms.length=baseCount;for(const q of created){const p={...q,created:true,worldUnit:map.scale,homeX:q.x,homeY:q.y,homeAngle:q.angle,loadX:0,loadY:0,loadTorque:0};setPlatformPose(p,q.x,q.y,q.angle);map.platforms.push(p)}
 return true
}
export function mapEntering(map){return !!map&&map.intro<PLATFORM_RULES.entrySeconds+PLATFORM_RULES.maxDelay}
