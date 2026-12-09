// Jelly Arena: independent Canvas adaptation informed by the supplied Unity
// BlackHole (TypeDef 93), BlackHoleClap (94), prefab #2142 and clip #2078.
// All coordinates are exclusively virtual game-world units.
// The original fixed-point solver and shader are not reproduced.
export const HOLE=Object.freeze({id:25,mass:15,G:100,controlledPlatformMultiplier:.1,minDistance:.1,growth:1,baseGrowth:1,mergeGrowth:10,startRadius:1.24,minRadius:.15,drag:.99,influence:5,playerForce:429400/4294967296,playerInverseMass:35,distortionSpeed:5,offsetX:6,offsetY:3,airDamping:.05,frameTicks:5,enterTicks:15,exitTicks:15,cooldown:1.26});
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
 // Bounded acceleration is a browser-only stability guard near overlap.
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
export function mergeHoles(holes,scale){
 for(let i=0;i<holes.length;i++){for(let j=i+1;j<holes.length;){
  const a=holes[i],b=holes[j];if(Math.hypot(a.x-b.x,a.y-b.y)>a.r+b.r){j++;continue}
  const winner=a.mass>=b.mass?a:b,loser=winner===a?b:a;
  growHole(winner,loser.mass,scale,true);holes[i]=winner;holes.splice(j,1)
 }}
}
export function activePlatforms(map){return (map?.platforms||[]).filter(p=>!p.swallowed)}
export function castFrame(clock,grounded=true){return (grounded?0:6)+Math.max(0,Math.min(5,Math.floor((clock*60+1e-7)/HOLE.frameTicks)))}
