import {roundedLineInterval} from './rounded-rect.js?v=1';
// Growth ray: sharedassets0 #1354, ShootScaleChange #2539,
// GunTransform #2277, Ability #2182, ScaleChanger #2596.
export const GROWTH=Object.freeze({id:26,prepareTicks:35,fireTicks:20,cooldown:2.5,range:100,offset:2.46,offsetY:.35,recoil:.35,playerMultiplier:.800000011920929,multiplier:.800000011920929,smallMultiplier:1.399999976158142,smallInverseMass:.05000000074505806,minScale:.1,maxScale:5,flareSeconds:1/3,blackHoleFactor:.01999999955});
// Serialized fixed-point keys: time, value, inSlope, outSlope.
// ScaleChanger.UpdateSim adds the evaluated value on each simulation tick.
export const GROWTH_KEYS=Object.freeze([[0,0,-.057167552,-.057167552],[.025938518,-.006519303,-.021715293,-.021715293],[.268516153,.053611945,-.006904286,-.006904286],[.453186035,-.003277991,-.0024093,-.0024093],[.502096355,.000109486,-.015299241,-.015299241]]);
export function growthCurve(t){
 if(t<=0)return GROWTH_KEYS[0][1];if(t>=GROWTH_KEYS.at(-1)[0])return GROWTH_KEYS.at(-1)[1];
 let i=1;while(t>GROWTH_KEYS[i][0])i++;
 const [a,v,,out]=GROWTH_KEYS[i-1],[b,w,inSlope]=GROWTH_KEYS[i],d=b-a,u=(t-a)/d,u2=u*u,u3=u2*u;
 return (2*u3-3*u2+1)*v+(u3-2*u2+u)*d*out+(-2*u3+3*u2)*w+(u3-u2)*d*inSlope
}
// Arena-only balancing: three accepted increases per player per round.
export const PLAYER_GROWTH_LIMIT=3;
export const PLAYER_GROWTH_BOOST=1.8;
export function reserveGrowth(target,kind){
 if(!target||target.eliminated||target.swallowed)return false;
 if(kind!=='player')return true;
 const count=target.growthCount||0;
 if(count>=PLAYER_GROWTH_LIMIT)return false;
 target.growthCount=count+1;return true;
}
export function growthMultiplier(target,player=false){
 if(player)return GROWTH.playerMultiplier*PLAYER_GROWTH_BOOST;
 return (target.sizeFactor||1)/(target.mass||Infinity)>GROWTH.smallInverseMass?GROWTH.smallMultiplier:GROWTH.multiplier
}
// Web calibration: retain the recovered curve, but reduce the additive gain.
export const ARENA_GROWTH_GAIN=.4;
export function growTick(size,t,multiplier,dt=1/60){return Math.max(GROWTH.minScale,Math.min(GROWTH.maxScale,size+growthCurve(t)*multiplier*ARENA_GROWTH_GAIN*dt*60))}
// Source XGunRaycastFlare #150, four sprite records, top-down texture rows.
export const GROWTH_FLARE_FRAMES=Object.freeze([[0,24],[24,23],[47,21],[68,24]]);
export function growthFlareFrame(age){return Math.max(0,Math.min(3,Math.floor(age/GROWTH.flareSeconds*4)))}
export function growthFrame(phase,clock){
 if(phase==='enter')return Math.min(6,Math.floor((clock*60+1e-7)/5));
 if(phase==='aim')return 6;
 return 7+Math.min(4,Math.floor((clock*60+1e-7)/4))
}
export function advanceGrowthCast(state,held,dt){
 let phase=state.phase,clock=state.clock+dt,pending=state.pending||!held,fire=false,done=false;
 if(phase==='enter'&&clock>=GROWTH.prepareTicks/60-1e-9){phase='aim';clock=0}
 if(phase==='aim'&&pending){phase='fire';clock=0;fire=true}
 else if(phase==='fire'&&clock>=GROWTH.fireTicks/60-1e-9){phase='idle';clock=0;done=true}
 return {phase,clock,pending,fire,done}
}
// Virtual arena geometry: nearest circle or capsule intersection wins.
export function rayCircle(ox,oy,dx,dy,cx,cy,r){
 const x=ox-cx,y=oy-cy,c=x*x+y*y-r*r;if(c<=0)return 0;
 const b=x*dx+y*dy,d=b*b-c;if(d<0)return Infinity;
 const t=-b-Math.sqrt(d);return t>=0?t:Infinity
}
export function rayCapsule(ox,oy,dx,dy,p){
 if(p.halfY>0){const q=roundedLineInterval(p,{x:ox,y:oy},dx,dy);return q&&q[1]>=0?Math.max(0,q[0]):Infinity}
 const c=Math.cos(p.angle),s=Math.sin(p.angle),x=(ox-p.x)*c+(oy-p.y)*s,y=-(ox-p.x)*s+(oy-p.y)*c,u=dx*c+dy*s,v=-dx*s+dy*c,L=p.half,r=p.rad;
 let best=Math.min(rayCircle(x,y,u,v,-L,0,r),rayCircle(x,y,u,v,L,0,r));
 if(Math.abs(x)<=L&&Math.abs(y)<=r)return 0;
 if(Math.abs(v)>1e-9)for(const side of [-r,r]){const t=(side-y)/v;if(t>=0&&Math.abs(x+t*u)<=L)best=Math.min(best,t)}
 return best
}
export function closestGrowthTarget(ox,oy,dx,dy,range,players,platforms,holes,water,seat){
 let distance=range,target=null,kind=null;
 if(Number.isFinite(water)&&dy>1e-9){const t=(water-oy)/dy;if(t>=0&&t<distance)distance=t}
 const check=(object,type,t)=>{if(t<distance){distance=t;target=object;kind=type}};
 for(const p of platforms||[])if(!p.swallowed)check(p,'platform',rayCapsule(ox,oy,dx,dy,p));
 for(const p of players||[])if(!p.eliminated&&p.seat!==seat)check(p,'player',rayCircle(ox,oy,dx,dy,p.x,p.y,p.r));
 for(const p of holes||[])check(p,'hole',rayCircle(ox,oy,dx,dy,p.x,p.y,p.r));
 return {target,kind,distance,x:ox+dx*distance,y:oy+dy*distance}
}

