// Canvas arcade magnet. All lengths and speeds below are arbitrary screen/game units.
// Original behavior reference: Bopl Battle 2.4.0 / 2.4.2 patch notes.
// Only the five-second cooldown is documented; remaining values are web tuning.
export const MAGNET=Object.freeze({id:18,cooldown:5,enter:.20,hold:3,overload:.32,reach:17,cone:.76,capture:1.1,follow:12,objectSpeed:20,playerSpeed:8});
export function magnetActive(b){return !!b.magnetPhase&&b.magnetPhase!=='idle'}
export function magnetTip(b,angle){const d=b.r*1.65;return {x:b.x+Math.cos(angle)*d,y:b.y+Math.sin(angle)*d}}
export function magnetPick(origin,angle,entities,unit,blocked=()=>false){
 const dx=Math.cos(angle),dy=Math.sin(angle);let result=null,best=Infinity;
 for(const e of entities){const p=e.object;if(!p||p.eliminated||p.magnetOwner!=null)continue;const x=p.x-origin.x,y=p.y-origin.y,d=Math.hypot(x,y);
  if(!Number.isFinite(d)||d>MAGNET.reach*unit||d<.001||(x*dx+y*dy)/d<MAGNET.cone||blocked(origin,p))continue;
  if(d<best){best=d;result=e}
 }return result
}
export function magnetFollow(p,target,dt){const k=1-Math.exp(-MAGNET.follow*dt);return {x:p.x+(target.x-p.x)*k,y:p.y+(target.y-p.y)*k}}
// Bundled compact atlas: crop in packed PNG, followed by original dimensions for rendering.
export function magnetPose(phase,clock){if(phase==='enter')return clock<.09?[0,0,104,89,242,208]:[107,0,91,89,272,267];if(phase==='overload'||phase==='spent')return [0,0,104,89,242,208];return [214,0,107,72,320,215]}
