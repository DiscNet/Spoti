// Transient round state. Gameplay uses 60 fixed updates per second, positions
// in canvas units, directions in world space, and stable IDs for attachments.
import {ACTIONS,ABILITIES} from './roster.js';
import {roundedGap,roundedNearest,roundedSurface,localPoint,worldPoint} from './rounded-rect.js?v=1';
import {rayCircle,traceGrowthCast,closestGrowthTarget} from './growth-ray.js?v=7';
import {setPlatformPose,setPlatformSize} from './platform-physics.js?v=9';
import {chargeAbilitySlot} from './ability-slots.js?v=7';
import {curveValue} from './platform-transform.js?v=1';

export const createActions=()=>({next:1,items:[],effects:[],stop:null,elapsed:0});
export const live=p=>!p.swallowed&&!p.phased;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const wall=(w,id)=>w.map.platforms.find(p=>p.id===id&&live(p));
const norm=(x,y)=>{const m=Math.hypot(x,y)||1;return {x:x/m,y:y/m}};
const move=(p,v,d)=>({x:p.x+d*v.x,y:p.y+d*v.y});
const dir=a=>({x:Math.cos(a),y:Math.sin(a)});
const enemy=(a,b)=>a!==b&&!b.eliminated&&!b.blink&&a.seat!==b.seat;
const unit=b=>b.r/.76;
const duration={1:25/60,7:25/60,4:.25,19:.25,12:5/60,6:.34,10:40/60,27:35/60,36:45/60};
export const aiming=b=>b.action&&[4,6,10,19,27,36].includes(b.action.id)&&b.action.phase==='start';
export const frozen=(w,b)=>!!w.state.stop&&b.seat!==w.state.stop.seat&&b.team?.id!==w.state.stop.team;

