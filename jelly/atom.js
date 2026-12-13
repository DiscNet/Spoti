// Source: AbilityIcons #2075 ("Teleport", sprite #468, prefab #1390),
// Teleport #2348, TeleportIndicator #2544, InstantAbility #2405,
// TeleportedObjectEffect #2374, DPhysicsCircle #2460.
// Coordinates below are exclusively virtual 2D arena units.
export const ATOM=Object.freeze({id:29,offset:1.5,castRadius:2,markerRadius:5.159999847412109,baseMass:3,drag:Math.fround(.98),bounce:.5,colliderRadius:1.3200000524520874,minScale:.1,maxScale:6,cooldown:3,effectDuration:.6000000238418579,lineMinDistanceSq:40});
export function makeAtomMarker(b,slot,unit){
 const size=b.sizeFactor||1,nx=b.grounded&&Number.isFinite(b.nx)?b.nx:0,ny=b.grounded&&Number.isFinite(b.ny)?b.ny:-1;
 return {seat:b.seat,slot,x:b.x+nx*ATOM.offset*unit*size,y:b.y+ny*ATOM.offset*unit*size,scale:size,r:ATOM.colliderRadius*unit*size,age:0,color:b.color,vx:0,vy:0,mass:ATOM.baseMass*size}
}
export function atomMarkerFor(markers,seat,slot){return markers.find(p=>p.seat===seat&&p.slot===slot)||null}
export function atomSwapPlan(caster,marker,entities,unit){
 const a={x:caster.x,y:caster.y,r:ATOM.castRadius*unit*(caster.sizeFactor||1)},b={x:marker.x,y:marker.y,r:ATOM.markerRadius*unit*marker.scale},dx=b.x-a.x,dy=b.y-a.y;
 const out=[],seen=new Set();
 // CircleCastAll from the source is approximated by the actual web
 // circle geometry. Capture both regions before moving any entity.
 for(const e of entities){
  const p=e.object;if(!p||p===marker||p.eliminated||seen.has(p)||e.kind==='platform')continue;
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  const radius=Math.max(0,e.r||0);
  const from=Math.hypot(p.x-a.x,p.y-a.y)<=a.r+radius,to=Math.hypot(p.x-b.x,p.y-b.y)<=b.r+radius;
  if(!from&&!to)continue;
  seen.add(p);out.push({object:p,kind:e.kind,x:p.x+(from?dx:-dx),y:p.y+(from?dy:-dy),fromX:p.x,fromY:p.y});
 }
 return {a,b,changes:out,connect:dx*dx+dy*dy>=ATOM.lineMinDistanceSq*unit*unit}
}
export function validAtomMarker(p){
 return !!p&&Number.isInteger(p.seat)&&p.seat>=0&&p.seat<4&&Number.isInteger(p.slot)&&p.slot>=0&&p.slot<3&&[p.x,p.y,p.r,p.scale,p.age].every(Number.isFinite)&&p.r>0&&p.scale>=ATOM.minScale&&p.scale<=ATOM.maxScale&&p.age>=0
}