// Include the actual casting body's geometry and handle a muzzle crossing
// the water surface while the character is still above it.
export function growthRayOrigin(b,dx,dy,unit,water){
 let x=b.x+(dx*GROWTH.offset+dy*GROWTH.offsetY)*unit,y=b.y+(dy*GROWTH.offset-dx*GROWTH.offsetY)*unit;
 if(Number.isFinite(water)&&dy>1e-9&&b.y<=water&&y>water){const t=(water-b.y)/(y-b.y);x=b.x+(x-b.x)*t;y=water}
 return {x,y};
}
// A level-water reflection is a second segment of the same virtual scale
// effect, not a new cast. Share its total range and apply growth once.
export function traceGrowthRay(ox,oy,dx,dy,range,players,platforms,holes,water,seat){
 const first=closestGrowthTarget(ox,oy,dx,dy,range,players,platforms,holes,water,seat);
 const waterDistance=Number.isFinite(water)&&dy>1e-9?(water-oy)/dy:Infinity;
 if(first.target||waterDistance<0||waterDistance>=range||Math.abs(first.distance-waterDistance)>1e-7)
  return {...first,bounce:null};
 const bounce={x:first.x,y:water};
 const remaining=range-waterDistance;
 // A reflected ray may hit the casting character, just like another target.
 const second=closestGrowthTarget(bounce.x,bounce.y,dx,-dy,remaining,players,platforms,holes,undefined,null);
 return {...second,distance:waterDistance+second.distance,bounce,selfHit:second.kind==='player'&&second.target?.seat===seat};
}
export function traceGrowthCast(b,angle,unit,range,players,platforms,holes,water){
 const dx=Math.cos(angle),dy=Math.sin(angle),origin=growthRayOrigin(b,dx,dy,unit,water);
 const targets=(players||[]).filter(p=>p.seat!==b.seat).concat(b);
 return {...traceGrowthRay(origin.x,origin.y,dx,dy,range,targets,platforms,holes,water,b.seat),origin,dx,dy};
}
export function growthAimMotion(b){
 return b.growthPhase==='enter'||b.growthPhase==='aim'?'draw':b.growthPhase==='fire'?'release':'idle';
}