function aim(b,raw){
 const v=raw.direction||(raw.pointer?{x:raw.pointer.x-b.x,y:raw.pointer.y-b.y}:raw.move);
 const x=v?.x??(+!!raw.right- +!!raw.left),y=v?.y??(+!!raw.down- +!!raw.up);
 if(Math.hypot(x,y)>.1)return Math.atan2(y,x);
 return b.action?.angle??Math.atan2(b.grounded?b.nx*b.facing:0,b.grounded?-b.ny*b.facing:b.facing||1)
}
export function segmentDistance(a,b,p){
 const x=b.x-a.x,y=b.y-a.y,t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
 return Math.hypot(a.x+t*x-p.x,a.y+t*y-p.y)
}
function fx(w,type,p,r,life,extra={}){
 if(w.state.effects.length>=64)w.state.effects.shift();
 w.state.effects.push({type,x:p.x,y:p.y,r,life,age:0,...extra})
}
function add(w,type,b,props,limit=5){
 const s=w.state,seat=b.seat,slot=b.activeAbilitySlot;
 const old=s.items.filter(p=>p.type===type&&p.seat===seat&&p.slot===slot&&!p.gone);
 while(old.length>=limit)old.shift().gone=true;
 if(s.items.length>=64)s.items.shift();
 const p={id:s.next++,type,seat,slot,x:b.x,y:b.y,vx:0,vy:0,age:0,life:90,angle:0,r:b.r,color:b.color,...props};
 s.items.push(p);return p
}
function launch(b,x,y){
 if(b.grounded){b.detachId=b.platformId;b.detachTime=.1}
 b.grounded=false;b.platformId=null;b.nx=0;b.ny=-1;b.surfaceSpeed=0;
 b.selfVx=b.selfVy=0;b.vx=b.externalVx=x;b.vy=b.externalVy=y
}
function attach(b,p,q){
 b.x=q.x;b.y=q.y;b.surfaceU=q.u;b.nx=q.nx;b.ny=q.ny;b.grounded=true;b.platformId=p.id;
 b.selfVx=b.selfVy=b.externalVx=b.externalVy=b.vx=b.vy=0;b.surfaceSpeed=0;b.detachTime=0;
}
function anchor(p,q){return {wall:p.id,offset:localPoint(p,q.x,q.y),base:p.sizeFactor||1,turn:Math.atan2(q.ny,q.nx)-p.angle}}
function follow(w,o){
 const p=wall(w,o.wall);if(!p)return false;
 const k=(p.sizeFactor||1)/o.base;
 Object.assign(o,worldPoint(p,o.offset.x*k,o.offset.y*k));o.angle=p.angle+o.turn;return true
}
export function rescue(w,b){
 const marks=w.state.items.filter(p=>p.type==='revive'&&p.seat===b.seat&&!p.gone);
 if(!marks.length)return false;
 for(const [i,o] of marks.entries()){
  o.gone=true;fx(w,'revive',o,5*unit(b),.85,{seat:b.seat});
  if(i){add(w,'clone',b,{x:o.x,y:o.y,r:b.r,life:120},3);continue}
  Object.assign(b,{x:o.x,y:o.y,action:null,hook:null,blink:0,hiddenTime:0,trail:[],trailPos:null,reviving:.6});
  launch(b,0,0);w.reset(b);
 }
 return true
}
export function deflectDeath(w,b,cause){
 if(b.action?.id===2&&!['water','hole','crush','void'].includes(cause))return true;
 if(b.blink>0)return true;
 if(!rescue(w,b))return false;
 w.sound('heal');return true
}
function harm(w,b,cause){
 if(!b.eliminated&&!b.blink&&!w.sheltered(b))w.eliminate(b,false,cause)
}
function touch(w,b,from,r,cause){
 for(const p of w.players)if(enemy(b,p)&&segmentDistance(from,b,p)<r+p.r)harm(w,p,cause);
 for(const o of w.state.items)if(!o.gone&&o.type==='mine'&&segmentDistance(from,b,o)<r+o.r)explode(w,o)
}
function explosion(w,o,r,cause){
 const u=w.map.scale;
 fx(w,'blast',o,r,.62);w.sound('blast');
 for(const b of w.players){
  if(b.eliminated||b.blink)continue;
  const d=dist(o,b);
  if(d<r+b.r)harm(w,b,cause);
  else if(d<r*1.7){const n=norm(b.x-o.x,b.y-o.y);launch(b,b.vx+n.x*20*u,b.vy+n.y*20*u)}
 }
 for(const p of w.map.platforms){
  if(!live(p))continue;
  const gap=roundedGap(p,0,o.x,o.y);if(gap>=r*1.7)continue;
  const n=norm(p.x-o.x,p.y-o.y),force=(1-clamp(gap/(r*1.7),0,1))*350*u/p.mass;
  p.vx+=n.x*force;p.vy+=n.y*force;p.omega+=clamp((o.x-p.x)/u,-5,5)*.15;
 }
 ignite(w,o,r)
}
export function ignite(w,o,r){
 for(const p of w.state.items)if(!p.gone&&!p.blink&&['cloud','mine','grenade'].includes(p.type)&&dist(o,p)<r+p.r)
   p.fuse=Math.min(p.fuse??Infinity,.1+(p.id%5)*.032)
}
function explode(w,p){
 if(p.gone)return;
 p.gone=true;const u=w.map.scale;
 if(p.type==='smoke'){
  w.sound('smoke');
  for(let i=0;i<4;i++){
   const v=dir((i+.5)*Math.PI/2);
   add(w,'cloud',{...p,activeAbilitySlot:p.slot},{x:p.x+v.x*u*2,y:p.y+v.y*u*2,vx:v.x*u*4,vy:v.y*u*4,r:u*4,life:14},20)
  }
 }else explosion(w,p,(p.type==='cloud'?5:p.type==='mine'?6:5.5)*u,p.type)
}
function gust(w,b){
 const u=unit(b),R=14*u;fx(w,'gust',b,R,.4,{seat:b.seat});
 const force=(p,k)=>{const d=dist(p,b),n=norm(p.x-b.x,p.y-b.y);return {x:n.x*k*u*(1-d/R),y:n.y*k*u*(1-d/R)}};
 for(const other of w.players)if(enemy(b,other)&&dist(b,other)<R){
  if(frozen(w,other)){harm(w,other,'gust');continue}
  const f=force(other,95);launch(other,other.vx+f.x,other.vy+f.y);
 }
 for(const p of [...w.state.items,...w.arrows,...w.rockets,...w.holes]){
  if(p.wall!=null||p.gone||dist(b,p)>=R)continue;
  const f=force(p,95);p.vx=(p.vx||0)+f.x;p.vy=(p.vy||0)+f.y;
  if(p.a!==undefined)p.a=Math.atan2(p.vy,p.vx)
 }
 for(const p of w.map.platforms)if(live(p)&&roundedGap(p,0,b.x,b.y)<R){
   const n=norm(p.x-b.x,p.y-b.y);p.vx+=n.x*600*u/p.mass;p.vy+=n.y*600*u/p.mass;
 }
}
function place(w,b,a){
 const p=wall(w,b.platformId);if(!p||!b.grounded)return false;
 const q=roundedNearest(p,0,b.x,b.y),u=unit(b);
 add(w,a.id===1?'coil':'engine',b,{x:q.x,y:q.y,...anchor(p,q),r:u,life:a.id===1?600:5.5181},a.id===1?2:4);
 return true
}
function toss(w,b,a){
 const u=w.map.scale,v=dir(a.angle),charge=clamp((a.age-.15)*1.5,0,1);
 const type={4:'grenade',19:'smoke',12:'mine',6:'boulder'}[a.id],stone=type==='boulder',mine=type==='mine';
 const n=mine?(b.grounded?{x:b.nx,y:b.ny}:{x:0,y:-1}):v;
 const r=unit(b)*(mine?1.24:stone?2.1:.93);
 const start=move(b,n,b.r+r+.12*u);
 const speed=mine?10:stone?(225+charge*495)/8:(54+charge*(a.id===4?106:81))/(a.id===4?3:2.4);
 const obj=add(w,type,b,{...start,r,vx:n.x*speed*u+b.vx*.6,vy:n.y*speed*u+b.vy*.6,life:mine?120:stone?20:7,
  fuse:mine||stone?null:type==='grenade'?3:5,material:w.map.biome},mine?4:6);
 if(stone&&a.carried){
  const carried=w.state.items.find(o=>o.id===a.carried);
  if(carried){carried.held=null;Object.assign(carried,{x:obj.x,y:obj.y,vx:obj.vx,vy:obj.vy});obj.gone=true}
 }
 if(!b.grounded)launch(b,b.vx-v.x*6*u,b.vy-v.y*6*u)
}
function copyTarget(w,b,hit,v){
 const p=hit.target,u=w.map.scale;if(!p)return;
 const o={x:p.x,y:p.y,vx:v.x*35*u,vy:v.y*35*u,r:p.r||u};
 if(hit.kind==='platform'){
  const index=w.map.platforms.findIndex(q=>q.copy&&q.ownerSeat===b.seat&&q.ownerSlot===b.activeAbilitySlot);
  if(index<0&&w.map.platforms.length>=32)return;
  const len=p.half+p.rad+(p.halfY||0),x=clamp(p.x+v.x*len,2*u,w.map.width-2*u),y=Math.max(2*u,p.y+v.y*len);
  if(index>=0)w.retire(index);
  const c={id:index<0?w.map.platforms.length:index,copy:true,created:true,texture:p.texture,ownerSeat:b.seat,ownerSlot:b.activeAbilitySlot,color:b.color,
   angle:p.angle,homeAngle:p.angle,x,y,homeX:x,homeY:y,half:p.half,halfY:p.halfY||.01*u,rad:p.rad,sizeFactor:p.sizeFactor||1,
   mass:p.mass,inertia:p.inertia,worldUnit:u,vx:o.vx,vy:o.vy,omega:0,loadX:0,loadY:0,loadTorque:0};
  setPlatformPose(c,x,y,c.angle);w.map.platforms[c.id]=c;
 }else if(hit.kind==='player'){
  add(w,'clone',b,{...o,seat:p.seat,color:p.color,life:240},3)
 }else if(hit.kind==='item'){
  const {id,age,slot,seat,...properties}=p;
  add(w,p.type,b,{...properties,...o,life:p.life-age},6)
 }else if(hit.kind==='hole'){p.mass*=2;p.vx+=o.vx*.1;p.vy+=o.vy*.1}
 else if(hit.kind==='arrow'){w.arrows.push({...p,...o,stuck:null,seat:b.seat,age:0,a:Math.atan2(v.y,v.x)})}
}
function ray(w,b,a){
 const u=w.map.scale,v=dir(a.angle),m=w.map;
 const h=traceGrowthCast(b,a.angle,unit(b),100*u,w.players.filter(t=>!t.blink&&!w.sheltered(t)),m.platforms.filter(live),w.holes.filter(h=>!h.blink),m.biome===2?undefined:m.water);
 const {origin}=h;
 for(const [kind,list] of [['item',w.state.items],['arrow',w.arrows]])for(const o of list){
  if(o.gone||o.blink||o.held!=null)continue;
  const t=rayCircle(origin.x,origin.y,v.x,v.y,o.x,o.y,o.r||u*.35);
  if(t<h.distance&&(!h.bounce||t<dist(origin,h.bounce)))Object.assign(h,{target:o,kind,distance:t,...move(origin,v,t),bounce:null})
 }
 fx(w,'ray',origin,u,.32,{ex:h.x,ey:h.y,bounce:h.bounce,id:a.id,seat:b.seat});
 const o=h.target;if(!o)return;
 if(a.id===36)copyTarget(w,b,h,v);
 if(a.id===27){
  if(h.kind==='platform'||h.kind==='player')w.shrink(o,h.kind);
  else if(h.kind==='hole'){o.mass=Math.max(.5,o.mass*.8);o.r*=.9}
  else if(o.r)o.r=Math.max(.2*u,o.r*.64)
 }
 if(a.id===10){
  if(h.kind==='player'){
   if(o.action?.id===2)o.r=o.action.original;
   o.blink=.65;o.trail=[];o.action=null;o.hook=null;launch(o,0,0);w.reset(o);
  }else if(h.kind==='platform'){
   o.phased=4;
   for(const p of w.players)if(p.platformId===o.id)launch(p,p.vx,p.vy);
  }else{o.blink=4}
 }
 return h.kind
}
function beam(w,b,a,dt){
 const u=w.map.scale,v=dir(a.angle),start=move(b,v,unit(b));
 const end=move(start,v,u*130);Object.assign(a,{x:start.x,y:start.y,ex:end.x,ey:end.y});
 const r=u*(a.merged?2.2:1.1)*Math.min(1,a.t*9);
 for(const p of w.players)if(enemy(b,p)&&segmentDistance(start,end,p)<p.r+r)harm(w,p,'beam');
 for(const p of w.state.items)if(!p.gone&&segmentDistance(start,end,p)<p.r+r&&['cloud','mine','grenade','smoke'].includes(p.type))explode(w,p);
 for(const p of w.holes)if(segmentDistance(start,end,p)<p.r+r){p.vx+=v.x*25*u*dt;p.vy+=v.y*25*u*dt}
 for(const other of w.players){
  const o=other.action;if(other===b||o?.id!==34||o.phase!=='beam')continue;
  const d=dir(o.angle),div=v.x*d.y-v.y*d.x;if(Math.abs(div)<.0001)continue;
  const dx=o.x-start.x,dy=o.y-start.y,t=(dx*d.y-dy*d.x)/div,s=(dx*v.y-dy*v.x)/div;
  if(t>0&&s>0&&t<100*u&&s<100*u){
   const at=move(start,v,t),mix=norm(v.x+d.x,v.y+d.y),exit=move(at,mix,130*u);
   a.merged=o.merged=true;a.join={...at,ex:exit.x,ey:exit.y};
   for(const p of w.players)if(segmentDistance(at,exit,p)<p.r+2.25*u)harm(w,p,'beam');
  }
 }
}

