// Transient round state. Gameplay uses 60 fixed updates per second, positions
// in canvas units, directions in world space, and stable IDs for attachments.
import {releaseLine,simulateLine} from './rope-motion.js';
import {tickBite} from './slime-contact.js';
import {ACTIONS,ABILITIES} from './roster.js';
import {roundedGap,roundedNearest,roundedSurface} from './rounded-rect.js?v=1';
import {rayCircle,closestGrowthTarget} from './growth-ray.js?v=7';
import {chargeAbilitySlot} from './ability-slots.js?v=7';
import {curveValue} from './platform-transform.js?v=1';
import {clamp,live,tangible,dist,norm,move,dir,unit,emit as fx,launch,attach,movingRockets,throwPose,makeAnchor as anchor,followAnchor,
 segmentDistance,sceneRay,resizeHit,stepLooseGrowth,resizeIsland,phaseHit,phasePlayer,phasePlatform,fanOut,copyIsland,
 duplicateHole,takeStone,launchStone,timeFactor} from './interactions.js';
export {segmentDistance,live};
export const createActions=()=>({next:1,items:[],effects:[],stop:null,elapsed:0});

const wall=(w,id)=>w.map.platforms.find(p=>p.id===id&&live(p));
const enemy=(a,b)=>a!==b&&!b.eliminated&&!b.blink&&a.seat!==b.seat;

const duration={1:25/60,7:25/60,4:.25,19:.25,12:5/60,6:.34,10:40/60,27:35/60,36:45/60};
export const aiming=b=>b.action&&[4,6,10,19,27,36].includes(b.action.id)&&b.action.phase==='start';
export const frozen=(w,b)=>!!w.state.stop&&b.seat!==w.state.stop.seat&&b.team?.id!==w.state.stop.team;

