import {roundedGap} from './rounded-rect.js?v=1';
// Jelly Arena: independent Canvas adaptation informed by the supplied Unity
// BlackHole (TypeDef 93), BlackHoleClap (94), prefab #2142 and clip #2078.
// All coordinates are exclusively virtual game-world units.
// The original fixed-point solver and shader are not reproduced.
export const HOLE=Object.freeze({id:25,mass:15,G:100,controlledPlatformMultiplier:.1,minDistance:.1,growth:1,baseGrowth:1,mergeGrowth:10,startRadius:1.24,minRadius:.15,drag:.99,influence:5,playerForce:429400/4294967296,playerInverseMass:35,distortionSpeed:5,offsetX:6,offsetY:3,airDamping:.05,frameTicks:5,enterTicks:15,exitTicks:15,cooldown:4.5});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function holeTargetRadius(mass,scale){return Math.max(HOLE.minRadius,HOLE.startRadius*.01*(100+Math.abs(mass)*HOLE.growth))*scale}
export function makeHole(x,y,scale,seat){return {x,y,vx:0,vy:0,mass:HOLE.mass,r:HOLE.minRadius*scale,fromR:HOLE.minRadius*scale,growthClock:0,age:0,seat}}
export function growHole(h,added,scale,merge=false){
 if(!(added>0)||!Number.isFinite(added))return;
 const before=h.mass;h.mass+=added+HOLE.baseGrowth+(merge?HOLE.mergeGrowth:0);
 const damp=Math.sqrt(before/h.mass);h.vx*=damp;h.vy*=damp;h.fromR=h.r;h.growthClock=0;
}
export function advanceHole(h,dt,scale){
 h.age+=dt;h.growthClock+=dt;
 const u=growthCurve(h.growthClock);
 h.r=h.fromR+(holeTargetRadius(h.mass,scale)-h.fromR)*u;
 h.x+=h.vx*dt;h.y+=h.vy*dt;const damping=Math.pow(HOLE.drag,dt*60);h.vx*=damping;h.vy*=damping;
}
// Serialized curve #2142: two Hermite keys with source time/value/tangents.
export function growthCurve(age){
 const d=.6499999761581421,t=clamp(age/d,0,1),t2=t*t,t3=t2*t;
 return (t3-2*t2+t)*d*7.796234130859375+(-2*t3+3*t2)+(t3-t2)*d*(-.14386799931526184)
}
export function holePull(h,x,y,scale,controlled=false,shape='circle'){
 const dx=h.x-x,dy=h.y-y,d=Math.hypot(dx,dy)/scale;
 const reach=h.r*HOLE.influence/scale;
 if(d<=1e-8||(shape==='roundedRect'?d*d>=reach:d>=reach))return {x:0,y:0};
 // GravityForce uses G*m/d²; UpdateSim multiplies displacement by that
 // value and divides by d³. The result is d^-4 in magnitude.
 const dist=Math.max(HOLE.minDistance,d);
 // Recovered source force kernel; arena-specific stabilization is separate.
 const a=HOLE.G*h.mass/Math.pow(dist,4)*(controlled?HOLE.controlledPlatformMultiplier:1)*scale;
 return {x:dx/(d*scale)*a,y:dy/(d*scale)*a}
}
// PlayerBody.AddForce / PlayerPhysics.AddForce update external velocity
// once per tick, rather than accumulating a rigid-body force. Preserve
// the serialized playerForce and inverseMass01 source values.
export function playerHoleDelta(h,x,y,scale,dt){
 const f=holePull(h,x,y,scale),k=HOLE.playerForce*HOLE.playerInverseMass*dt*60;
 return {x:f.x*k,y:f.y*k}
}
export function platformHoleAcceleration(h,p,scale,controlled=false){
 const f=holePull(h,p.x,p.y,scale,controlled,'roundedRect');
 return {x:f.x/p.mass,y:f.y/p.mass}
}
// The source rounded-rectangle branch compares squared center distance
// with radius*5 (and exempts the boulder tag). In this web arena that
// narrow gate plus the home-position spring makes large islands inert.
// Preserve the source kernel above for comparison, but expose a separate
// game-tuned field using closest capsule surface and a bounded local
// component. The influence radius now follows the source multiplier (5). Values below are web calibration, not recovered Unity values.
export const ARENA_HOLE_FIELD=Object.freeze({range:5,platformGain:16,playerGain:4,softening:2,platformMax:180,playerMax:220});
export function fieldEase(t){t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10)}
export function arenaHoleField(h,x,y,scale,{extent=0,mass=1,controlled=false,player=false}={}){
 const dx=h.x-x,dy=h.y-y,d=Math.hypot(dx,dy)/scale;
 if(!(d>1e-8)||!(scale>0)||!(mass>0))return {x:0,y:0};
 const radius=h.r/scale,dist=Math.max(HOLE.minDistance,d-extent/scale),reach=radius*ARENA_HOLE_FIELD.range;
 if(dist>=reach)return {x:0,y:0};
 const u=clamp(dist/reach,0,1),fade=1-fieldEase(u),ramp=fieldEase((h.age??.45)/.45),gain=player?ARENA_HOLE_FIELD.playerGain:ARENA_HOLE_FIELD.platformGain;
 const near=HOLE.G*h.mass/Math.pow(Math.max(1,dist),4);
 const far=HOLE.G*h.mass*gain/(dist*dist+ARENA_HOLE_FIELD.softening**2);
 const max=player?ARENA_HOLE_FIELD.playerMax:ARENA_HOLE_FIELD.platformMax*15;
 // Smooth saturation of the force before the mass response.
 const force=max*Math.tanh((near+far)/max)*fade*ramp/mass;
 const a=force*scale*(controlled?HOLE.controlledPlatformMultiplier:1);
 if(!(a>0))return {x:0,y:0,weight:0};
 return {x:dx/(d*scale)*a||0,y:dy/(d*scale)*a||0,weight:fade*ramp}
}
export function arenaPlatformPull(h,p,scale,controlled=false){
 const ux=Math.cos(p.angle||0),uy=Math.sin(p.angle||0),projection=clamp((h.x-p.x)*ux+(h.y-p.y)*uy,-(p.half||0),p.half||0);
 const cx=p.x+ux*projection,cy=p.y+uy*projection;
 const centerDistance=Math.hypot(h.x-p.x,h.y-p.y);
 const gap=Math.max(0,p.halfY>0?roundedGap(p,0,h.x,h.y):Math.hypot(h.x-cx,h.y-cy)-(p.rad||0));
 return arenaHoleField(h,p.x,p.y,scale,{extent:Math.max(0,centerDistance-gap),mass:p.mass,controlled})
}
export function arenaPlayerDelta(h,b,scale,dt){
 const a=arenaHoleField(h,b.x,b.y,scale,{extent:b.r||0,player:true});
 return {x:a.x*dt,y:a.y*dt,weight:a.weight||0}
}
export function mergeHoles(holes,scale){
 for(let i=0;i<holes.length;i++){for(let j=i+1;j<holes.length;){
  const a=holes[i],b=holes[j];if(a.blink||b.blink||Math.hypot(a.x-b.x,a.y-b.y)>a.r+b.r){j++;continue}
  const winner=a.mass>=b.mass?a:b,loser=winner===a?b:a;
  growHole(winner,loser.mass,scale,true);holes[i]=winner;holes.splice(j,1)
 }}
}
export function activePlatforms(map){return (map?.platforms||[]).filter(p=>!p.swallowed&&!p.phased)}
export function castFrame(clock,grounded=true){return (grounded?0:6)+Math.max(0,Math.min(5,Math.floor((clock*60+1e-7)/HOLE.frameTicks)))}

// One shared black hole per arena, including the wind-up reservation.
export function holePlacementBlocked(holes,players,requester=null){
 return holes.length>0||players.some(p=>p!==requester&&!p.eliminated&&Number.isFinite(p.holeClock)&&p.holeClock>=0&&p.holeClock<HOLE.enterTicks/60-1e-9);
}