// Each object is integrated in short sweeps. Fast throws and moving anchors
// can cross several pixels even within one fixed tick.
function bounce(w,p,dt,elasticity){
 const u=w.map.scale;
 p.vy+=(102*u-1.9*p.vy)*dt*w.map.gravity;
 const n=clamp(Math.ceil(Math.hypot(p.vx,p.vy)*dt/Math.max(.5,.36*p.r)),1,48);
 let hit=false;
 for(let i=0;i<n;i++){
  p.x+=p.vx*dt/n;p.y+=p.vy*dt/n;
  for(const platform of w.map.platforms){
   if(!live(platform)||roundedGap(platform,p.r,p.x,p.y)>0)continue;
   const q=roundedNearest(platform,p.r,p.x,p.y);
   const vx=platform.vx-platform.omega*(q.y-platform.y),vy=platform.vy+platform.omega*(q.x-platform.x);
   const closing=(p.vx-vx)*q.nx+(p.vy-vy)*q.ny;
   p.x=q.x+q.nx*.002*u;p.y=q.y+q.ny*.002*u;
   if(closing>=0)continue;
   const j=-(1+elasticity)*closing;
   p.vx=(p.vx+q.nx*j)*.985;p.vy=(p.vy+q.ny*j)*.985;
   platform.vx-=q.nx*j/Math.max(2,platform.mass);platform.vy-=q.ny*j/Math.max(2,platform.mass);
   hit=true
  }
 }
 return hit
}
function projectile(w,o,dt){
 const u=w.map.scale;
 const holder=w.players.find(b=>b.action?.carried===o.id&&!b.eliminated);
 if(holder){o.x=holder.x;o.y=holder.y-3*unit(holder);return}
 o.held=null;
 if(o.magnetOwner!=null)return;
 const before={x:o.x,y:o.y};
 if(o.type==='mine'){
  let target;
  if(o.age>=2){
   target=w.players.filter(b=>!b.eliminated&&!b.blink&&!b.hiddenTime&&b.seat!==o.seat&&dist(o,b)<6*u+b.r)
    .sort((a,b)=>dist(a,o)-dist(b,o))[0];
   if(target&&!o.chasing){o.chasing=true;o.fuse=1.11}
  }
  if(o.chasing&&target&&o.fuse<=.75){
   const d=norm(target.x-o.x,target.y-o.y);o.vx+=d.x*dt*u*450/7;o.vy+=d.y*dt*u*450/7;
  }else{o.vx*=.95;o.vy*=.95}
  o.x+=o.vx*dt;o.y+=o.vy*dt+Math.sin(o.age*Math.PI*2/1.4)*u*dt*1.2;
 }else if(o.type==='cloud'){
  o.vx*=.978;o.vy*=.978;o.x+=o.vx*dt;o.y+=o.vy*dt
 }else if(o.type==='clone'){
  const origin=w.players.find(b=>b.seat===o.seat);if(!origin||origin.eliminated){o.gone=true;return}
  o.vx+=(origin.vx-o.vx)*.19;
  if(o.lastGround&&!origin.grounded&&origin.vy<0)o.vy=origin.vy;
  o.lastGround=origin.grounded;bounce(w,o,dt,.08);
  o.x=clamp(o.x,o.r,w.map.width-o.r);
 }else{
  const impact=bounce(w,o,dt,o.type==='boulder'?.78:.5);
  o.angle+=dt*(o.vx/(o.r||1));
  if(impact&&o.type==='smoke'){explode(w,o);return}
 }
 if(o.fuse!=null){o.fuse-=dt;if(o.fuse<=0){explode(w,o);return}}
 const armed=o.age>(o.type==='mine'?2:o.type==='smoke'?.14:.3);
 if(o.type!=='cloud'&&o.type!=='clone')for(const p of w.players){
  if(p.eliminated||p.blink||(!armed&&p.seat===o.seat))continue;
  if(segmentDistance(before,o,p)>=o.r+p.r)continue;
  if(o.type==='boulder'){
   if(Math.hypot(o.vx,o.vy)>8*u)harm(w,p,'boulder');
  }else if(o.type!=='mine'||armed){explode(w,o);return}
 }
 for(const h of w.holes){
  if(h.blink)continue;
  const d=dist(h,o);if(d<o.r+h.r){o.gone=true;h.mass+=.5;break}
  if(d>h.r*6+u*5)continue;
  const n=norm(h.x-o.x,h.y-o.y),k=clamp(h.mass*u*u/Math.max(d*d,1),0,40)*u*dt*5;
  o.vx+=n.x*k;o.vy+=n.y*k
 }
 if(o.y-o.r>w.map.water||o.x< -20*u||o.x>w.map.width+20*u||o.y< -60*u)o.gone=true
}
function handleLine(w,b,dt,raw){
 const h=b.hook;if(!h)return;
 const u=w.map.scale;
 if(raw.jump){b.hook=null;return}
 if(h.flight){
  const v=dir(h.angle),range=100*u*dt;
  const target=closestGrowthTarget(h.x,h.y,v.x,v.y,range,w.players,w.map.platforms.filter(live),[],undefined,b.seat);
  for(const o of w.state.items)if(!o.gone){
   const d=rayCircle(h.x,h.y,v.x,v.y,o.x,o.y,o.r);
   if(d<target.distance)Object.assign(target,{target:o,distance:d,kind:'item',...move(h,v,d)});
  }
  h.x=target.x;h.y=target.y;h.travel+=range;
  if(!target.target){if(h.travel>108*u)b.hook=null;return}
  h.flight=false;h.length=dist(h,b);
  if(target.kind==='platform')Object.assign(h,anchor(target.target,roundedNearest(target.target,0,h.x,h.y)));
  else if(target.kind==='player')h.player=target.target.seat;
  else h.item=target.target.id
 }
 let p=null;
 if(h.wall!=null){if(!follow(w,h)){b.hook=null;return}}
 else{
  p=h.player!=null?w.players.find(o=>o.seat===h.player):w.state.items.find(o=>o.id===h.item);
  if(!p||p.eliminated||p.gone||p.blink){b.hook=null;return}
  h.x=p.x;h.y=p.y
 }
 const n=norm(h.x-b.x,h.y-b.y),d=dist(h,b);
 if(raw.slots?.[h.slot])h.length=Math.max(.25*u,h.length-24*u*dt);
 if(d<1.1*u||d>140*u){b.hook=null;return}
 if(d<=h.length)return;
 const k=Math.min(15*u,(d-h.length)*9)*dt*10;
 launch(b,b.vx+n.x*k,b.vy+n.y*k);
 if(p){if(h.player!=null)launch(p,p.vx-n.x*k*.5,p.vy-n.y*k*.5);else{p.vx-=n.x*k;p.vy-=n.y*k}}
}
const engineKeys=[[0,0,-.1068,-.1068],[1.4461,29.0352,7.0869,7.0869],[3.9635,7.7462,-7.6133,-7.6133],[5.5181,0,.0663,.0663]];
function updateAnchors(w,o,dt){
 const platform=wall(w,o.wall);
 if(!platform){if(!w.map.platforms[o.wall]?.phased)o.gone=true;o.sleeping=true;o.tip=null;return}
 o.sleeping=false;
 follow(w,o);
 const n=dir(o.angle),u=w.map.scale;
 if(o.type==='coil'){o.tip=move(o,n,3*o.r);return}
 const power=curveValue(engineKeys,o.age)*dt*60*u/Math.max(1,platform.mass);
 platform.vx-=n.x*power;platform.vy-=n.y*power;
 const rx=(o.x-platform.x)/u,ry=(o.y-platform.y)/u;
 platform.omega+=clamp((ry*n.x-rx*n.y)*power/u*platform.mass/platform.inertia,-.12,.12);
 platform.homeX=clamp(platform.x,3*u,w.map.width-3*u);
 platform.homeY=clamp(platform.y,3*u,w.map.height-2*u);
 const end=move(o,n,4*o.r);
 for(const b of w.players)if(!b.eliminated&&b.seat!==o.seat&&segmentDistance(o,end,b)<b.r+o.r*.5)harm(w,b,'engine');
 ignite(w,end,1.7*o.r)
}
export function connectedCoils(items){
 const out=[],pairs=new Map();
 for(const o of items){
  if(o.type!=='coil'||!o.tip||o.gone||o.blink)continue;
  const key=o.seat+'-'+o.slot,other=pairs.get(key);
  if(other&&o.age>.2&&o.age%4<3.65)out.push([other.tip,o.tip,o.age]);
  pairs.set(key,o)
 }
 return out
}
// GameSessionHandler.TimeBeforeSuddenDeath and AnimateVelocity.suddenDeathYSpeed.
// Stagger the last movement in a stable order so rematches are reproducible.
const lastWave=[[0,0,-.4655,-.4655],[.386,-10,-.0278,-.0278],[1.1515,34.6023,.0628,.0628],[1.6245,.1137,-.1424,-.0337],[5,0,-.0337,-.0337]];
function suddenDeath(w,p,dt){
 const age=w.state.elapsed-120-(p.id*37%101)/100;
 if(age<=0||p.swallowed||p.phased)return;
 const speed=curveValue(lastWave,age);
 p.homeY+=(.4+3*age-speed)*w.map.scale*dt;
 if(p.y-p.half-p.rad-(p.halfY||0)>w.map.water){p.swallowed=true;w.retire(p.id)}
}
export function worldStep(w,dt){
 const s=w.state;
 if(s.stop){s.stop.remaining-=dt;if(s.stop.remaining<=0)s.stop=null}
 for(const e of s.effects)e.age+=dt;
 s.effects=s.effects.filter(e=>e.age<e.life);
 if(s.stop)return;
 s.elapsed+=dt;
 for(const p of w.map.platforms){
  if(w.competitive&&s.elapsed>=120)suddenDeath(w,p,dt);
  if(p.phased>0)p.phased=Math.max(0,p.phased-dt);
  if(p.restore>0&&!p.swallowed){
   p.restore-=dt;
   if(p.restore<=0&&p.originalSize){
    setPlatformSize(p,p.originalSize);p.originalSize=null;
   }
  }
 }
 for(const o of s.items.slice()){
  if(o.gone)continue;
  if(o.blink){o.blink=Math.max(0,o.blink-dt);continue}
  o.age+=dt;
  if(o.age>=o.life){o.gone=true;continue}
  if(o.wall!=null)updateAnchors(w,o,dt);else if(o.type!=='revive')projectile(w,o,dt)
 }
 for(const [a,b] of connectedCoils(s.items)){
  for(const p of w.players)if(segmentDistance(a,b,p)<p.r+.16*w.map.scale)harm(w,p,'tesla');
  for(const p of s.items)if(['smoke','grenade','mine','cloud'].includes(p.type)&&segmentDistance(a,b,p)<p.r)explode(w,p);
 }
 for(const a of w.arrows){
  if(a.stuck||a.blink)continue;
  const end={x:a.x+a.vx*dt,y:a.y+a.vy*dt};
  const p=s.items.find(o=>!o.gone&&!o.blink&&['mine','grenade','smoke','clone','boulder'].includes(o.type)&&segmentDistance(a,end,o)<o.r);
  if(!p)continue;
  if(p.type==='clone')p.gone=true;else if(p.type!=='boulder')explode(w,p);
  a.spent=true
 }
 for(const rocket of w.rockets)ignite(w,rocket,rocket.r||w.map.scale);
 s.items=s.items.filter(p=>!p.gone);
}
function begin(w,b,id,raw){
 if(!ACTIONS.includes(id)||([1,7,6].includes(id)&&!b.grounded)||id===8&&w.state.stop)return;
 const angle=aim(b,raw),u=unit(b),slot=b.activeAbilitySlot;
 const a=b.action={id,angle,slot,t:0,age:0,ground:b.grounded,phase:'start',dir:b.facing||1};
 if(aiming(b))w.slow(b);
 if(id===22){w.sound('invisible');b.hiddenTime=6;finish(b);return}
 b.hiddenTime=0;
 if(id===33){w.sound('hook');b.hook={...move(b,dir(angle),u*.5),slot,angle,flight:true,travel:0};finish(b);return}
 if(id===13){
  w.sound('heal');add(w,'revive',b,{life:900,r:1.25*u},1);fx(w,'revive',b,4*u,.8,{seat:b.seat});phase(a,'exit');return
 }
 if(id===11){w.sound('gust');gust(w,b);phase(a,'exit');return}
 if(id===6){
  const closest=w.state.items.filter(o=>!o.gone&&['grenade','mine','boulder','smoke'].includes(o.type)&&dist(o,b)<5*u).sort((p,q)=>dist(b,p)-dist(b,q))[0];
  if(closest){a.carried=closest.id;closest.held=b.seat}
 }
 if(id===2){a.original=b.r;b.r=2.1*u;launch(b,b.vx,b.vy+4*u)}
 if(id===30){a.angle=Math.atan2(b.vy||1,b.vx||0);a.speed=clamp(Math.hypot(b.vx,b.vy)/u,12,75);launch(b,b.vx,b.vy)}
 if(id===23){launch(b,0,-12*u)}
 if(id===5){a.dir=raw.left?-1:raw.right?1:b.facing||1}
 if(id===2||id===30||id===23)w.sound(({2:'rock',30:'drill',23:'meter'})[id])
}
function phase(a,next){a.phase=next;a.t=0}
function finish(b,cooldown){
 const a=b.action;if(!a)return;
 if(a.id===2)b.r=a.original;
 chargeAbilitySlot(b,a.id,cooldown??ABILITIES[a.id][1]);b.action=null
}
function stepRoll(w,b,a,held,input,dt){
 const u=w.map.scale;
 if(input.jump){
  const v={x:b.nx||0,y:b.ny||-1};launch(b,v.x*30*u+clamp(b.vx,-26*u,26*u),v.y*30*u);finish(b);return 'own'
 }
 if(a.phase==='start'){
  if(held&&a.age<10)return 'lock';
  if(!b.grounded||a.age<.15){finish(b);return 'lock'}
  w.sound('roll');a.charge=clamp(a.age,0,1);phase(a,'roll')
 }
 if(a.t>=2){finish(b);return 'lock'}
 const speed=curveValue([[0,.32,1.7,1.7],[.4,1,.0139,.0139],[1.1,0,.0127,.0127]],a.t/2);
 const distance=(100+400*a.charge)*speed*dt*u;
 const steps=Math.ceil(distance/Math.max(1,b.r*.45));
 for(let i=0;i<steps;i++){
  const p=wall(w,b.platformId);if(!p){finish(b);return 'lock'}
  const from={x:b.x,y:b.y},q=roundedSurface(p,b.r,b.surfaceU+a.dir*distance/steps);
  const next=w.map.platforms.find(o=>o!==p&&live(o)&&roundedGap(o,b.r,q.x,q.y)<-.003*u);
  if(next){
   const r=roundedNearest(next,b.r,q.x,q.y);
   const choices=[1,-1].map(sign=>[sign,roundedSurface(next,b.r,r.u+sign*b.r*.55)]);
   choices.sort((l,h)=>roundedGap(p,b.r,h[1].x,h[1].y)-roundedGap(p,b.r,l[1].x,l[1].y));
   a.dir=choices[0][0];attach(b,next,r)
  }else attach(b,p,q);
  touch(w,b,from,b.r*1.65,'roll');
  if(b.eliminated||b.action!==a)break;
  if(b.y>=w.map.water){w.eliminate(b,true);break}
 }
 return 'own'
}
function drill(w,b,a,held,dt){
 const u=w.map.scale,from={x:b.x,y:b.y},v=dir(a.angle);
 const under=w.map.platforms.some(p=>live(p)&&roundedGap(p,b.r,b.x,b.y)<0);
 if(!held)a.end=true;
 if(a.end&&!under&&a.age>.18){launch(b,b.vx*.75,b.vy*.75);finish(b);return 'own'}
 if(under!==!!a.under){a.speed*=under?.66:1.5;a.under=under;fx(w,'dust',b,3*u,.32)}
 a.speed=clamp(a.speed+(6+v.y*45)*dt,under?10:8,85);
 launch(b,v.x*a.speed*u,v.y*a.speed*u);b.x+=b.vx*dt;b.y+=b.vy*dt;
 touch(w,b,from,b.r*1.32,'drill');
 if(b.x<b.r||b.x>w.map.width-b.r||b.y<0||b.y>=w.map.water){
  b.x=clamp(b.x,b.r,w.map.width-b.r);b.y=Math.max(b.r,b.y);
  if(b.y>=w.map.water)w.eliminate(b,true);else finish(b)
 }
 return 'own'
}
function meteor(w,b,a,held,dt){
 const u=w.map.scale;
 if(a.phase==='start'){
  const old=a.age-dt;b.y-=((a.age<.6?12*(1-a.age/.6):.5)*dt*u);
  if(a.age>=.6&&(!held||old>=2.6))phase(a,'drop');
  return 'own'
 }
 const from={x:b.x,y:b.y},step=125*u*dt;
 for(let i=0;i<10;i++){
  b.y+=step/10;
  const p=w.map.platforms.find(q=>live(q)&&roundedGap(q,b.r,b.x,b.y)<=0);
  touch(w,b,from,b.r*1.4,'meteor');
  if(!b.action||b.eliminated)return 'own';
  if(p){
   attach(b,p,roundedNearest(p,b.r,b.x,b.y));p.vy+=250*u/p.mass;
   fx(w,'meteor',b,7*u,.54);w.sound('meteor');
   for(const other of w.players)if(enemy(b,other)&&dist(b,other)<10*u){const v=norm(other.x-b.x,other.y-b.y);launch(other,v.x*50*u,(v.y-1)*25*u)}
   ignite(w,b,7*u);finish(b);return 'own';
  }
  if(b.y>=w.map.water){w.eliminate(b,true);break}
 }
 return 'own'
}


