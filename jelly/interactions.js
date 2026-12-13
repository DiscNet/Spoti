// Shared rules for the arcade simulation. All distances are canvas units.
// The scene's scale is the number of pixels in one game unit.
import {ATOM} from './atom.js?v=1';
import {GROWTH_KEYS,growTick,growthMultiplier,rayCircle,traceGrowthCast} from './growth-ray.js?v=7';
import {roundedGap,roundedNearest,roundedSurface,localPoint,worldPoint} from './rounded-rect.js?v=1';
import {setPlatformSize,setPlatformPose} from './platform-physics.js?v=9';
import {curveValue} from './platform-transform.js?v=1';
import {makeHole} from './black-hole.js?v=9';

export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const live=p=>!p.swallowed&&!p.phased;
export const tangible=p=>!p.gone&&!p.eliminated&&!p.blink&&!p.sleeping&&p.held==null;
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const norm=(x,y)=>{const d=Math.hypot(x,y)||1;return {x:x/d,y:y/d}};
export const dir=a=>({x:Math.cos(a),y:Math.sin(a)});
export const move=(p,v,d)=>({x:p.x+v.x*d,y:p.y+v.y*d});
export const unit=b=>b.r/.76;
export const movingRockets=w=>w.rockets.concat(w.players.filter(p=>p.rocket).map(p=>p.rocket));

// Both the trajectory guide and the throw use this velocity and start point.
export function throwPose(map,b,a){
 const v=dir(a.angle),charge=clamp((a.age-.15)*1.5,0,1);
 const u=map.scale,mine=a.id===12,stone=a.id===6;
 const n=mine?(b.grounded?{x:b.nx,y:b.ny}:{x:0,y:-1}):v;
 const r=unit(b)*(mine?1.24:stone?2.56:.93);
 const start=stone&&!a.quick
  ?move(b,b.grounded?{x:b.nx,y:b.ny}:{x:0,y:-1},6.84*unit(b))
  :move(b,n,b.r+r+.12*u);
 const speed=mine?(b.grounded?10:3):stone?(a.quick?225+charge*70:720)/12:(54+charge*(a.id===4?106:81))/(a.id===4?3:2.4);
 return {...start,r,vx:n.x*speed*u+b.vx*.6,vy:n.y*speed*u+b.vy*.6}
}
export function previewThrow(map,b,a){
 const p=throwPose(map,b,a),points=[];
 const gravity=40*map.scale*map.gravity/60;
 for(let i=0;i<24;i++){
  p.vx*=.999;p.vy=p.vy*.999+gravity;
  p.x+=p.vx/60;p.y+=p.vy/60;
  if(p.y>=map.water||map.platforms.some(q=>live(q)&&roundedGap(q,p.r,p.x,p.y)<=0))break;
  if(i%3===2)points.push({x:p.x,y:p.y})
 }
 return points
}
export function emit(w,type,p,r,life,extra={}){
 const list=w.state.effects;
 if(list.length>=64)list.shift();
 list.push({type,x:p.x,y:p.y,r,life,age:0,...extra})
}
export function launch(b,x,y){
 if(b.grounded){b.detachId=b.platformId;b.detachTime=.1}
 b.grounded=false;b.platformId=null;b.nx=0;b.ny=-1;b.surfaceSpeed=0;b.surfaceDirection=0;b.surfaceInputKey='';
 b.selfVx=b.selfVy=0;b.vx=b.externalVx=x;b.vy=b.externalVy=y
}
export function attach(b,p,q){
 b.x=q.x;b.y=q.y;b.surfaceU=q.u;b.nx=q.nx;b.ny=q.ny;b.grounded=true;b.platformId=p.id;
 b.selfVx=b.selfVy=b.externalVx=b.externalVy=b.vx=b.vy=0;b.surfaceSpeed=0;b.detachTime=0;
}
export function segmentDistance(a,b,p){
 const x=b.x-a.x,y=b.y-a.y,t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
 return Math.hypot(a.x+t*x-p.x,a.y+t*y-p.y)
}

