// Jelly Arena: independent Canvas adaptation informed by the supplied Unity
// BlackHole (TypeDef 93), BlackHoleClap (94), prefab #2142 and clip #2078.
// All coordinates are exclusively virtual game-world units.
// The original fixed-point solver and shader are not reproduced.
export const HOLE=Object.freeze({id:25,mass:15,G:100,controlledPlatformMultiplier:.1,minDistance:.1,growth:1,baseGrowth:1,mergeGrowth:10,startRadius:1.24,minRadius:.15,drag:.99,influence:5,offsetX:6,offsetY:3,airDamping:.05,frameTicks:5,enterTicks:15,exitTicks:15,cooldown:1.26});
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
 // Adaptation of the source growth curve using a smooth ease. The
 // original serialized curve has overshoot; its exact evaluation is not ported.
 const t=clamp(h.growthClock/.65,0,1),u=t*t*(3-2*t);
 h.r=h.fromR+(holeTargetRadius(h.mass,scale)-h.fromR)*u;
 h.x+=h.vx*dt;h.y+=h.vy*dt;const damping=Math.pow(HOLE.drag,dt*60);h.vx*=damping;h.vy*=damping;
}
export function holePull(h,x,y,scale,controlled=false){
 const dx=h.x-x,dy=h.y-y,d=Math.hypot(dx,dy)/scale;
 if(d<=1e-8||d>=h.r*HOLE.influence/scale)return {x:0,y:0};
 // GravityForce uses G*m/d²; UpdateSim multiplies displacement by that
 // value and divides by d³. The result is d^-4 in magnitude.
 const dist=Math.max(HOLE.minDistance,d);
 // Bounded acceleration is a browser-only stability guard near overlap.
 const a=Math.min(160,HOLE.G*h.mass/Math.pow(dist,4)*(controlled?HOLE.controlledPlatformMultiplier:1))*scale;
 return {x:dx/(d*scale)*a,y:dy/(d*scale)*a}
}
export function mergeHoles(holes,scale){
 for(let i=0;i<holes.length;i++){for(let j=i+1;j<holes.length;){
  const a=holes[i],b=holes[j];if(Math.hypot(a.x-b.x,a.y-b.y)>a.r+b.r){j++;continue}
  const winner=a.mass>=b.mass?a:b,loser=winner===a?b:a;
  growHole(winner,loser.mass,scale,true);holes[i]=winner;holes.splice(j,1)
 }}
}
export function activePlatforms(map){return (map?.platforms||[]).filter(p=>!p.swallowed)}
export function castFrame(clock){return Math.max(0,Math.min(5,Math.floor((clock*60+1e-7)/HOLE.frameTicks)))}
