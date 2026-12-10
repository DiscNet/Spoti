// Jelly virtual arena adaptation of supplied MagnetGun #2420 and Ability #2414.
// Source values: dados/parametros.json; timing: dados/animacoes.json.
// Browser integration of the different object categories is not Unity DetPhysics.
export const MAGNET=Object.freeze({id:18,cooldown:5,enter:28/60,prepull:8/60,exit:17/60,hold:10,pullWidth:3,pickupRadius:1.7,firepointX:4.2,firepointY:.23,heldLerp:.3,maxLockDist:100000,playerPull:.25,wallPull:5,blackHolePull:.6,projectilePull:500,pull:100,parry:2,airBlend:.5,maxSlowSpeed:9,gravity:.03,entryMomentum:.1,deadzone:.24});
export const MAGNET_CURVE=Object.freeze([[0,1,.1894689],[.7986468673,1.4949274063,1.169239879],[.8130221963,3.0030450821,2.070752144],[.9982575774,3.1486968994,.05979931]]);
export function magnetCurve(t){t=Math.max(0,Math.min(1,t));for(let i=1;i<MAGNET_CURVE.length;i++){const a=MAGNET_CURVE[i-1],b=MAGNET_CURVE[i];if(t>b[0])continue;const d=b[0]-a[0],u=(t-a[0])/d,u2=u*u,u3=u2*u;return (2*u3-3*u2+1)*a[1]+(u3-2*u2+u)*d*a[2]+(-2*u3+3*u2)*b[1]+(u3-u2)*d*b[2]}return MAGNET_CURVE.at(-1)[1]}
export function magnetActive(b){return !!b.magnetPhase&&b.magnetPhase!=='idle'}
export function magnetChanneling(b){return magnetActive(b)&&b.magnetPhase!=='exiting'}
export function magnetPulling(b){return ['prepulling','pulling'].includes(b.magnetPhase)}
export function magnetTip(b,angle,unit=b.r/.76){const c=Math.cos(angle),s=Math.sin(angle);return {x:b.x+unit*(c*MAGNET.firepointX+s*MAGNET.firepointY),y:b.y+unit*(s*MAGNET.firepointX-c*MAGNET.firepointY)}}
export function magnetBand(origin,angle,entries,unit,reach,blocked=()=>false){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 return entries.filter(e=>{const p=e.object;if(!p||p.eliminated||p.swallowed||p.magnetOwner!=null)return false;
 const x=p.x-origin.x,y=p.y-origin.y,along=x*dx+y*dy,side=-x*dy+y*dx;
 // A capsule platform is tested by its projected extents; all other entities use a circle.
 const rad=Math.max(0,p.r||p.rad||0),half=e.kind==='wall'?p.half||0:0,theta=(p.angle||0)-angle;
 const ex=rad+half*Math.abs(Math.cos(theta)),ey=rad+half*Math.abs(Math.sin(theta));
 return Number.isFinite(along)&&along+ex>=0&&along-ex<=reach&&Math.abs(side)<=MAGNET.pullWidth*unit+ey&&!blocked(origin,p,e)});
}
export function magnetPickup(origin,entries,unit,blocked=()=>false){
 let best=null,dist=Infinity;
 for(const e of entries){const p=e.object;if(!p||p.eliminated||p.swallowed||e.kind==='wall')continue;const d=(p.x-origin.x)**2+(p.y-origin.y)**2,r=MAGNET.pickupRadius*unit+(p.r||0);if(d<=r*r&&d<dist&&!blocked(origin,p,e)){dist=d;best=e}}
 return best
}
export function magnetFollow(p,target,origin,dt){
 const k=1-Math.pow(1-MAGNET.heldLerp,dt*60);
 const ax=p.x-origin.x,ay=p.y-origin.y,bx=target.x-origin.x,by=target.y-origin.y;
 const a=Math.atan2(ay,ax),b=Math.atan2(by,bx),delta=Math.atan2(Math.sin(b-a),Math.cos(b-a)),r=Math.hypot(ax,ay)+(Math.hypot(bx,by)-Math.hypot(ax,ay))*k;
 const ang=a+delta*k;return {x:origin.x+Math.cos(ang)*r,y:origin.y+Math.sin(ang)*r}
}
// Original sprite frame order and 60 Hz tick durations from AnimationData #2060.
export const MAGNET_CLIPS=Object.freeze({enter:[[0,4],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4]],prepull:[[7,4],[8,4]],idle:[[9,16]],exit:[[10,4],[11,4],[12,3],[13,3],[14,3]],battery:[[29,8],[24,8],[25,8],[26,8],[27,8],[28,8]],magnet:[[19,8],[18,8],[17,8],[16,8],[15,8],[23,8],[22,8],[21,8],[20,8]],magnet_slow:[[19,8]],magnetTOP:[[34,8],[33,8],[32,8],[31,8],[30,8],[38,8],[37,8],[36,8],[35,8]],magnetTOP_slow:[[34,8]]});
export function magnetFrame(name,seconds,loop=true){const clip=MAGNET_CLIPS[name],total=clip.reduce((a,f)=>a+f[1],0);let t=Math.max(0,Math.floor(seconds*60+1e-7));t=loop?t%total:Math.min(total-1,t);for(const [id,n] of clip){if(t<n)return id;t-=n}return clip.at(-1)[0]}
export const MAGNET_SPRITES=Object.freeze({"0":[0,180,17,41,112,273,0.54464,0.54945],"1":[120,240,21,60,137,400,0.54015,0.555],"2":[120,180,29,33,194,220,0.48454,0.62727],"3":[120,300,37,22,246,148,0.4187,0.60811],"4":[300,240,50,21,331,139,0.32326,0.66187],"5":[360,240,39,38,263,252,0.39924,0.46825],"6":[240,180,42,46,283,307,0.45936,0.45928],"7":[180,180,48,44,318,291,0.37421,0.48454],"8":[180,120,49,33,327,219,0.35474,0.60274],"9":[180,300,38,32,254,211,0.47638,0.63507],"10":[60,0,42,42,277,280,0.40433,0.53214],"11":[60,240,29,36,195,239,0.58974,0.64017],"12":[120,0,20,32,131,212,0.93893,0.66038],"13":[360,120,30,28,203,187,0.62069,0.74332],"14":[60,180,27,27,178,179,0.43258,0.49162],"15":[60,300,16,10,110,68,-0.99091,0.32353],"16":[0,120,17,15,112,101,-0.95536,0.34653],"17":[120,120,14,16,90,107,-1.21111,0.54206],"18":[60,120,14,18,95,122,-1.13684,0.63115],"19":[0,0,17,26,115,176,-0.93913,0.46591],"20":[0,60,15,17,101,113,-1.06931,0.23009],"21":[180,0,15,15,102,103,-1.05882,0.29126],"22":[60,60,16,12,107,81,-0.95327,0.37037],"23":[360,180,17,10,114,69,-0.9386,0.3913],"24":[180,60,12,20,81,135,-0.46914,0.42963],"25":[180,240,13,22,86,144,-0.38372,0.39583],"26":[240,120,13,21,86,140,-0.36047,0.37143],"27":[240,60,12,20,81,130,-0.39506,0.45385],"28":[120,60,11,22,75,147,-0.53333,0.48299],"29":[300,180,12,21,80,143,-0.45,0.45455],"30":[0,300,17,5,112,34,-1.01786,-0.05882],"31":[300,120,18,9,122,63,-0.93443,-0.06349],"32":[360,0,17,11,113,75,-0.9292,-0.18667],"33":[300,60,15,15,101,98,-1.13861,0],"34":[240,0,1,1,1,1,271,-265],"35":[0,240,15,12,97,79,-1.19588,1],"36":[360,60,17,11,115,76,-0.89565,0.94737],"37":[240,240,16,9,105,63,-1.07619,0.77778],"38":[300,0,17,6,113,40,-0.9646,0.575]});