// Include both legs of a water reflection when testing small objects. Resolve
// against the same nearest hit used by the growth, shrink, copy and blink casts.
export function sceneRay(w,b,angle,reach){
 const {map:m}=w,u=m.scale;
 const h=traceGrowthCast(b,angle,unit(b),reach,w.players.filter(p=>tangible(p)&&!w.sheltered(p)),m.platforms.filter(live),w.holes.filter(tangible),m.biome===2?undefined:m.water);
 const legs=[h.origin];if(h.bounce)legs.push(h.bounce);
 const groups=[['item',w.state.items],['arrow',w.arrows],['rocket',movingRockets(w)],['marker',w.markers||[]]];
 let offset=0;
 for(const [i,o] of legs.entries()){
  const v={x:h.dx,y:i?-h.dy:h.dy};
  const length=i===0&&h.bounce?dist(o,h.bounce):h.distance-offset;
  for(const [kind,list] of groups)for(const p of list){
   if(!tangible(p)||p.magnetOwner!=null||p.type==='revive'||kind==='arrow'&&p.spent||kind==='rocket'&&p.seat===b.seat&&p===b.rocket||p.type==='clone'&&p.seat===b.seat&&!i)continue;
   const r=p.r||(kind==='arrow'?.61*(p.u||u):.5*u),t=rayCircle(o.x,o.y,v.x,v.y,p.x,p.y,r);
   if(t>=length||offset+t>=h.distance)continue;
   Object.assign(h,{kind,target:p,distance:offset+t,...move(o,v,t),selfHit:false,bounce:i?o:null})
  }
  if(!h.bounce)break;
  offset+=length
 }
 h.heading={x:h.dx,y:h.bounce?-h.dy:h.dy};
 return h
}
export function resizeHit(w,p,kind,sign){
 const u=w.map.scale;
 if(kind==='player'||kind==='platform'){
  if(sign<0)w.shrink(p,kind);
  else w.grow?.(p,kind);
  return
 }
 if(kind==='hole'){
  p.fromR=p.r;p.growthClock=0;p.mass=clamp(p.mass*(1+sign*.02),.5,10000);return
 }
 // Keep independent casts, even for two rays that hit the same object.
 // A WeakMap keeps animation history out of guest snapshots and copies.
 const size=p.sizeFactor||p.scale||1;
 const mass=p.mass||(baseMass[p.type]||baseMass[kind]||0)*size;
 const multiplier=sign*growthMultiplier({mass,sizeFactor:size},p.type==='clone');
 const jobs=scaleJobs.get(p)||[];
 jobs.push({time:0,multiplier,kind});scaleJobs.set(p,jobs);
 if(kind==='item'&&p.type==='cloud')p.life=Math.max(p.age+.3,p.life+sign);
 emit(w,'scale',p,p.r||u,.32,{color:sign>0?'#80ff95':'#ff91bb'})
}
const scaleJobs=new WeakMap();
const baseMass={marker:ATOM.baseMass,rocket:5,arrow:5,grenade:3,smoke:2.4,boulder:12,cloud:10,mine:7,engine:1,coil:1};
export function stepLooseGrowth(w,dt){
 if(dt<=0)return;
 function step(p){
  const jobs=scaleJobs.get(p);if(!jobs||p.gone||p.blink||p.spent)return;
  for(let i=jobs.length-1;i>=0;i--){
   const j=jobs[i],marker=j.kind==='marker',clone=p.type==='clone';
   const prev=p.sizeFactor||p.scale||1;
   j.time+=dt;
   const size=growTick(prev,j.time,j.multiplier,dt,marker?ATOM.maxScale:clone?3:5);
   p.sizeFactor=clone?Math.max(Math.fround(.3),size):size;
   const ratio=p.sizeFactor/prev;
   if(p.u!=null)p.u*=ratio;
   if(p.r!=null)p.r*=ratio;
   if(p.mass!=null)p.mass*=ratio;
   if(marker)p.scale=p.sizeFactor;
   if(j.time>GROWTH_KEYS.at(-1)[0])jobs.splice(i,1)
  }
  if(!jobs.length)scaleJobs.delete(p)
 }
 for(const group of [w.state.items,w.markers,w.arrows,w.rockets])if(group)for(const p of group)step(p);
 for(const b of w.players)if(b.rocket)step(b.rocket)
}
// MachoThrow2 takes material from the supporting surface. Preserve each
// passenger's location on that surface and update the rotating collider.
export function resizeIsland(w,p,size){
 const k=setPlatformSize(p,size);
 for(const o of w.players)if(!o.eliminated&&o.grounded&&o.platformId===p.id){
  const q=roundedNearest(p,o.r,p.x+(o.x-p.x)*k,p.y+(o.y-p.y)*k);
  Object.assign(o,{x:q.x,y:q.y,nx:q.nx,ny:q.ny,surfaceU:q.u})
 }
}
export function takeStone(w,b){
 const p=w.map.platforms[b.platformId];if(!p||!live(p))return;
 const u=w.map.scale,h=p.half/u,v=(p.halfY||0)/u,r=p.rad/u;
 const area=4*h*v+4*r*(h+v)+Math.PI*r*r;
 const next=(p.sizeFactor||1)*(1-30*(b.sizeFactor||1)/Math.max(1,area));
 emit(w,'dust',b,4*u,.48,{angle:Math.atan2(b.ny,b.nx),seat:b.seat});
 if(next<=(p.stone?.75:.1)){
  p.swallowed=true;w.retire(p.id);return
 }
 resizeIsland(w,p,next)
}
function slotFor(map){
 const free=map.platforms.find(p=>p.created&&p.swallowed);
 if(free)return free.id;
 return map.platforms.length<32?map.platforms.length:-1
}
export function launchStone(w,o){
 const {map}=w,id=slotFor(map);if(id===-1)return false;
 const u=map.scale,s=clamp(o.r/(2.56*u),.75,5);
 const p={id,created:true,stone:true,texture:null,ownerSeat:o.seat,ownerSlot:o.slot,color:o.color,
  angle:o.angle||0,homeAngle:0,x:o.x,y:o.y,homeX:o.x,homeY:o.y,half:.01*u*s,halfY:.01*u*s,rad:2.56*u*s,
  mass:12*s,inertia:20*s,sizeFactor:s,worldUnit:u,vx:o.vx,vy:o.vy,omega:o.spin||0,loadX:0,loadY:0,loadTorque:0,
  material:o.material,age:0};
 setPlatformPose(p,p.x,p.y,p.angle);map.platforms[id]=p;return true
}
export function copyIsland(w,b,p,v){
 const u=w.map.scale;
 const prev=w.map.platforms.find(q=>q.copy&&q.ownerSeat===b.seat&&q.ownerSlot===b.activeAbilitySlot);
 const id=prev?.id??slotFor(w.map);if(id===-1)return;
 const len=p.half+p.rad+(p.halfY||0);
 const x=clamp(p.x+v.x*len,2*u,w.map.width-2*u),y=Math.max(2*u,p.y+v.y*len);
 if(prev){prev.swallowed=true;w.retire(id)}
 const c={id,copy:true,created:true,texture:p.texture,profile:p.profile,ownerSeat:b.seat,ownerSlot:b.activeAbilitySlot,color:b.color,
  angle:p.angle,homeAngle:p.angle,x,y,homeX:x,homeY:y,half:p.half,halfY:p.halfY||.01*u,rad:p.rad,sizeFactor:p.sizeFactor||1,
  mass:p.mass,inertia:p.inertia,worldUnit:u,vx:v.x*35*u,vy:v.y*35*u,omega:0,loadX:0,loadY:0,loadTorque:0};
 setPlatformPose(c,x,y,c.angle);w.map.platforms[id]=c;
 emit(w,'copy',c,Math.min(13*u,len),.57,{seat:b.seat})
}
export function duplicateHole(w,p,v){
 if(w.holes.length>=2)return;
 const u=w.map.scale,n=norm(v.x,v.y),off=Math.max(p.r,1.6*u)*1.55;
 const q=makeHole(p.x+n.x*off,p.y+n.y*off,u,p.seat);
 p.x-=n.x*off;p.y-=n.y*off;
 q.mass=p.mass;q.vx=p.vx+n.x*6*u;q.vy=p.vy+n.y*6*u;
 p.vx-=n.x*6*u;p.vy-=n.y*6*u;w.holes.push(q)
}
export function fanOut(w,o,v,count){
 const u=w.map.scale;
 const speed=Math.hypot(o.vx,o.vy),heading=speed>u?Math.atan2(o.vy,o.vx):Math.atan2(v.y,v.x);
 const step=Math.max(.6*u,(o.r||.61*u)*1.35);
 return Array.from({length:count},(_,i)=>{
  const rank=(1+(i>>1))*(i%2?-1:1),a=heading+rank*.21,d=dir(a);
  return {x:o.x-Math.sin(heading)*rank*step,y:o.y+Math.cos(heading)*rank*step,
   vx:d.x*Math.max(speed,10*u),vy:d.y*Math.max(speed,10*u),angle:a}
 })
}