function aim(b,raw){
 const v=raw.direction||(raw.pointer?{x:raw.pointer.x-b.x,y:raw.pointer.y-b.y}:raw.move);
 const x=v?.x??(+!!raw.right- +!!raw.left),y=v?.y??(+!!raw.down- +!!raw.up);
 if(Math.hypot(x,y)>.1)return Math.atan2(y,x);
 return b.action?.angle??Math.atan2(b.grounded?b.nx*b.facing:0,b.grounded?-b.ny*b.facing:b.facing||1)
}
function add(w,type,b,props,limit=5){
 const s=w.state,seat=b.seat,slot=b.activeAbilitySlot;
 const old=s.items.filter(p=>p.type===type&&p.seat===seat&&p.slot===slot&&!p.gone);
 while(old.length>=limit)old.shift().gone=true;
 if(s.items.length>=64)s.items.shift();
 const p={id:s.next++,type,seat,slot,x:b.x,y:b.y,vx:0,vy:0,age:0,life:90,angle:0,r:b.r,color:b.color,...props};
 s.items.push(p);return p
}
function follow(w,o){
 const p=wall(w,o.wall);if(!p)return false;
 Object.assign(o,followAnchor(p,o));o.angle=p.angle+o.turn;return true
}
export function rescue(w,b){
 const marks=w.state.items.filter(p=>p.type==='revive'&&p.seat===b.seat&&!p.gone);
 if(!marks.length){
  const twin=w.state.items.find(o=>o.type==='clone'&&o.seat===b.seat&&tangible(o));
  if(!twin)return false;
  twin.gone=true;releaseLine(b);
  Object.assign(b,{x:twin.x,y:twin.y,action:null,hook:null,bite:null,ragdoll:null,blink:0,hiddenTime:0,trail:[],trailPos:null,reviving:.14});
  launch(b,twin.vx,twin.vy);w.reset(b);fx(w,'copy',b,3*unit(b),.32,{seat:b.seat});return true
 }
 for(const [i,o] of marks.entries()){
  o.gone=true;fx(w,'revive',o,5*unit(b),.85,{seat:b.seat});
  if(i){add(w,'clone',b,{x:o.x,y:o.y,r:b.r,life:120,facing:b.facing,grounded:false,nx:0,ny:-1,animState:'fall',animClock:0},3);continue}
  releaseLine(b);Object.assign(b,{x:o.x,y:o.y,action:null,hook:null,bite:null,ragdoll:null,blink:0,hiddenTime:0,trail:[],trailPos:null,reviving:.6});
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
 for(const o of w.state.items)if(tangible(o)&&o.type==='mine'&&segmentDistance(from,b,o)<r+o.r)explode(w,o)
}
function explosion(w,o,r,cause){
 const u=w.map.scale;
 fx(w,cause==='cloud'?'cloudBlast':'blast',o,r,cause==='cloud'?1.05:82/60);w.sound('blast');
 for(const t of w.state.items)if(t.type==='clone'&&dist(o,t)<r+t.r)t.gone=true;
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
 const scale=p.sizeFactor||1;
 if(p.type==='smoke'){
  w.sound('smoke');fx(w,'smokeBurst',p,5*u*scale,.6);
  for(const [x,y] of [[1,0],[.2,.5],[-1,-.6],[-.1,-.85]]){
   const d=dir(w.random()*2*Math.PI);
   add(w,'cloud',{...p,activeAbilitySlot:p.slot},{x:p.x+(x*6+d.x*.5)*u*scale,y:p.y+(y*6+d.y*.5)*u*scale,
    vx:x*u*2,vy:y*u*2,r:u*4*scale,life:20,sizeFactor:scale,angle:Math.atan2(d.y,d.x)},24)
  }
 }else explosion(w,p,(p.type==='cloud'?5:p.type==='mine'?6:5.5)*u*scale,p.type)
}
function gust(w,b){
 const u=unit(b),R=25*u;fx(w,'gust',b,R,.4,{seat:b.seat});
 const force=(p,k)=>{const d=dist(p,b),n=norm(p.x-b.x,p.y-b.y);return {x:n.x*k*u*(1-d/R),y:n.y*k*u*(1-d/R)}};
 for(const other of w.players)if(enemy(b,other)&&dist(b,other)<R){
  if(frozen(w,other)){harm(w,other,'gust');continue}
  const f=force(other,other.grounded?47.5:95);launch(other,other.vx+f.x,other.vy+f.y);
 }
 for(const p of [...w.state.items,...w.arrows,...movingRockets(w),...w.holes]){
  if(p.wall!=null||!tangible(p)||p.magnetOwner!=null||dist(b,p)>=R||p.type==='revive')continue;
  const f=force(p,95);p.vx=(p.vx||0)+f.x;p.vy=(p.vy||0)+f.y;
  if(p.a!==undefined){p.stuck=null;p.a=Math.atan2(p.vy,p.vx)}
  if(p.dx!==undefined){const d=norm(p.vx,p.vy);p.dx=d.x;p.dy=d.y;p.spriteAngle=Math.atan2(d.y,d.x)+Math.PI/2}
 }
 for(const p of w.map.platforms)if(live(p)&&roundedGap(p,0,b.x,b.y)<R){
   const n=norm(p.x-b.x,p.y-b.y);p.vx+=n.x*600*u/p.mass;p.vy+=n.y*600*u/p.mass;
 }
}
function place(w,b,a){
 const p=wall(w,b.platformId);if(!p||!b.grounded)return false;
 const q=roundedNearest(p,0,b.x,b.y),u=unit(b);
 const node=add(w,a.id===1?'coil':'engine',b,{x:q.x,y:q.y,...anchor(p,q),r:u,life:a.id===1?600:5.5181},a.id===1?2:4);
 node.angle=Math.atan2(q.ny,q.nx);
 fx(w,'dust',node,u*2.8,.42,{seat:b.seat,angle:node.angle});return true
}
function toss(w,b,a){
 const u=w.map.scale,v=dir(a.angle);
 const type={4:'grenade',19:'smoke',12:'mine',6:'boulder'}[a.id],stone=type==='boulder',mine=type==='mine';
 const pose=throwPose(w.map,b,a);
 if(stone&&a.carried!=null){
  const carried=w.state.items.find(o=>o.id===a.carried&&!o.gone);
  a.carried=null;
  if(!carried)return;
  const {x,y,vx,vy}=pose;
  Object.assign(carried,{x,y,vx,vy,held:null,armedAt:carried.age+.14});
 }else if(stone&&launchStone(w,{...pose,seat:b.seat,slot:a.slot,material:w.map.biome,color:b.color,angle:0,spin:-1})){
  fx(w,'dust',pose,4*u,.45,{seat:b.seat,angle:a.angle})
 }else{
  add(w,type,b,{...pose,sizeFactor:b.sizeFactor||1,life:mine?120:stone?20:7,
   armedAt:mine?2:type==='grenade'?.3:.14,fuse:mine||stone?null:type==='grenade'?3:5,material:w.map.biome},mine?4:6)
 }
 if(!b.grounded)launch(b,b.vx-v.x*6*u,b.vy-v.y*6*u)
}
function copyTarget(w,b,hit,v){
 const p=hit.target,u=w.map.scale;if(!p)return;
 const o={x:p.x,y:p.y,vx:v.x*35*u,vy:v.y*35*u,r:p.r||u};
 fx(w,'copy',hit,4*u,.4,{seat:b.seat});
 if(hit.kind==='platform'){
  if(p.stone){
   for(const offset of fanOut(w,{...p,r:p.rad},v,4))launchStone(w,{...p,...offset,slot:b.activeAbilitySlot,r:p.rad,seat:b.seat,color:b.color})
  }else copyIsland(w,b,p,v)
 }else if(hit.kind==='player'){
  if(p.action?.id===2){
   add(w,'boulder',b,{...o,r:2.1*u,life:30,material:w.map.biome},4)
  }else{
   const pos=move(p,v,3*p.r);
   add(w,'clone',b,{...o,...pos,seat:p.seat,color:p.color,life:3600,r:p.r,sizeFactor:p.sizeFactor||1,
    facing:p.facing,vy:-8*u,vx:v.x*12*u,grounded:false,nx:0,ny:-1,platformId:null,animState:'jump',animClock:0},3)
  }
 }else if(hit.kind==='item'){
  const {id,age,slot,seat,wall,offset,tip,held,magnetOwner,...properties}=p;
  if(wall!=null){
   const platform=w.map.platforms[wall];if(!platform)return;
   const base=roundedNearest(platform,0,p.x,p.y);
   for(const sign of [-1,1]){
    const q=roundedSurface(platform,0,base.u+sign*u*4);
    add(w,p.type,b,{...properties,x:q.x,y:q.y,life:p.life-age,...anchor(platform,q)},6)
   }
  }else{
   for(const offset of fanOut(w,p,v,p.type==='boulder'?4:3)){
    add(w,p.type,b,{...properties,...offset,life:Math.max(.1,p.life-age),armedAt:.1},12)
   }
  }
 }else if(hit.kind==='hole')duplicateHole(w,p,v);
 else if(hit.kind==='arrow'){
  for(const offset of fanOut(w,p,v,4)){
   if(w.arrows.length>=40)break;
   w.arrows.push({...p,...offset,stuck:null,seat:b.seat,age:0,a:offset.angle})
  }
 }else if(hit.kind==='rocket'){
  for(const offset of fanOut(w,p,v,3)){
   if(w.rockets.length>=32)break;
   const d=dir(offset.angle);
   w.rockets.push({...p,...offset,seat:b.seat,dx:d.x,dy:d.y,spriteAngle:offset.angle+Math.PI/2,releaseAge:0,age:0})
  }
 }
}
function ray(w,b,a){
 const u=w.map.scale,h=sceneRay(w,b,a.angle,100*u);
 fx(w,'ray',h.origin,u,.32,{ex:h.x,ey:h.y,bounce:h.bounce,id:a.id,seat:b.seat});
 if(h.bounce)fx(w,'splash',h.bounce,3*u,.44);
 if(!h.target)return;
 if(a.id===36)copyTarget(w,b,h,h.heading);
 if(a.id===27)resizeHit(w,h.target,h.kind,-1);
 if(a.id===10)phaseHit(w,h.target,h.kind);
 return h.kind
}
function beam(w,b,a){
 const u=w.map.scale,v=dir(a.angle),start=move(b,v,unit(b)*2.25);
 const end=move(start,v,u*300);
 Object.assign(a,{x:start.x,y:start.y,ex:end.x,ey:end.y,join:null,merged:false})
}
export function resolveBeams(w,dt){
 const u=w.map.scale;
 const active=w.players.filter(b=>tangible(b)&&b.action?.id===34&&b.action.phase==='beam'&&!frozen(w,b));
 for(const b of active)beam(w,b,b.action);
 const pairs=[];
 for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
  const a=active[i].action,o=active[j].action;
  const v=dir(a.angle),d=dir(o.angle),div=v.x*d.y-v.y*d.x;
  if(Math.abs(div)<.00001)continue;
  const dx=o.x-a.x,dy=o.y-a.y,t=(dx*d.y-dy*d.x)/div,s=(dx*v.y-dy*v.x)/div;
  if(t<=0||s<=0||t>=300*u||s>=300*u)continue;
  const pos=move(a,v,t),out=move(pos,norm(v.x+d.x,v.y+d.y),300*u);
  pairs.push({a,o,distance:t+s,join:{...pos,ex:out.x,ey:out.y}})
 }
 for(const {a,o,join} of pairs.sort((a,b)=>a.distance-b.distance)){
  if(a.join||o.join)continue;
  a.merged=o.merged=true;a.join=join;o.join={...join,secondary:true}
 }
 const segments=[];
 for(const owner of active){
  const a=owner.action;
  segments.push({owner,start:a,end:a.join||{x:a.ex,y:a.ey},r:u*Math.min(1,a.t*9)});
  if(a.join&&!a.join.secondary)segments.push({start:a.join,end:{x:a.join.ex,y:a.join.ey},r:2.25*u})
 }
 for(const {owner,start,end,r} of segments){
  const hits=p=>segmentDistance(start,end,p)<(p.r||0)+r;
  for(const p of w.players)if(owner!==p&&tangible(p)&&hits(p))harm(w,p,'beam');
  for(const p of w.state.items){
   if(!tangible(p)||!hits(p))continue;
   if(['mine','grenade','smoke','cloud'].includes(p.type))explode(w,p);
   if(p.type==='clone')p.gone=true
  }
  for(const p of w.arrows)if(tangible(p)&&!p.stuck&&hits(p))p.spent=true;
  for(const p of movingRockets(w))if(tangible(p)&&hits(p))p.burst=true;
  const d=norm(end.x-start.x,end.y-start.y);
  for(const h of w.holes)if(tangible(h)&&hits(h)){
   h.vx+=d.x*25*u*dt;h.vy+=d.y*25*u*dt
  }
 }
}