// 'own' supplies motion, 'lock' keeps normal gravity and sticky contacts,
// 'pass' lets locomotion and the legacy slot handlers run.
export function playerAction(w,b,raw,input,dt){
 if(frozen(w,b))return 'own';
 if(b.blink){
  b.blink=Math.max(0,b.blink-dt);
  if(!b.blink){
   const map=w.map,options=map.starts.filter(s=>s.y<map.water-b.r&&map.platforms.every(p=>!live(p)||roundedGap(p,b.r,s.x,s.y)>.01));
   const spot=options[Math.floor(w.random()*options.length)]||map.starts[b.seat];
   b.x=spot.x;b.y=spot.y;launch(b,0,0);w.reset(b);fx(w,'revive',b,4*unit(b),.4,{seat:b.seat})
  }
  return 'own'
 }
 if(b.reviving>0){b.reviving=Math.max(0,b.reviving-dt);return 'own'}
 b.hiddenTime=Math.max(0,(b.hiddenTime||0)-dt);
 if(!b.action&&b.abilityPressed){
  b.hiddenTime=0;begin(w,b,b.loadout?.[b.activeAbilitySlot],raw)
 }
 handleLine(w,b,dt,{slots:raw.slots,jump:input.jump});
 const a=b.action;
 if(!a)return 'pass';
 const id=a.id,held=!!raw.slots?.[a.slot];
 a.age+=dt;a.t+=dt;
 if(a.phase==='exit'){
  if(a.t>=({1:.25,7:.25,11:.26,13:.28,34:.27,6:.46,4:.21,19:.21,12:.17}[id]??.34))finish(b,a.penalty);
  return 'lock'
 }
 const target=aim(b,raw),delta=Math.atan2(Math.sin(target-a.angle),Math.cos(target-a.angle));
 if(id===30){const d=(a.under?.6:7)*dt;a.angle+=clamp(delta,-d,d)}
 else if(id===34&&a.phase==='beam')a.angle+=clamp(delta,-.8*dt,.8*dt);
 else a.angle=target;
 if(id===2){
  const from={x:b.x,y:b.y};bounce(w,b,dt,.9);b.selfVx=b.vx;b.selfVy=b.vy;b.externalVx=b.externalVy=0;
  b.x=clamp(b.x,b.r,w.map.width-b.r);a.angle=(a.spin||0)+b.vx*dt/b.r;a.spin=a.angle;
  touch(w,b,from,b.r,'rock');
  if(b.y>=w.map.water)w.eliminate(b,true);else if(a.age>=2.5)finish(b);
  return 'own'
 }
 if(id===30)return drill(w,b,a,held,dt);
 if(id===23)return meteor(w,b,a,held,dt);
 if(id===5)return stepRoll(w,b,a,held,input,dt);
 if(id===8){
  if(!held||w.state.stop){finish(b,.4);return 'lock'}
  if(a.age>=9){w.state.stop={seat:b.seat,team:b.team?.id??b.seat,remaining:10};finish(b);w.sound('time')}
  return 'lock'
 }
 if(id===34){
  if(!held||a.age>5){phase(a,'exit');return 'lock'}
  if(a.phase==='start'&&a.age>=1){phase(a,'beam');w.sound('beam')}
  if(a.phase==='beam')beam(w,b,a,dt);
  return 'lock'
 }
 if(!held)a.released=true;
 if(a.age+1e-8<duration[id])return 'lock';
 if(id===1||id===7){
  if(!place(w,b,a)){finish(b,0);return 'lock'}
 }else if(id===12)toss(w,b,a);
 else if(!a.released&&a.age<12)return 'lock';
 else if([4,19,6].includes(id))toss(w,b,a);
 else {
  const hit=ray(w,b,a);
  if(id===10&&hit==='player')a.penalty=5;
 }
 phase(a,'exit');w.sound(({1:'coil',7:'propel',12:'mine',19:'throw',4:'throw',6:'throw',10:'blink',27:'scale',36:'swap'})[id]);return 'lock'
}

export function readActionState(s){
 const next=createActions();
 if(!s||!Array.isArray(s.items)||!Array.isArray(s.effects))return next;
 const point=o=>o&&[o.x,o.y,o.r,o.age].every(v=>Number.isFinite(v)&&Math.abs(v)<1e6)&&o.r>0;
 next.items=s.items.slice(0,64).filter(o=>point(o)&&['coil','engine','mine','grenade','smoke','boulder','clone','revive','cloud'].includes(o.type)&&[0,1].includes(o.seat));
 next.effects=s.effects.slice(0,64).filter(o=>point(o)&&Number.isFinite(o.life)&&o.life>0);
 if(s.stop&&[0,1].includes(s.stop.seat)&&s.stop.remaining>0&&s.stop.remaining<=10)next.stop=s.stop;
 next.elapsed=Number.isFinite(s.elapsed)?s.elapsed:0;
 return next
}