// A player reappears at the closest free position to their previous pose.
// Newly restored walls eject overlapping bodies along the nearest normal.
function clearOfWalls(w,b){
 for(let i=0;i<6;i++){
  let moved=false;
  for(const p of w.map.platforms)if(live(p)&&roundedGap(p,b.r,b.x,b.y)<0){
   const q=roundedNearest(p,b.r,b.x,b.y);b.x=q.x;b.y=q.y;moved=true
  }
  if(!moved)break
 }
 b.x=clamp(b.x,b.r,w.map.width-b.r);
 if(b.y+b.r>=w.map.water||w.map.platforms.some(p=>live(p)&&roundedGap(p,b.r,b.x,b.y)<-.001)){
  const pos=w.map.starts.find(s=>s.y+b.r<w.map.water&&w.map.platforms.every(p=>!live(p)||roundedGap(p,b.r,s.x,s.y)>=0));
  if(pos){b.x=pos.x;b.y=pos.y}
 }
}
export function phaseHit(w,p,kind){
 const u=w.map.scale;
 if(kind==='platform'){
  if(!p.phaseDelay&&!p.swallowed)p.phaseDelay=1;
 }else if(kind==='player'){
  p.blink=1.2;p.trail=[];p.trailPos=null;
  w.reset(p)
 }else p.blink=4;
 emit(w,'phase',p,kind==='platform'?p.rad*1.6:3*u,.52,{seat:p.seat})
}
export function phasePlayer(w,b,dt){
 if(!b.blink)return false;
 b.blink=Math.max(0,b.blink-dt);
 if(!b.blink){
  const wall=w.map.platforms[b.platformId];
  if(b.grounded&&wall&&live(wall))attach(b,wall,roundedSurface(wall,b.r,b.surfaceU));
  else if(b.grounded)launch(b,b.vx,b.vy);
  clearOfWalls(w,b);w.reset(b);emit(w,'phase',b,4*unit(b),.41,{seat:b.seat})
 }
 return true
}
export function phasePlatform(w,p,dt){
 if(p.swallowed)return;
 if(p.phaseDelay>0){
  p.phaseDelay=Math.max(0,p.phaseDelay-dt);
  if(p.phaseDelay>1e-7)return;
  p.phaseDelay=0;p.phased=4;
  for(const b of w.players)if(b.platformId===p.id&&!b.blink)launch(b,b.vx+p.vx,b.vy+p.vy);
  emit(w,'phase',p,p.rad*2,.47);return
 }
 if(!p.phased)return;
 p.phased=Math.max(0,p.phased-dt);
 if(p.phased<=1e-7){
  p.phased=0;
  for(const b of w.players)if(tangible(b)&&roundedGap(p,b.r,b.x,b.y)<0){
   clearOfWalls(w,b);launch(b,b.vx,b.vy);w.reset(b)
  }
  emit(w,'phase',p,p.rad*2,.4)
 }
}

const slowCurve=[[0,1,-1.628,-1.628],[1.001,0,-.02,-.02]];
export function timeFactor(state){
 const stop=state.stop;if(!stop)return 1;
 return clamp(curveValue(slowCurve,10-stop.remaining),0,1)
}
export function followAnchor(p,point){
 const k=(p.sizeFactor||1)/point.base;
 return worldPoint(p,point.offset.x*k,point.offset.y*k)
}
export function makeAnchor(p,q){
 return {wall:p.id,offset:localPoint(p,q.x,q.y),base:p.sizeFactor||1,turn:Math.atan2(q.ny,q.nx)-p.angle}
}