// Each object is integrated in short sweeps. Fast throws and moving anchors
// can cross several pixels even within one fixed tick.
function bounce(w,p,dt,elasticity){
 const u=w.map.scale;
 const drag=p.type==='grenade'||p.type==='smoke'?Math.pow(.999,dt*60):1;
 p.vx*=drag;p.vy=p.vy*drag+40*u*dt*w.map.gravity;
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
 const holder=o.held!=null&&w.players.find(b=>b.seat===o.held&&b.action?.carried===o.id&&!b.eliminated);
 if(holder){o.x=holder.x;o.y=holder.y-3*unit(holder);return}
 o.held=null;
 if(o.magnetOwner!=null)return;
 const before={x:o.x,y:o.y};
 if(o.type==='mine'){
  let target;
  if(o.age>=2){
   target=w.players.filter(b=>!b.eliminated&&!b.blink&&!b.hiddenTime&&b.seat!==o.seat&&(!b.team||b.team.id!==w.players.find(p=>p.seat===o.seat)?.team?.id)&&dist(o,b)<6*u*(o.sizeFactor||1)+b.r)
    .sort((a,b)=>dist(a,o)-dist(b,o))[0];
   if(target&&!o.chasing){o.chasing=true;o.fuse=1.11}
  }
  if(o.chasing&&target&&o.fuse<=.75){
   const d=norm(target.x-o.x,target.y-o.y);o.vx+=d.x*dt*u*450/7;o.vy+=d.y*dt*u*450/7;
  }else{o.vx*=.98;o.vy*=.98}
  o.x+=o.vx*dt;o.y+=o.vy*dt+Math.sin(o.age*Math.PI*2/1.4)*u*dt*1.2;
  for(const p of w.map.platforms)if(live(p)&&roundedGap(p,o.r,o.x,o.y)<0){
   const q=roundedNearest(p,o.r,o.x,o.y),approach=Math.min(0,o.vx*q.nx+o.vy*q.ny);
   o.x=q.x;o.y=q.y;o.vx-=q.nx*approach*1.3;o.vy-=q.ny*approach*1.3
  }
 }else if(o.type==='cloud'){
  o.vx*=.97;o.vy*=.97;o.x+=o.vx*dt;o.y+=o.vy*dt
 }else if(o.type==='clone'){
  const origin=w.players.find(b=>b.seat===o.seat);if(!origin||origin.eliminated){o.gone=true;return}
  if(w.moveClone){
   w.moveClone(o,origin,dt);
   for(const hole of w.holes)if(!o.gone&&tangible(hole)&&dist(o,hole)<=hole.r+o.r*.5){
    o.gone=true;hole.mass+=.5
   }
   return
  }
  o.vx+=(origin.vx-o.vx)*.19;
  if(o.lastGround&&!origin.grounded&&origin.vy<0)o.vy=origin.vy;
  o.lastGround=origin.grounded;bounce(w,o,dt,.08);
  o.x=clamp(o.x,o.r,w.map.width-o.r);
 }else{
  const impact=bounce(w,o,dt,o.type==='boulder'?.78:.5);
  o.angle+=dt*(o.vx/(o.r||1));
  if(impact&&o.type==='smoke'){explode(w,o);return}
  if(impact&&Math.hypot(o.vx,o.vy)>12*u&&o.age>(o.bumpAt||0)){o.bumpAt=o.age+.16;w.sound('bump')}
 }
 if(o.fuse!=null){o.fuse-=dt;if(o.fuse<=0){explode(w,o);return}}
 const armed=o.age>(o.armedAt??(o.type==='mine'?2:.14));
 if(o.type!=='cloud'&&o.type!=='clone')for(const p of w.players){
  if(!tangible(p)||!armed&&p.seat===o.seat)continue;
  if(o.type==='mine'&&(!armed||p.seat===o.seat||p.team&&p.team.id===w.players.find(b=>b.seat===o.seat)?.team?.id))continue;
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
 if(o.y-o.r>w.map.water||o.x< -20*u||o.x>w.map.width+20*u||o.y< -60*u){
  if(!o.gone&&w.map.biome!==2&&o.y>w.map.water)fx(w,'splash',{x:o.x,y:w.map.water},3*u,.44);
  o.gone=true
 }
}
function handleLine(w,b,dt,raw){
 const h=b.hook;if(!h)return;
 const u=w.map.scale;
 if(raw.jump){releaseLine(b);return}
 if(h.flight){
  const v=dir(h.angle),range=100*u*dt;
  const target=closestGrowthTarget(h.x,h.y,v.x,v.y,range,w.players.filter(tangible),w.map.platforms.filter(live),[],undefined,b.seat);
  for(const o of w.state.items)if(tangible(o)&&o.type!=='cloud'&&o.type!=='revive'){
   const d=rayCircle(h.x,h.y,v.x,v.y,o.x,o.y,o.r);
   if(d<target.distance)Object.assign(target,{target:o,distance:d,kind:'item',...move(h,v,d)});
  }
  h.x=target.x;h.y=target.y;h.travel+=range;
  if(!target.target){if(h.travel>=80*u)releaseLine(b);return}
  h.flight=false;h.length=dist(h,b);
  fx(w,'dust',h,u*2,.26,{angle:h.angle,seat:b.seat});
  if(target.kind==='platform')Object.assign(h,anchor(target.target,roundedNearest(target.target,0,h.x,h.y)));
  else if(target.kind==='player')h.player=target.target.seat;
  else h.item=target.target.id
 }
 let p=null;
 if(h.wall!=null){if(!follow(w,h)){releaseLine(b);return}}
 else{
  p=h.player!=null?w.players.find(o=>o.seat===h.player):w.state.items.find(o=>o.id===h.item);
  if(!p||!tangible(p)){releaseLine(b);return}
  h.x=p.x;h.y=p.y
 }
 simulateLine(w,b,h,p,!!raw.slots?.[h.slot],dt)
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
  if(o.type!=='coil'||!o.tip||o.gone||o.blink||o.sleeping)continue;
  const key=o.seat+'-'+o.slot,other=pairs.get(key);
  if(other&&o.age>.2)out.push([other.tip,o.tip,o.age]);
  if(other)pairs.delete(key);else pairs.set(key,o)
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
 if(s.stop){
  dt*=timeFactor(s);
  if(dt<1e-6)return
 }
 s.elapsed+=dt;
 stepLooseGrowth(w,dt);
 for(const p of w.map.platforms){
  if(w.competitive&&s.elapsed>=120&&!p.stone)suddenDeath(w,p,dt);
  if(p.stone&&!p.swallowed&&!p.phased){
   p.age+=dt;const m=w.map,r=3*p.rad;
   if(p.x< -r||p.x>m.width+r||p.y< -r||p.y>m.water+r||p.age>90){
    p.swallowed=true;w.retire(p.id)
   }
  }
  if(p.phased||p.phaseDelay)phasePlatform(w,p,dt);
  if(p.restore>0&&!p.swallowed){
   p.restore-=dt;
   if(p.restore<=0&&p.originalSize){
    resizeIsland(w,p,p.originalSize);p.originalSize=null;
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
  for(const p of s.items)if(tangible(p)&&['smoke','grenade','mine','cloud'].includes(p.type)&&segmentDistance(a,b,p)<p.r)explode(w,p);
 }
 // Contacts between detached objects must run even when nobody is casting.
 const mobile=s.items.filter(o=>tangible(o)&&['boulder','grenade','mine','smoke','cloud'].includes(o.type));
 for(let i=0;i<mobile.length;i++)for(let j=i+1;j<mobile.length;j++){
  const a=mobile[i],b=mobile[j];
  if(a.gone||b.gone||a.age<.14||b.age<.14||dist(a,b)>a.r+b.r)continue;
  if(a.type==='cloud'||b.type==='cloud'){
   const other=a.type==='cloud'?b:a;
   if(other.type==='grenade'&&other.fuse<.5)ignite(w,other,other.r);
   continue
  }
  for(const o of [a,b])if(o.type==='grenade'||o.type==='smoke'||o.type==='mine'&&o.age>2)explode(w,o)
 }
 for(const a of w.arrows){
  if(a.stuck||a.blink||a.spent||a.magnetOwner!=null)continue;
  const end={x:a.x+a.vx*dt,y:a.y+a.vy*dt};
  const p=s.items.find(o=>tangible(o)&&['mine','grenade','smoke','clone','boulder'].includes(o.type)&&segmentDistance(a,end,o)<o.r);
  if(!p)continue;
  if(p.type==='clone')p.gone=true;else if(p.type!=='boulder')explode(w,p);
  a.spent=true
 }
 for(const rocket of w.rockets)if(tangible(rocket))ignite(w,rocket,rocket.r||w.map.scale);
 s.items=s.items.filter(p=>!p.gone);
}
// Channeling is anchored, not an ordinary movement lock.
export function holdTimeCaster(b,a){
 if(!a.anchor||!Number.isFinite(a.anchor.x+a.anchor.y))a.anchor={x:b.x,y:b.y};
 b.x=a.anchor.x;b.y=a.anchor.y;
 b.selfVx=b.selfVy=b.externalVx=b.externalVy=b.vx=b.vy=0;
 b.surfaceSpeed=0;b.surfaceDirection=0;b.surfaceInputKey='';
}
function begin(w,b,id,raw){
 if(!ACTIONS.includes(id)||([1,7,6].includes(id)&&!b.grounded)||id===8&&w.state.stop)return;
 const angle=aim(b,raw),u=unit(b),slot=b.activeAbilitySlot;
 const a=b.action={id,angle,slot,t:0,age:0,ground:b.grounded,phase:'start',dir:b.facing||1};
 if(aiming(b))w.slow(b);
 if(id===22){w.sound('invisible');fx(w,'vanish',b,3*unit(b),.38,{seat:b.seat});b.hiddenTime=6;finish(b);return}
 b.hiddenTime=0;
 if(id===33){
  if(b.hook?.slot!==slot){
   releaseLine(b);w.sound('hook');
   // FireHook cancels self-imposed speed, preserving external forces.
   b.selfVx=b.selfVy=0;
   b.vx=b.externalVx||0;b.vy=b.externalVy||0;
   b.hook={...move(b,dir(angle),u*.5),slot,angle,flight:true,travel:0}
  }
  b.action=null;return
 }
 if(id===13){
  w.sound('heal');add(w,'revive',b,{life:900,r:1.25*u},1);fx(w,'revive',b,4*u,.8,{seat:b.seat});phase(a,'exit');return
 }
 if(id===11){w.sound('gust');gust(w,b);phase(a,'exit');return}
 if(id===6){
  const closest=w.state.items.filter(o=>tangible(o)&&o.magnetOwner==null&&['grenade','mine','boulder','smoke'].includes(o.type)&&dist(o,b)<5*u).sort((p,q)=>dist(b,p)-dist(b,q))[0];
  if(closest){a.carried=closest.id;closest.held=b.seat}
 }
 if(id===2){a.original=b.r;b.r=2.1*u;launch(b,b.vx,b.vy+4*u);fx(w,'dust',b,5*u,.38,{seat:b.seat})}
 if(id===8){
  releaseLine(b);a.anchor={x:b.x,y:b.y};holdTimeCaster(b,a);
  b.grounded=false;b.platformId=null;b.detachId=null;b.detachTime=0;b.nx=0;b.ny=-1;
 }
 if(id===34)w.sound('chargeUp');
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
// SlimeController.ApplyRagDoll and MagnetGun #2420. The held loop and
// the release have distinct sprite clocks and recovery windows.
export function magneticReaction(w,b,thrown,angle=0){
 const a=b.action;
 if(a?.carried!=null){
  const item=w.state.items.find(o=>o.id===a.carried);
  if(item)item.held=null
 }
 if(a)finish(b);
 releaseLine(b);b.bite=null;b.hiddenTime=0;b.drillExit=0;
 b.ragdoll={fast:thrown,age:0,left:thrown?.3:.1};
 const impulse=thrown?60*w.map.scale:0;
 launch(b,Math.cos(angle)*impulse/1.5,Math.sin(angle)*impulse)
}
function stepRoll(w,b,a,held,input,dt){
 const u=w.map.scale;
 if(input.jump){
  const v={x:b.nx||0,y:b.ny??-1};launch(b,v.x*30*u+clamp(b.vx,-26*u,26*u),v.y*30*u);finish(b);return 'own'
 }
 if(a.phase==='start'){
  if(held&&a.age<10)return 'lock';
  if(!b.grounded){finish(b);return 'lock'}
  if(a.age<.15){
   launch(b,(b.nx||0)*10*u,(b.ny??-1)*10*u);finish(b);return 'own'
  }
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
 if(a.end&&!under&&a.age>.18){
  launch(b,b.vx*.75,b.vy*.75);w.sound('drillEnd');b.drillExit=.2;b.drillAngle=a.angle;
  finish(b);return 'own'
 }
 if(under!==!!a.under){
  a.speed*=under?.66:1.5;a.under=under;
  fx(w,'dust',b,4*u,.44,{angle:a.angle+(under?Math.PI:0),seat:b.seat})
 }
 a.speed=clamp(a.speed+(6+v.y*(!under&&a.age<.4&&a.speed<45?102:45))*dt,under?10:8,85);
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
  const old=a.age-dt;b.y-=((a.age<.6?12*curveValue([[0,1,-.1861,-.1861],[.6,0,.0131,.0131]],a.age):.5)*dt*u);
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
   fx(w,'meteor',b,7*u,.7,{seat:b.seat,angle:Math.atan2(b.ny,b.nx)});w.sound('meteor');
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
 if(frozen(w,b))return timeFactor(w.state)>1e-6?'lock':'own';
 if(phasePlayer(w,b,dt))return 'own';
 if(tickBite(w,b,dt))return 'own';
 if(b.ragdoll){
  b.ragdoll.age+=dt;
  if(b.magnetOwner!=null)return 'own';
  b.ragdoll.left-=dt;
  if(b.ragdoll.left<=1e-8)b.ragdoll=null;
  return 'lock'
 }
 if(b.reviving>0){b.reviving=Math.max(0,b.reviving-dt);return 'own'}
 b.drillExit=Math.max(0,(b.drillExit||0)-dt);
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
  if(a.t>=({1:.25,7:.25,11:.26,13:25/60,34:.27,6:.46,4:.21,19:.21,12:.17}[id]??.34))finish(b,a.penalty);
  return 'lock'
 }
 const target=aim(b,raw),delta=Math.atan2(Math.sin(target-a.angle),Math.cos(target-a.angle));
 if(id===30){const d=(a.under?.6:7)*dt;a.angle+=clamp(delta,-d,d)}
 else if(id===34&&a.phase==='beam')a.angle+=clamp(delta,-.8*dt,.8*dt);
 else a.angle=target;
 if(id===2){
  const from={x:b.x,y:b.y};
  if(bounce(w,b,dt,.9)&&a.age>(a.bounced||0)+.1){
   a.bounced=a.age;fx(w,'dust',b,3.5*w.map.scale,.32,{angle:a.angle,seat:b.seat})
  }b.selfVx=b.vx;b.selfVy=b.vy;b.externalVx=b.externalVy=0;
  b.x=clamp(b.x,b.r,w.map.width-b.r);a.angle=(a.spin||0)+b.vx*dt/b.r;a.spin=a.angle;
  touch(w,b,from,b.r,'rock');
  if(b.y>=w.map.water)w.eliminate(b,true);else if(a.age>=2.5){fx(w,'wave',b,b.r*2.8,.45);finish(b)}
  return 'own'
 }
 if(id===30)return drill(w,b,a,held,dt);
 if(id===23)return meteor(w,b,a,held,dt);
 if(id===5)return stepRoll(w,b,a,held,input,dt);
 if(id===8){
  holdTimeCaster(b,a);
  if(!held||w.state.stop){finish(b,.4);return 'own'}
  if(a.age>=9-1e-8){
   w.state.stop={seat:b.seat,team:b.team?.id??b.seat,remaining:10,center:{x:a.anchor.x,y:a.anchor.y}};
   finish(b);w.sound('time')
  }
  return 'own'
 }
 if(id===34){
  if(!held||a.age>5){phase(a,'exit');return 'lock'}
  if(a.phase==='start'&&a.age>=(a.ground?72:78)/60-1e-8){phase(a,'beam');w.sound('beam')}
  if(a.phase==='beam')beam(w,b,a);
  return 'lock'
 }
 if(id===6&&!a.carried&&!a.mined&&a.age>=4/60){
  a.mined=true;takeStone(w,b)
 }
 if(!held&&!a.released){a.released=true;a.quick=id===6&&a.age<.4}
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
 if(s.stop&&[0,1].includes(s.stop.seat)&&Number.isFinite(s.stop.remaining)&&s.stop.remaining>0&&s.stop.remaining<=10){
  const stop=s.stop,center=stop.center;
  next.stop={seat:stop.seat,team:Number.isInteger(stop.team)&&stop.team>=0&&stop.team<=3?stop.team:stop.seat,remaining:stop.remaining};
  if(center&&Number.isFinite(center.x)&&Number.isFinite(center.y)&&Math.abs(center.x)<1e6&&Math.abs(center.y)<1e6)next.stop.center={x:center.x,y:center.y};
 }
 next.elapsed=Number.isFinite(s.elapsed)?s.elapsed:0;
 next.next=Math.max(1,...next.items.map(o=>Number.isSafeInteger(o.id)?o.id+1:1));
 return next
}
