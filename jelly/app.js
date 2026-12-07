import {COLORS,DEFAULTS,settings,nextColor} from './logic.js';
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d'),keys=new Set(),choices=[0,1];let screen='home',prefs;try{prefs=settings(JSON.parse(localStorage.getItem('vimo:jelly:settings')))}catch{prefs={...DEFAULTS}}let width=innerWidth,height=innerHeight,bodies=[],last=performance.now(),audio=null,jumpPrev=[false,false];let bowShots=[],bowBursts=[],rocketEffects=[],releasedRockets=[];let mouseAim=null,mouseAbilityHeld=false,mouseAbilityTap=false;const SIM_DT=1/60;let simAccumulator=0;
// Visual interpolation only. Physics and inputs retain the fixed 60 Hz step.
// This is a web rendering technique, not a port of Unity SyncTransform.
let previousVisuals=new WeakMap(),visualAlpha=1;
function visualSnapshot(entity){previousVisuals.set(entity,{x:entity.x,y:entity.y,epoch:entity.visualEpoch||0,spriteAngle:entity.spriteAngle})}
function resetVisual(entity){entity.visualEpoch=(entity.visualEpoch||0)+1;previousVisuals.delete(entity)}
function captureVisuals(){
 for(const b of bodies){visualSnapshot(b);if(b.rocket)visualSnapshot(b.rocket)}
 for(const p of bowShots)visualSnapshot(p);for(const p of releasedRockets)visualSnapshot(p)
}
function visualPosition(entity,alpha=visualAlpha){
 const p=previousVisuals.get(entity);
 if(!p||p.epoch!==(entity.visualEpoch||0)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return {x:entity.x,y:entity.y};
 const t=Math.max(0,Math.min(1,alpha));
 return {x:p.x+(entity.x-p.x)*t,y:p.y+(entity.y-p.y)*t}
}
function visualSpriteAngle(entity,alpha=visualAlpha){
 const angle=entity.spriteAngle??0,p=previousVisuals.get(entity);
 if(!p||p.epoch!==(entity.visualEpoch||0)||!Number.isFinite(p.spriteAngle))return angle;
 const difference=Math.atan2(Math.sin(angle-p.spriteAngle),Math.cos(angle-p.spriteAngle));
 return p.spriteAngle+difference*Math.max(0,Math.min(1,alpha))
}
function consumeSimulationTime(accumulator,elapsed,simulate){accumulator+=Math.max(0,Math.min(.25,elapsed));let count=0;while(accumulator+1e-9>=SIM_DT&&count<15){simulate(SIM_DT);accumulator-=SIM_DT;count++}return Math.max(0,accumulator)}
// Original Unity source: sharedassets0.assets, BowTransform 2188,
// AnimationData 2079; Assembly-CSharp.dll BowTransform.Shoot, Loading,
// FinishedLoading and SpriteAnimator.getNumberOfPassedSprites.
// The web engine assumes 60 simulation ticks/sec and unit character scale.
const BOW_TIMING=Object.freeze({cooldown:2.5,ticks:60,transformTicks:30,loadFrameTicks:7,maxLoadingFrame:4,minDraw:10/60,draw:58/60,release:20/60,groundRelease:12/60});
function bowLoadingFrame(clock){
 const tick=Math.floor(Math.max(0,clock)*BOW_TIMING.ticks+1e-7);
 return tick<BOW_TIMING.transformTicks?0:Math.min(BOW_TIMING.maxLoadingFrame,1+Math.floor((tick-BOW_TIMING.transformTicks)/BOW_TIMING.loadFrameTicks))
}
function bowCharge(clock){return bowLoadingFrame(clock)/BOW_TIMING.maxLoadingFrame}
function bowGameSpeed(clock){return 15*(1+bowLoadingFrame(clock))}
function bowSpriteFrame(clock){
 const tick=Math.floor(Math.max(0,clock)*BOW_TIMING.ticks+1e-7);
 if(tick<30)return Math.min(5,Math.floor(tick/5));
 if(tick<58)return 6+Math.floor((tick-30)/7);
 return 9+Math.floor((tick-58)/6)%2
}
function bowReleaseFrame(clock,ground){
 const tick=Math.floor(Math.max(0,clock)*BOW_TIMING.ticks+1e-7);
 return ground?13+Math.min(3,Math.floor(tick/3)):tick<5?11:12+Math.min(4,Math.floor((tick-5)/3))
}
function canvasPointer(clientX,clientY,rect,w,h){return rect.width&&rect.height?{x:(clientX-rect.left)*w/rect.width,y:(clientY-rect.top)*h/rect.height}:null}
addEventListener('pointermove',e=>{if(screen==='arena'&&e.pointerType==='mouse')mouseAim=canvasPointer(e.clientX,e.clientY,canvas.getBoundingClientRect(),width,height)});
function cancelMouseAbility(){
 mouseAbilityHeld=false;mouseAbilityTap=false;mouseAim=null;
 for(const b of bodies){if(b.bowPhase==='draw'){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false;b.bowLockedCharge=0}b.bowHeld=false;if(rocketActive(b))finishRocket(b);b.rocketHeld=false}
}
addEventListener('pointerdown',e=>{
 if(screen!=='arena'||e.pointerType!=='mouse'||e.button!==0||e.target.closest('button,a,input,select,textarea,[role="button"]'))return;
 const seat=deviceSeats.indexOf('keyboard');if(seat<0||![16,24].includes(bodies[seat]?.loadout?.[0]))return;
 mouseAim=canvasPointer(e.clientX,e.clientY,canvas.getBoundingClientRect(),width,height);
 mouseAbilityHeld=true;mouseAbilityTap=true;e.preventDefault()
});
addEventListener('pointerup',e=>{if(e.pointerType==='mouse'&&e.button===0){mouseAbilityHeld=false;if(screen==='arena')mouseAim=canvasPointer(e.clientX,e.clientY,canvas.getBoundingClientRect(),width,height)}});
addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')cancelMouseAbility()});
addEventListener('blur',cancelMouseAbility);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMouseAbility()});
// Scene level6: six platform centers/rotations recovered from Unity Transform records.
// Visible texture bounds and sprite pixels-per-unit read from the original Sprite records.
// Capsule collision is a web approximation of the original contour.
const LEVEL6=Object.freeze([
 {x:-.79,y:-8.66,length:2*(17.02+4.4),thickness:2*4.4,angle:0},
 {x:25.8,y:-13.63,length:2*(3.16+2.65),thickness:2*2.65,angle:-1.577},
 {x:-27.53,y:-13.95,length:2*(3.16+2.65),thickness:2*2.65,angle:-1.599},
 {x:-.43,y:9.96,length:2*(3.16+2.65),thickness:2*2.65,angle:-.008},
 {x:-13.89,y:2.95,length:2*(3.16+2.65),thickness:2*2.65,angle:-.008},
 {x:12.58,y:2.95,length:2*(3.16+2.65),thickness:2*2.65,angle:-.008}
]);
// PlayerPhysics on GameObject Player, sharedassets0.assets object 2185.
// Fixed-point values decoded as signed Q32.32. Time conversion assumes 60 simulation ticks/sec.
const BOPL_PHYSICS=Object.freeze({maxSpeed:19,jumpStrength:45,accel:180,radius:.76,gravityPerTick:1.7,maxFallSpeed:45,gravityModifier:1,jumpExtraXStrength:.6,jumpKeptMomentum:1,jumpNormalScaleFactor:1,extraJumpTeleportMultiplier:.01,airAccel:3,ticks:60});
let selectedMap='training',mapGeometry=null;
function makeMap(w,h){
 // Unity level6 Main Camera: position y=8, orthographicSize=30. Fit the original 16:9 safe area on narrow displays.
 const scale=Math.min(w/(60*16/9),h/60),ox=w/2,oy=h/2+8*scale;
 const platforms=LEVEL6.map((p,i)=>{
 const x=ox+p.x*scale,y=oy-p.y*scale,rad=p.thickness*scale/2,half=Math.max(0,(p.length-p.thickness)*scale/2),angle=-p.angle;
 return {id:i,x,y,rad,half,angle,ax:x-Math.cos(angle)*half,ay:y-Math.sin(angle)*half,bx:x+Math.cos(angle)*half,by:y+Math.sin(angle)*half};
 });return {scale,platforms,water:oy+11.95*scale};
}
// Upper boundary of a capsule: end caps plus the upper parallel edge.
function platformTop(p,x){
 let top=Infinity;
 for(const [cx,cy] of [[p.ax,p.ay],[p.bx,p.by]]){const dx=x-cx;if(Math.abs(dx)<=p.rad)top=Math.min(top,cy-Math.sqrt(Math.max(0,p.rad*p.rad-dx*dx)))}
 const dx=p.bx-p.ax,dy=p.by-p.ay,len=Math.hypot(dx,dy);
 if(len>1e-6){for(const sign of [-1,1]){const nx=-dy/len*p.rad*sign,ny=dx/len*p.rad*sign;if(Math.abs(dx)>1e-6){const t=(x-p.ax-nx)/dx;if(t>=0&&t<=1)top=Math.min(top,p.ay+ny+t*dy)}}}
 return top;
}
// Travel around the full expanded capsule perimeter. Surface normal supplies
// character orientation and jump direction; gravity is applied only in the air.
function surfaceAt(p,r,u){
 const R=p.rad+r,L=p.half*2,A=Math.PI*R,total=2*L+2*A;
 u=((u%total)+total)%total;let x,y,nx,ny;
 if(u<L){x=-p.half+u;y=-R;nx=0;ny=-1}
 else if(u<L+A){const a=-Math.PI/2+(u-L)/R;nx=Math.cos(a);ny=Math.sin(a);x=p.half+R*nx;y=R*ny}
 else if(u<2*L+A){x=p.half-(u-L-A);y=R;nx=0;ny=1}
 else{const a=Math.PI/2+(u-2*L-A)/R;nx=Math.cos(a);ny=Math.sin(a);x=-p.half+R*nx;y=R*ny}
 const c=Math.cos(p.angle),d=Math.sin(p.angle);return {x:p.x+x*c-y*d,y:p.y+x*d+y*c,nx:nx*c-ny*d,ny:nx*d+ny*c,u}
}
function nearestSurface(p,r,x,y){
 const c=Math.cos(p.angle),d=Math.sin(p.angle),dx=x-p.x,dy=y-p.y,lx=dx*c+dy*d,ly=-dx*d+dy*c,R=p.rad+r,L=p.half*2,A=Math.PI*R;
 const cx=Math.max(-p.half,Math.min(p.half,lx)),vx=lx-cx,vy=ly,dist=Math.hypot(vx,vy);let u;
 if(lx>=p.half){const a=Math.atan2(vy,vx);u=L+(a+Math.PI/2)*R}
 else if(lx<=-p.half){let a=Math.atan2(vy,vx);if(a<Math.PI/2)a+=2*Math.PI;u=2*L+A+(a-Math.PI/2)*R}
 else u=ly<0?lx+p.half:L+A+p.half-lx;
 return {...surfaceAt(p,r,u),gap:dist-R}
}
function attachSurface(b,p,q){b.x=q.x;b.y=q.y;b.nx=q.nx;b.ny=q.ny;b.surfaceU=q.u;b.platformId=p.id;b.grounded=true}
function resetOnIsland(b,map){resetVisual(b);const p=map.platforms[b.seat===0?4:5];attachSurface(b,p,surfaceAt(p,b.r,p.half));clearMotion(b);b.surfaceSpeed=0;b.detachId=null;b.detachTime=0;b.surfaceInputKey='';b.surfaceDirection=0;b.animState='idle';b.animClock=0;b.trailX=null;b.trailPlatform=null;b.trailPos=null}
// Resolve screen direction onto the tangent on press/change, then keep the
// same perimeter direction through a corner, including a perpendicular tangent.
function surfaceInput(b,input,nx,ny){const x=Number(!!input.right)-Number(!!input.left),y=Number(!!input.down)-Number(!!input.up),key=x+','+y;
 if(!x&&!y){b.surfaceInputKey='';b.surfaceDirection=0;return 0}
 if(b.surfaceInputKey!==key||!b.surfaceDirection){
  const projection=(-ny*x+nx*y)/Math.hypot(x,y);
  if(Math.abs(projection)>.05)b.surfaceDirection=Math.sign(projection);
  else if(Math.abs(b.surfaceSpeed||0)>.5)b.surfaceDirection=Math.sign(b.surfaceSpeed);
  else b.surfaceDirection=0;
  b.surfaceInputKey=key
 }return b.surfaceDirection
}
function approach(v,target,amount){return v+Math.max(-amount,Math.min(amount,target-v))}
function jumpVelocity(q,tangentSpeed,scale){
 const k=BOPL_PHYSICS,up=Math.max(0,Math.min(1,(1-q.ny)/k.jumpNormalScaleFactor));
 return {vx:-q.ny*tangentSpeed*k.jumpKeptMomentum+q.nx*k.jumpExtraXStrength*k.jumpStrength*scale,vy:q.nx*tangentSpeed*k.jumpKeptMomentum-up*k.jumpStrength*scale}
}
// Character movement adaptation. Own motion and external effects are
// separate channels; vx/vy are the derived world velocity used by rendering.
// The original Unity fixed-point solver and detachment predicates are not ported.
const BOW_MOTION=Object.freeze({entryMomentum:.1,gravityModifier:.03,maxSlowMoSpeed:9,airControlBlend:.5});
function ensureMotion(b){if(!Number.isFinite(b.selfVx)){b.selfVx=b.vx||0;b.selfVy=0;b.externalVx=0;b.externalVy=b.vy||0}}
function syncMotion(b){b.vx=b.selfVx+b.externalVx;b.vy=b.selfVy+b.externalVy}
function clearMotion(b){b.selfVx=b.selfVy=b.externalVx=b.externalVy=0;syncMotion(b)}
function setSurfaceMotion(b,q,own,external=0){b.selfVx=-q.ny*own;b.selfVy=q.nx*own;b.externalVx=-q.ny*external;b.externalVy=q.nx*external;b.surfaceSpeed=own+external;syncMotion(b)}
function beginBowMotion(b){
 ensureMotion(b);
 if(!b.grounded){b.selfVx*=BOW_MOTION.entryMomentum;b.selfVy*=BOW_MOTION.entryMomentum;b.externalVx*=BOW_MOTION.entryMomentum;b.externalVy*=BOW_MOTION.entryMomentum;syncMotion(b)}
 b.surfaceDirection=0;b.surfaceInputKey='';
}
function bowAirMovement(b,axis,dt,scale){
 ensureMotion(b);
 const k=BOPL_PHYSICS,m=BOW_MOTION,active=b.bowPhase!=='idle',drawing=b.bowPhase==='draw',ticks=k.ticks*dt;
 const gravityScale=active?m.gravityModifier:k.gravityModifier;
 b.externalVy+=(k.gravityPerTick*scale-(b.selfVy+b.externalVy)*k.gravityPerTick/k.maxFallSpeed)*gravityScale*ticks;
 const damping=k.airAccel/(k.maxSpeed+k.airAccel);
 if(!drawing)b.selfVx+=(axis*k.airAccel*scale-b.selfVx*damping)*Math.min(1,ticks)*(active?m.airControlBlend:1);
 if(active){const max=(drawing?m.maxSlowMoSpeed:k.maxSpeed)*scale,mag=Math.hypot(b.selfVx,b.selfVy);if(mag>max){b.selfVx*=max/mag;b.selfVy*=max/mag}}
 syncMotion(b)
}
function finishBowMovementOnLanding(b,wasGrounded){
 if(!wasGrounded&&b.grounded&&b.bowPhase==='release'){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false}
}
function stepTraining(b,input,dt,w,ground){
 ensureMotion(b);
 const scale=b.r/BOPL_PHYSICS.radius,axis=Number(!!input.right)-Number(!!input.left),active=b.bowPhase!=='idle';
 if(b.grounded&&b.externalVy< -1e-6)b.grounded=false;
 if(b.grounded)b.externalVx=approach(b.externalVx,0,BOPL_PHYSICS.accel*scale*dt);
 if(active){
  if(b.grounded){b.selfVx=approach(b.selfVx,0,BOPL_PHYSICS.accel*scale*dt);b.selfVy=0;b.externalVy=0}
  else bowAirMovement(b,axis,dt,scale)
 }else{
  b.selfVx+=(axis*245-b.selfVx)*Math.min(1,dt*12);
  if(input.jump&&b.grounded){b.externalVy=-460;b.grounded=false}
  b.externalVy+=1080*dt;
 }
 syncMotion(b);b.x=Math.max(b.r,Math.min(w-b.r,b.x+b.vx*dt));b.y+=b.vy*dt;
 if(b.y+b.r>=ground){b.y=ground-b.r;b.selfVy=b.externalVy=0;b.grounded=true;syncMotion(b)}else b.grounded=false
}
function stepIsland(b,input,dt,map,w){
 ensureMotion(b);const axis=Number(!!input.right)-Number(!!input.left),k=BOPL_PHYSICS,speed=k.maxSpeed*map.scale,active=b.bowPhase!=='idle';b.detachTime=Math.max(0,(b.detachTime||0)-dt);
 let p=b.grounded?map.platforms.find(v=>v.id===b.platformId):null;
 if(p){const contact=surfaceAt(p,b.r,b.surfaceU);const outward=b.externalVx*contact.nx+b.externalVy*contact.ny;
 // Web contact rule, not a recovered Unity predicate.
 if(outward>1e-6){b.detachId=p.id;b.detachTime=.10;b.grounded=false;b.platformId=null;b.x+=contact.nx*.02*map.scale;b.y+=contact.ny*.02*map.scale;b.surfaceDirection=0;b.surfaceInputKey='';p=null}}
 if(p){const q=surfaceAt(p,b.r,b.surfaceU);const direction=surfaceInput(b,active?{}:input,q.nx,q.ny),target=direction*speed;const own=approach(-q.ny*b.selfVx+q.nx*b.selfVy,target,k.accel*map.scale*dt),external=approach(-q.ny*b.externalVx+q.nx*b.externalVy,0,k.accel*map.scale*dt);b.surfaceSpeed=own+external;
 if(active||!input.jump){const next=surfaceAt(p,b.r,b.surfaceU+b.surfaceSpeed*dt);attachSurface(b,p,next);setSurfaceMotion(b,next,own,external);if(direction)b.facing=direction;if(b.y+b.r>=map.water+Math.max(b.r,10)){eliminateRoundPlayer(b,true);return true}return false}
 b.detachId=p.id;b.detachTime=.10;b.grounded=false;b.platformId=null;const v=jumpVelocity(q,own,map.scale);b.selfVx=-q.ny*own*k.jumpKeptMomentum;b.selfVy=q.nx*own*k.jumpKeptMomentum;b.externalVx=v.vx-b.selfVx-q.ny*external;b.externalVy=v.vy-b.selfVy+q.nx*external;syncMotion(b);b.x+=q.nx*.02*map.scale;b.y+=q.ny*.02*map.scale;b.surfaceInputKey='';b.surfaceDirection=0;
 }
 // The original AddGravityFactor and AirealMovement apply per-tick damping.
 if(!p)bowAirMovement(b,axis,dt,map.scale);else {b.externalVy+=(k.gravityPerTick*k.gravityModifier*map.scale-b.vy*k.gravityPerTick/k.maxFallSpeed)*k.ticks*dt;syncMotion(b)}
 const ox=b.x,oy=b.y,dx=b.vx*dt,dy=b.vy*dt,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(2,b.r*.3)));
 b.grounded=false;b.platformId=null;
 for(let i=1;i<=steps;i++){b.x=ox+dx*i/steps;b.y=oy+dy*i/steps;let best=null,hit=null;
 for(const candidate of map.platforms){if(candidate.id===b.detachId&&b.detachTime>0)continue;const q=nearestSurface(candidate,b.r,b.x,b.y);if(q.gap<=0&&(!best||q.gap<best.gap)){best=q;hit=candidate}}
 if(hit){const own=Math.max(-speed,Math.min(speed,-best.ny*b.selfVx+best.nx*b.selfVy)),external=-best.ny*b.externalVx+best.nx*b.externalVy;b.surfaceInputKey='';b.surfaceDirection=0;attachSurface(b,hit,best);setSurfaceMotion(b,best,own,external);break}}
 if(!b.grounded){b.nx=0;b.ny=-1;b.x=Math.max(b.r,Math.min(w-b.r,b.x))}
 if(b.y+b.r>=map.water+Math.max(b.r,10)){eliminateRoundPlayer(b,true);return true}return false
}
function capsulePath(g,p){g.beginPath();g.moveTo(p.ax,p.ay);g.lineTo(p.bx,p.by)}
// Level 6 water: sharedassets5.assets Material 4 (RelfectiveWaterWithDistortion),
// Material 6 (mWaterDistortion), Texture2D 13 (WavesTest4); sharedassets0.assets
// Texture2D 151 (perlinNoise). Canvas port of the original desktop water system.
// Bundled source-derived 64x64 wave alpha and 16x16 Perlin samples.
const WATER_MATERIAL=Object.freeze({alpha:.638,distortion:.15,scroll:1.2,gradientHeight:.13,horizonGradientHeight:.59,reflectionHeight:17.7,waveAmplitude:0,waveSpeed:31.08,waterColor:[0,.5989847183,1],gradient:[0,.7966592312,1],gradient2:[0,.3803920746,1],waveOpacity:.21568628,simulationSpeed:.25,waveScroll:.01});
const wavePacked=atob('JVEAEWokZjWIZIUAE1UwF5hAOWAAGZeDARERWzAAAaiZpQOZl2lmmkScpAF5d5UTe2OWEAADaMUGu5nKEUVopUF6ittBhAA5JJeJeYIBW6iEGHAAAAFJYRjYRHl5h4uBAItTN3W0AVgnYBJrp2abl1MYliACeZUQa5UQGcUQBYECpQABm4MogwZxAAFtx4p4i3JZgBiDEAGsmZMZcSEHYAF7UQBbQHx4haQAAUqzFmSYMASiOodhADQmyReptxeGAX2oZWpQJ5qqpBNndUIAAYh0AYh4iWESEXhkJGWbE4cmdCRWiEEnlnqWinI2iDAUZ5YAFFiTJXeFqoZ4gm2CAXQAAAaYqImZhKhKQYc4Y5qKkgAFd4eGR7mYZFp1mKcAQAAQKlGbMEswdhpogQSYmnOGACgwFDBJUxE0e3W6ekUANXZJQGgQEhJZNruXUTI5cXpEJjACRHplaYZEaYZKvBVkW4UQOKgwWZoxZFlgFXQQiouYQEhmioZpMAA6dTJqhRBnEAAFqJWUODAFljaYIAJWSqmFhCEiIRdlU0l4g4aBAGhDESlwa3AXIEiXhmgRaHinWapnqGeIWJZoQYqKgTACWKiHiaImIEchdYtQVzhyETWEOYlzOVV0EBhha2lwAAe5VaQSggAAeXiSeACJm0V1BJITVhAWMjECeod4NJYlWIgTlyKUNVWDJaNlACQ3qFhShABFAEhmdgVyIiEANYimEQBaQFioWGAAVnUjEEijBKhAAVYAiWeWSLcyZ2JHcoVjJIQAEpllI3UneXhjmnAEthJnikAzZ3l2d4p0eJUReaiIlzZnhldoaXdKMoiYQBiHiXIVcRSVJBAAKUAXYABHe1EXqogwBZYFyCcwNFggKpaZggOWeLyHYwJppAAAJCA5gwFqmHEptQCKerUQKWQkZ6dyBJdGlkRpQ7m7dBCIYCnWADYShGemAmdViodqqnZWlSI0QRhAAAOIhbp4YGRyenkzRkF4cZcZqIhURmVqcgOFZ2Z1J5dCEDUiiEOXF4e5OpiKpIlghkmYuohhA7ohW5UxElp2iGZkEANpYVc5Mpt5YiMkmpFaaNtRApQExheYMAN4hSEBNXqmZ3hGd0cAS4N3ZBOYpSdCe4IzdASBVxAASmMyIgS4i5pyRmuFJ3MTMDrMlSBLhBBqZValJ4A4dUJKdnd3ZrhXEhSUFIYDm3UQZzNYZYhmdZtRAZqMsRm4iZmEIROaqXUBbKd2dQJ1RnWVRBJ6kgA4qGVEeDW4iTAYpAAAKIMhWGiWQ0lwBEAAWchnYRJzAAGIRapXcjhzA3cgEQBcgUQnqXUyOGA3IAAHggJyEohAADcRikW5Z3ZoUkZmMCl4iIiLu7uqhpkzIWtQA5d4uYUhVRVpmap0JaUmZDZwGbcReCV2eJdmloiZiHICuUSUeXlgKDNCJlAASGQQGEApogBad3QBWRCKYpgRYyWYdHdyJlNqgwAVpzFLYAAqdHpRNoYyaEaKUxQRcwFmeHI3WJQElkN3J4moiIeGEEhSImh1IAGbdCWoEABWU2ciVoU3uUdCIDmmNJlTECh2ggAAJyACFLcQAVKEJFZkZERIp0NGZ3eHaFBZiZIBV3pkd3QmMniGukEAADZVhkZ1iHlEVDZ6tjijAaUAeDViBphUWamacjmVdQJ2AkMhJSRyFkWGi3V3NpQBhxAWijAqtQACmnQABkAoSLxVRENHZXY0m5OLYzRoVVE4lyAoQCeHUgBYVCEWQBeJc2IAJoaEJ3RkYxM2dFEEiDWskgV1d2RXJKl4eIlAF5pAIhA3RUJFZzFhATZWQEdEVkKDBpUzaHlrkhNJh4FKenCHVIRIVmVmIXVmZ0J4ggAABHEoMAE6uJy5iIg1t5pDk1E5cCVCIzVSmqQUh5VkAAFaloQWd3eYeVulRXyWI3F2lncQJnUAAWdzVVdGhCdiNnVHkTpViZVIWLmIqBAEcXZGUQF0OYUQiEVnYRerVqZlIAFzGGm1IzZXxjWDEUchhAAABVADeaeHnGRzR1cympl0EGaJl4Z3eDeEW5Z3cgKCAABWImiJyWY4Y6qWVzKqQjZSq5iWNkE5aYl1MSdQKKQAA7dYh6yHpRhnU3ualocwAXimFYggADgkqAAABVBnWHM5p3UQGJvHWGcxSZhRBYEAaiAnWIEAijeTJDFrY4MDV2lRZCNWpzl3mcqHcgAVgQBlAVRqtza4ZoZ2eHdntQAABrV7m4enF2aXdBFCJnmEAnMnYDhZmnIBVRBoEAFZIGI5l2ZnWMcVWYEAADR4hDZZlIeERhFXZkIAN4MAAAiSdmd3mYfO1xeppQAkarhAAleKUDmqMYdVdgWHmFIQB6YRF+yGZnh0O3FpVWNIpBEAAWcQSqlHlWeYWCGHeYVndoWdhEVVaHJqMDeFEAKYd3h3YQWkIVYgGIdiAHNbVniZZrx4mKQSeHgwGKhkSaUja5UgBZUTYQBHIAAEcVgRdyN1qWMlUAApemE6dbyoIAACNGUQOHYwBHISNGcyeHiBAGmogRgwAAFJiZQBdBElZBAAFWFJhxAYdGd6c0dBSmAAFkLGG3E0Q1QYUAJySamJcQABh1eIZTJFhyVnkwAXlRAWEccJ6YeLgQVAAXmYMQJ2AAKEARIncAJ3ECeRBYY3MHUF5id0IUyAA3IAEyAAACcgJ0AAAAZQKFECdzAZUARmkhvUUwAG3kAClyAAAAAABUF1AAABZxA4IBdhAVkwAWc='),waterNoise=Uint8Array.from(atob('g0cxTyU9kIlzRUeJqsO2g8eRU0tEaaGFcDJAi7rLll/e241qe5WukHxaU4OiiUs9ucCXmaCHgox0W0BkgHVSR8qyk7etZFOGbjUte6+bbUm1ooahlDtDnoBGdsLTubKDloJjhX1PcJFzc5Syna27n3hxbY2OeJeBSF6TmYykmoGLkX92iISHaDtfl52JmIl5dX53gZ2agGRYkdO7jJ6kojoqXqOkh4BkZ53Cn4Sk1tEyJl6Oh3NoXm+IcUtYl9TVbneQiGpgam1rb1xBWJSdlH+aspBRVIN8aIOJeJq1kWhHWpOCUoGaiXd5a1Cb05tdPztmdnqoqZOJd0cmb6mAaQ=='),c=>c.charCodeAt(0));
let waterSnapshot=null,bundledWave=null;
function waveTexture(){if(window.jellyMapTextures?.waves)return window.jellyMapTextures.waves;if(bundledWave)return bundledWave;
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),im=g.createImageData(64,64);
 for(let i=0;i<4096;i++){const n=wavePacked.charCodeAt(i>>1),a=(i%2?n&15:n>>4)*17;im.data[i*4]=176;im.data[i*4+1]=214;im.data[i*4+2]=255;im.data[i*4+3]=a}g.putImageData(im,0,0);return bundledWave=c}
function sampleWaterNoise(x,y){const mod=n=>((n%16)+16)%16,ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy;
 const v=(u,v)=>waterNoise[mod(v)*16+mod(u)]/255;
 return (v(ix,iy)*(1-a)+v(ix+1,iy)*a)*(1-b)+(v(ix,iy+1)*(1-a)+v(ix+1,iy+1)*a)*b}
function waterRGBA(rgb,a){return 'rgba('+rgb.map(v=>Math.round(v*255)).join(',')+','+a+')'}
function drawReflectiveWater(map,time){
 const y=Math.max(0,Math.min(height,map.water)),depth=height-y;if(depth<=0||y<1)return;
 const k=WATER_MATERIAL,t=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches?0:time/1000;
 if(!waterSnapshot)waterSnapshot=document.createElement('canvas');
 const sw=Math.max(1,Math.round(width)),sh=Math.max(1,Math.ceil(y));if(waterSnapshot.width!==sw||waterSnapshot.height!==sh){waterSnapshot.width=sw;waterSnapshot.height=sh}
 const g=waterSnapshot.getContext('2d');g.clearRect(0,0,sw,sh);g.drawImage(canvas,0,0,canvas.width,canvas.height*y/height,0,0,sw,sh);
 ctx.save();ctx.beginPath();ctx.rect(0,y,width,depth);ctx.clip();ctx.fillStyle=waterRGBA(k.waterColor,1);ctx.fillRect(0,y,width,depth);
 // Mirror the live arena after rendering platforms, trails and players.
 // The original material has zero _WaveAmplitude; keep a straight shoreline.
 const band=3,reflectionScale=.9;
 for(let d=0;d<depth;d+=band){const h=Math.min(band,depth-d),src=Math.max(0,sh-(d+h)*reflectionScale),srcH=Math.min(sh-src,h*reflectionScale);if(srcH<=0)continue;
 const offset=(sampleWaterNoise(d*.035,t*k.scroll)-.5)*map.scale*k.distortion*8*(.35+.65*d/depth);
 ctx.save();ctx.translate(0,y+d+h);ctx.scale(1,-1);ctx.globalAlpha=1;ctx.drawImage(waterSnapshot,0,src,sw,srcH,offset,-.3,width,h+.5);ctx.restore()}
 const tint=ctx.createLinearGradient(0,y,0,height);tint.addColorStop(0,waterRGBA(k.gradient,k.alpha*.72));tint.addColorStop(k.gradientHeight,waterRGBA(k.waterColor,k.alpha));tint.addColorStop(k.horizonGradientHeight,waterRGBA(k.waterColor,.77));tint.addColorStop(1,waterRGBA(k.gradient2,.95));ctx.fillStyle=tint;ctx.fillRect(0,y,width,depth);
 const tex=waveTexture(),tw=tex.width,th=tex.height;ctx.globalAlpha=k.waveOpacity;
 for(let d=0;d<depth;d+=4){const h=Math.min(4,depth-d),z=d/depth,period=Math.max(24,map.scale*(14+30*z)),sy=((Math.log(1+z*4)*th*.7+t*k.simulationSpeed*th*.06)%th+th)%th,scroll=(t*k.waveScroll*period)%period;
 for(let x=-scroll-period;x<width;x+=period){ctx.drawImage(tex,0,Math.min(th-1,sy),tw,Math.min(th-sy,Math.max(1,th/period*h*2)),x,y+d,period,h+.2)}}
 ctx.restore()
}
function drawIsland(map,time){
 const sky=ctx.createLinearGradient(0,0,0,map.water);sky.addColorStop(0,'#75c5ed');sky.addColorStop(1,'#d8f4fa');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
 const t=prefs.reduce?0:time*.00012;
 const skyTexture=window.jellyMapTextures?.sky;if(skyTexture){const scale=Math.max(width/skyTexture.width,map.water/skyTexture.height),dw=skyTexture.width*scale,dh=skyTexture.height*scale;ctx.drawImage(skyTexture,(width-dw)/2,(map.water-dh)/2,dw,dh)}else for(let i=0;i<7;i++){const x=((width*(i*.23+.06)+t*width*.07)%(width*1.2))-width*.1,y=height*(.18+(i%3)*.085),r=map.scale*(3.8+(i%3));ctx.fillStyle='#f5fcffb8';ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.48,0,0,Math.PI*2);ctx.ellipse(x-r*.8,y-r*.24,r*.75,r*.57,0,0,Math.PI*2);ctx.ellipse(x+r*.3,y-r*.35,r*.85,r*.66,0,0,Math.PI*2);ctx.fill()}

 for(const p of map.platforms){const tex=window.jellyMapTextures?.[p.id===0?'long':'small'];if(!tex)continue;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);const bounds=p.id===0?{w:2048,h:462,cx:1025.5,cy:232,vw:1971,vh:410}:{w:939,h:594,cx:470.5,cy:297,vw:751,vh:346};const sx=map.scale/(p.id===0?45.770896911621094:64),sy=sx;ctx.drawImage(tex,-bounds.cx*sx,-bounds.cy*sy,bounds.w*sx,bounds.h*sy);ctx.restore()}

}

function size(){width=innerWidth;height=innerHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);if(screen==='arena')spawn()}addEventListener('resize',size);size();
function apply(){document.body.classList.toggle('reduced',prefs.reduce);$('volume').value=prefs.volume;$('volume-value').textContent=prefs.volume+'%';$('sound').checked=prefs.sound;$('reduce').checked=prefs.reduce;try{localStorage.setItem('vimo:jelly:settings',JSON.stringify(prefs))}catch{}}
function tone(freq=440){if(!prefs.sound||!prefs.volume)return;try{audio??=new AudioContext();audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*.8,t+.09);g.gain.setValueAtTime(.045*prefs.volume/100,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.13)}catch{}}
function avatars(){choices.forEach((n,i)=>{const c=COLORS[n];$('p'+(i+1)+'-name').textContent=c.name;$('avatar'+(i+1)).innerHTML='<svg viewBox="0 0 110 85" aria-hidden="true"><path d="M8 64Q0 45 19 19Q39 -1 65 5Q99 12 103 49Q109 72 85 78Q45 90 8 64Z" fill="'+c.color+'" stroke="#231a34" stroke-width="4"/><ellipse cx="38" cy="39" rx="5" ry="8" fill="#2b2140"/><ellipse cx="73" cy="39" rx="5" ry="8" fill="#2b2140"/><path d="M49 55q7 8 14 0" stroke="#2b2140" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'})}

// Round presentation based on the original DeathEffect (2081), WaterSplash
// (2097), Celebration sprite sheet and WinnerTriangle scene concept.
// Scoring, layout and interface transitions are web adaptations for two seats.
let roundScores=[0,0],roundFx=[],roundEnding=null,roundPanel=null,roundSerial=1;
const roundAtlases={};
const roundArt=[['death','death',1800,1870],['waterDeath','water-death',3736,1635],['celebration','celebration',1020,420],['triangle','victory-triangle',2048,1024]];
for(const [key,file,w,h] of roundArt){
 const im=new Image();im.onload=()=>{if(im.naturalWidth===w&&im.naturalHeight===h){roundAtlases[key]=im;window.jellyBoplAirClips=window.jellyBoplAirClips||{};window.jellyBoplAirClips[key]=im}};im.src='./assets/'+file+'.png'
}
const ROUND_DEATH_TICKS=[1,...Array(18).fill(4)],ROUND_WATER_TICKS=Array(23).fill(6);
function roundFrame(age,ticks){let t=Math.floor(age*60+1e-7);for(let i=0;i<ticks.length;i++){if(t<ticks[i])return i;t-=ticks[i]}return -1}
// Corner portrait: web adaptation of the original camera-corner concept.
// Retain the avatar's last animation pose, not a new injury illustration.
let eliminationCorner=null;
function getEliminationCorner(){
 if(eliminationCorner)return eliminationCorner;
 const style=document.createElement('style');style.textContent=`
 .j-elimination-corner{position:fixed;right:clamp(12px,2vw,30px);bottom:clamp(14px,3vh,32px);z-index:70;display:flex;flex-direction:column;align-items:flex-end;gap:7px;pointer-events:none}
 .j-elimination-corner:empty{display:none}.j-elimination-card{display:flex;align-items:center;gap:7px;color:#f4edff;filter:drop-shadow(0 3px 3px #1b112d99);animation:j-corner-enter .24s ease-out both}
 .j-elimination-card canvas{width:clamp(52px,8vw,104px);height:clamp(52px,8vw,104px);object-fit:contain}
 .j-elimination-card .j-elimination-text{text-align:right;display:grid;gap:2px;font-weight:800;font-size:12px}.j-elimination-card small{font-weight:600;opacity:.8;font-size:10px}
 .j-elimination-card img{width:23px;height:23px;object-fit:contain}
 @keyframes j-corner-enter{from{opacity:0;transform:translateY(14px) scale(.9)}to{opacity:1;transform:none}}
 @media(pointer:coarse){.j-elimination-corner{bottom:clamp(90px,21vh,165px)}}
 @media(prefers-reduced-motion:reduce){.j-elimination-card{animation:none!important}}
 `;document.head.append(style);
 eliminationCorner=document.createElement('aside');eliminationCorner.className='j-elimination-corner';eliminationCorner.setAttribute('aria-live','polite');$('arena').append(eliminationCorner);return eliminationCorner
}
function captureEliminationPose(b){
 let clip=animationFrame(b,prefs.reduce),rotation=b.grounded&&mapGeometry?Math.atan2(b.nx||0,-(b.ny??-1)):0;
 if(rocketActive(b)){clip={name:'rocketCast',fw:236,fh:226,cols:4,frame:rocketCastFrame(b)}}
 else if(b.bowPhase!=='idle'){clip={name:'bow',fw:470,fh:507,cols:6,frame:b.bowPhase==='draw'?bowSpriteFrame(b.bowClock):bowReleaseFrame(b.bowClock,b.bowReleaseGround)};rotation=(b.bowAim||0)+Math.PI/2}
 let atlas=window.jellyPlayerAtlas?.(b.seat,clip.name);
 if(!atlas){clip={name:'idle',fw:189,fh:130,cols:4,frame:0};atlas=window.jellyPlayerAtlas?.(b.seat,'idle')||b.spriteAtlas}
 const c=document.createElement('canvas');c.width=c.height=192;const g=c.getContext('2d');
 if(atlas){const scale=132/Math.max(clip.fw,clip.fh);g.translate(96,96);g.rotate(rotation);if(b.facing<0)g.scale(-1,1);g.drawImage(atlas,clip.frame%clip.cols*clip.fw,Math.floor(clip.frame/clip.cols)*clip.fh,clip.fw,clip.fh,-clip.fw*scale/2,-clip.fh*scale/2,clip.fw*scale,clip.fh*scale)}
 else{g.fillStyle=b.color||'#a78bfa';g.beginPath();g.ellipse(96,103,54,47,0,0,Math.PI*2);g.fill()}
 return c
}
function showEliminationPortrait(b,cause){
 const corner=getEliminationCorner(),card=document.createElement('div');card.className='j-elimination-card';card.dataset.seat=String(b.seat);
 const labels={water:'Água',arrow:'Flecha',rocket:'Explosão',other:'Eliminado'};
 const label=labels[cause]||labels.other,text=document.createElement('div');text.className='j-elimination-text';const player=document.createElement('span'),detail=document.createElement('small');player.textContent='JOGADOR '+(b.seat+1);player.style.color=b.color;detail.textContent=label;text.append(player,detail);card.append(text,captureEliminationPose(b));
 const icon=cause==='arrow'?16:cause==='rocket'?24:null;if(icon!==null){const im=document.createElement('img');im.src='./assets/menu/ability-'+icon+'.png';im.alt='';card.append(im)}
 if(prefs.reduce)card.style.animation='none';corner.append(card)
}
function resetRoundPresentation(){roundFx=[];roundEnding=null;if(roundPanel)roundPanel.hidden=true;if(eliminationCorner)eliminationCorner.replaceChildren()}
function eliminateRoundPlayer(b,water=false,cause=water?'water':'other'){
 if(b.eliminated||roundEnding?.shown)return;
 showEliminationPortrait(b,cause);
 b.eliminated=true;roundFx.push({seat:b.seat,x:b.x,y:water&&mapGeometry?mapGeometry.water:b.y,r:b.r,water,age:0,color:b.color});
 clearMotion(b);b.trail=[];b.bowPhase='idle';b.bowPendingRelease=false;if(rocketActive(b))finishRocket(b,false);
}
function updateRoundPresentation(dt){
 for(const e of roundFx)e.age+=dt;
 roundFx=roundFx.filter(e=>roundFrame(e.age,e.water?ROUND_WATER_TICKS:ROUND_DEATH_TICKS)>=0);
 const remaining=bodies.filter(b=>!b.eliminated);
 if(!roundEnding&&bodies.length===2&&remaining.length<2)roundEnding={age:0,shown:false};
 if(roundEnding&&!roundEnding.shown){roundEnding.age+=dt;if(roundFx.length===0&&roundEnding.age>=.25){roundEnding.shown=true;const winner=remaining.length===1?remaining[0].seat:null;if(winner!==null)roundScores[winner]++;showRoundResult(winner)}}
}
function drawRoundEffects(){
 for(const e of roundFx){
  const key=e.water?'waterDeath':'death',im=roundAtlases[key],f=roundFrame(e.age,e.water?ROUND_WATER_TICKS:ROUND_DEATH_TICKS);if(f<0)continue;
  const fw=e.water?467:450,fh=e.water?545:374,cols=e.water?8:4,scale=mapGeometry?mapGeometry.scale/60:e.r/65,dw=fw*scale,dh=fh*scale;
  if(im){if(window.jellyBoplAirClips)window.jellyBoplAirClips[key]=im;const art=e.water?im:(window.jellyPlayerAtlas?.(e.seat,key)||im);ctx.drawImage(art,(f%cols)*fw,Math.floor(f/cols)*fh,fw,fh,e.x-dw/2,e.y-(e.water?dh*.8:dh*.5),dw,dh)}
 }
}
function getRoundPanel(){
 if(roundPanel)return roundPanel;
 const style=document.createElement('style');style.textContent=`
 .j-round[hidden]{display:none!important}.j-round{position:absolute;inset:0;z-index:60;background:#211936f5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(12px,2vh,26px);padding:24px;color:white;text-align:center;overflow:auto;pointer-events:auto}
 .j-round .round-kicker{font-size:12px;font-weight:800;letter-spacing:.18em;opacity:.72}.j-round h2{font-size:clamp(28px,5vw,68px);margin:0;line-height:1;font-weight:900;text-transform:uppercase}
 .j-round-stage{position:relative;width:min(430px,80vw);height:clamp(130px,28vh,260px);display:grid;place-items:center;isolation:isolate}
 .j-round-stage::before{content:'';position:absolute;inset:0;background:center/contain no-repeat url('./assets/victory-triangle.png');opacity:.16;z-index:-1}
 .j-round-stage canvas{width:min(250px,55vw);height:auto;image-rendering:auto}
 .j-round-score{display:flex;gap:12px;justify-content:center;width:min(430px,95%)}.j-round-score div{flex:1;background:#ffffff0c;border:1px solid #ffffff25;padding:12px;display:grid;gap:4px}.j-round-score strong{font-size:clamp(25px,4vw,48px)}.j-round-score span{font-size:12px;letter-spacing:.12em}
 .j-round-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:8px}.j-round-actions button{background:#352c49;border:1px solid #ffffff38;color:white;padding:12px 16px;font:inherit;font-weight:700;cursor:pointer}.j-round-actions button:first-child{background:#bc9afa;color:#211936}.j-round-actions button:focus-visible{outline:3px solid white}
 .j-round:not([hidden]) .j-round-stage{animation:j-round-in .42s cubic-bezier(.2,.7,.2,1) both}.j-round:not([hidden]) .j-round-score,.j-round:not([hidden]) .j-round-actions{animation:j-round-in .4s .12s both}.j-round.leaving{animation:j-round-out .22s ease both}
 @keyframes j-round-in{from{opacity:0;transform:translateY(22px) scale(.91)}to{opacity:1;transform:none}}@keyframes j-round-out{to{opacity:0;transform:translateY(-12px)}}
 @media(prefers-reduced-motion:reduce){.j-round,.j-round *{animation:none!important}}
 `;document.head.append(style);
 roundPanel=document.createElement('section');roundPanel.className='j-round';roundPanel.hidden=true;roundPanel.setAttribute('role','dialog');roundPanel.setAttribute('aria-label','Resultado da rodada');
 roundPanel.innerHTML='<div class="round-kicker"></div><h2></h2><div class="j-round-stage"><canvas width="408" height="280" aria-hidden="true"></canvas></div><div class="j-round-score"></div><div class="j-round-actions"><button data-round="next">Próxima rodada</button><button data-round="select">Seleção de habilidades</button><button data-round="home">Menu principal</button></div>';
 $('arena').append(roundPanel);
 roundPanel.addEventListener('click',e=>{const btn=e.target.closest('[data-round]');if(!btn||roundPanel.classList.contains('leaving'))return;roundPanel.classList.add('leaving');const action=btn.dataset.round;const run=()=>{roundPanel.classList.remove('leaving');roundPanel.hidden=true;if(action==='next'){roundSerial++;spawn();keys.clear();cancelMouseAbility();jumpPrev=[false,false]}else{roundScores=[0,0];roundSerial=1;show(action==='select'?'setup':'home')}};if(prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)run();else setTimeout(run,220)});
 return roundPanel
}
function showRoundResult(winner){
 const panel=getRoundPanel();panel.hidden=false;panel.dataset.winner=winner===null?'draw':String(winner);panel.dataset.opened=String(performance.now());
 panel.querySelector('.round-kicker').textContent='JELLY ARENA · RODADA '+roundSerial;
 panel.querySelector('h2').textContent=winner===null?'Empate':'Jogador '+(winner+1)+' venceu!';
 panel.querySelector('.j-round-score').replaceChildren(...roundScores.map((score,i)=>{const el=document.createElement('div'),label=document.createElement('span'),value=document.createElement('strong');label.textContent='JOGADOR '+(i+1);value.textContent=String(score);value.style.color=bodies[i]?.color||'#fff';el.append(label,value);return el}));
 keys.clear();cancelMouseAbility();panel.querySelector('button').focus({preventScroll:true})
}
function drawRoundResult(time){
 if(!roundPanel||roundPanel.hidden)return;
 const c=roundPanel.querySelector('canvas'),g=c.getContext('2d'),im=roundAtlases.celebration;
 g.clearRect(0,0,c.width,c.height);if(!im)return;
 if(window.jellyBoplAirClips)window.jellyBoplAirClips.celebration=im;
 const reduced=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches,frame=reduced?0:Math.floor((time-Number(roundPanel.dataset.opened))*.012)%11;
 const win=roundPanel.dataset.winner,art=seat=>window.jellyPlayerAtlas?.(seat,'celebration')||im;
 if(win==='draw'){for(let i=0;i<2;i++)g.drawImage(art(i),frame%5*204,Math.floor(frame/5)*140,204,140,i*204,70,204,140)}
 else g.drawImage(art(Number(win)),frame%5*204,Math.floor(frame/5)*140,204,140,0,0,408,280)
}

function show(id){if(!['home','setup','settings','controls','arena'].includes(id))return;if(id==='home'&&screen==='setup'){deviceSeats.fill(null);notifyRoster()}if(id!=='arena'){resetRoundPresentation();roundScores=[0,0];roundSerial=1}screen=id;simAccumulator=0;last=performance.now();keys.clear();cancelMouseAbility();jumpPrev=[false,false];for(const s of document.querySelectorAll('.screen')){s.hidden=s.id!==id;s.classList.toggle('active',s.id===id)}$('footer-hint').textContent=id==='arena'?'MOUSE ESQ.: HABILIDADE 1 · Q / P: ARCO · ESC VOLTAR':'↑ ↓ SELECIONAR · ENTER CONFIRMAR';if(id==='arena')spawn();else requestAnimationFrame(()=>document.querySelector('#'+id+' button:not([disabled])')?.focus({preventScroll:true}));tone(520)}
function spawn(){resetRoundPresentation();simAccumulator=0;previousVisuals=new WeakMap();visualAlpha=1;bowShots=[];bowBursts=[];rocketEffects=[];releasedRockets=[];mapGeometry=selectedMap==='level6'?makeMap(width,height):null;const r=mapGeometry?mapGeometry.scale*BOPL_PHYSICS.radius:Math.max(9,Math.min(26,height*.028,width*.035));bodies=choices.map((n,i)=>({x:width*(i?.67:.33),y:floor()-r,vx:0,vy:0,selfVx:0,selfVy:0,externalVx:0,externalVy:0,r,grounded:true,seat:i,color:window.jellyPlayerColor?.(i)||document.querySelector('.j-slot[data-seat="'+i+'"]')?.dataset.jSelectedColor||COLORS[n].color,spriteAtlas:window.jellyPlayerAtlas?.(i)||null,spriteSource:window.jellyLocalBoplAtlas||null,facing:1,animState:'idle',animClock:0,trail:[],trailX:null,trailGrounded:true,platformId:null,trailPlatform:null,loadout:window.jellyPlayerLoadout?.(i)||[null,null,null],team:window.jellyPlayerTeam?.(i)||{id:i,color:COLORS[n].color},bowEquipped:!!window.jellyBowEquipped?.(i),bowPhase:'idle',bowClock:0,bowHeld:false,bowPendingRelease:false,bowLockedCharge:0,bowAim:0,bowCooldown:0,rocketPhase:'idle',rocketClock:0,rocketCooldown:0,rocketHeld:false,rocketClip:'idle',rocketClipClock:0,rocketEnterGrounded:false,rocket:null}));if(mapGeometry)for(const b of bodies)resetOnIsland(b,mapGeometry);const label=$('arena-map-name');if(label)label.textContent=mapGeometry?'ILHAS VERDES · LEVEL 6':'ÁREA DE TESTE'}function floor(){return height*(matchMedia('(pointer:coarse)').matches?.72:.79)}
document.addEventListener('click',e=>{const mapButton=e.target.closest('[data-j-map]');if(mapButton){if(mapButton.dataset.jMap==='level6'&&!(window.jellyMapTextures?.long&&window.jellyMapTextures?.small)){window.jellyLoadHostedMap?.();return}selectedMap=mapButton.dataset.jMap==='level6'?'level6':'training';for(const b of document.querySelectorAll('[data-j-map]'))b.setAttribute('aria-pressed',String(b.dataset.jMap===selectedMap));tone(620);return}const el=e.target.closest('[data-go],[data-color]');if(!el)return;if(el.dataset.go)show(el.dataset.go);else{const i=Number(el.dataset.color);choices[i]=nextColor(choices[i],Number(el.dataset.dir),choices[1-i]);avatars();tone(620)}});
$('start').addEventListener('click',()=>show('arena'));$('volume').addEventListener('input',e=>{prefs.volume=Number(e.target.value);apply()});$('volume').addEventListener('change',()=>tone());$('sound').addEventListener('change',e=>{prefs.sound=e.target.checked;apply();tone()});$('reduce').addEventListener('change',e=>{prefs.reduce=e.target.checked;apply()});$('defaults').addEventListener('click',()=>{prefs={...DEFAULTS};apply();tone()});$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('footer-hint').textContent='TELA CHEIA INDISPONÍVEL'}});document.addEventListener('fullscreenchange',()=>{$('full').setAttribute('aria-label',document.fullscreenElement?'Sair da tela cheia':'Alternar tela cheia')});
function nav(delta){const list=[...document.querySelectorAll('#'+screen+' button:not([disabled]),#'+screen+' a[href],#'+screen+' input')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length);if(!list.length)return;const i=list.indexOf(document.activeElement);list[(i+delta+list.length)%list.length]?.focus()}
function back(){show(screen==='arena'?'setup':'home')}
addEventListener('keydown',e=>{if(screen==='setup'&&!deviceSeats.includes('keyboard')&&e.code!=='Escape'&&!e.repeat&&!['Tab','ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight'].includes(e.code)&&!(e.target instanceof HTMLInputElement)&&joinDevice('keyboard')>=0){e.preventDefault();return}if(e.code==='Escape'&&screen!=='home'){e.preventDefault();back();return}if(screen==='arena'){if(roundEnding?.shown){if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();const buttons=[...roundPanel.querySelectorAll('button')];buttons[(buttons.indexOf(document.activeElement)+(e.code==='ArrowRight'?1:2)+3)%3].focus()}return}if(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter','Numpad0','KeyQ','KeyE','KeyR','KeyP','KeyO','KeyL'].includes(e.code)){e.preventDefault();keys.add(e.code)}return}if(e.target instanceof HTMLInputElement)return;if(e.code==='ArrowDown'||e.code==='ArrowUp'){e.preventDefault();nav(e.code==='ArrowDown'?1:-1)}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear()});for(const btn of document.querySelectorAll('[data-key]')){btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);keys.add(btn.dataset.key)});for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,()=>keys.delete(btn.dataset.key))}
// Gamepad API standard layout: PlayStation Cross/Square/Triangle/Circle
// correspond to A/X/Y/B. Assignment is stable even after another pad disconnects.
const deviceSeats=[null,null],padMenuState=new Map(),padArenaState=new Map(),padJoinEdges=new Map();let connectedPads=[];
function claimDevice(slots,id){if(slots.includes(id))return -1;const seat=slots.indexOf(null);if(seat>=0)slots[seat]=id;return seat}
function releaseDevice(slots,seat){if(seat<0||seat>=slots.length||slots[seat]===null)return false;slots[seat]=null;return true}
function notifyRoster(){window.jellyLobbyUpdate?.([...deviceSeats]);padStatusKey=''}
function joinDevice(id){if(screen!=='setup')return -1;const seat=claimDevice(deviceSeats,id);if(seat>=0){notifyRoster();document.querySelector('.j-slot[data-seat="'+seat+'"] .j-card button:not([disabled])')?.focus();tone(620)}return seat}
function leaveDevice(seat){if(screen!=='setup')return false;if(releaseDevice(deviceSeats,seat)){notifyRoster();return true}return false}
window.jellyJoinDevice=joinDevice;window.jellyLeaveDevice=leaveDevice;window.jellyDeviceRoster=()=>[...deviceSeats];
function assignPads(connected,slots){return slots.map(id=>typeof id==='string'&&id.startsWith('pad:')?connected.find(p=>p?.connected&&p.mapping==='standard'&&'pad:'+p.index===id)||null:null)}
function padName(p){const id=p?.id||'';return /054c|dualshock|wireless controller|playstation/i.test(id)?'DualShock / PlayStation':/xbox|xinput|045e/i.test(id)?'Xbox':'Controle padrão'}
function padButton(p,i){return !!p?.buttons?.[i]?.pressed}
function stick(p,start,dead=.24){const x=Number(p?.axes?.[start])||0,y=Number(p?.axes?.[start+1])||0;return Math.hypot(x,y)>=dead?{x,y}:null}
function padInput(p){
 if(!p)return {};
 const leftStick=stick(p,0),rightStick=stick(p,2);
 const x=leftStick?.x||0,y=leftStick?.y||0;
 return {left:x<-.28||padButton(p,14),right:x>.28||padButton(p,15),up:y<-.28||padButton(p,12),down:y>.28||padButton(p,13),jump:padButton(p,0),slots:[padButton(p,2),padButton(p,3),padButton(p,1)],direction:rightStick||leftStick}
}
function hasActiveSlot(slots,buttons,id){return Array.isArray(slots)&&Array.isArray(buttons)&&slots.some((v,i)=>v===id&&buttons[i])}
let padStatusKey='';
function pads(){
 let all=[];try{all=[...(navigator.getGamepads?.()||[])].filter(p=>p?.connected)}catch{}
 connectedPads=all.filter(p=>p.mapping==='standard');
 if(screen==='setup'){let changed=false;for(let i=0;i<deviceSeats.length;i++){const id=deviceSeats[i];if(id?.startsWith('pad:')&&!connectedPads.some(p=>'pad:'+p.index===id)){releaseDevice(deviceSeats,i);changed=true}}if(changed)notifyRoster()}
 const assigned=assignPads(connectedPads,deviceSeats);
 const message=deviceSeats.some(Boolean)?deviceSeats.map((id,i)=>id?'J'+(i+1)+': '+(id==='keyboard'?'Teclado e mouse':id.startsWith('touch:')?'Toque':assigned[i]?padName(assigned[i]):'Controle desconectado'):null).filter(Boolean).join(' · '):'Clique para entrar ou pressione X / OPTIONS no controle.';
 if(message!==padStatusKey){padStatusKey=message;for(const node of document.querySelectorAll('[data-pad-status]'))node.textContent=message}
 return assigned
}
function pollJoinInputs(){
 const present=new Set(connectedPads.map(p=>p.index));for(const id of padJoinEdges.keys())if(!present.has(id))padJoinEdges.delete(id);
 const joinedNow=new Set();
 for(const p of connectedPads){const pressed=padButton(p,0)||padButton(p,9),previous=padJoinEdges.get(p.index)||false;padJoinEdges.set(p.index,pressed);
 if(screen==='setup'&&pressed&&!previous&&!deviceSeats.includes('pad:'+p.index)&&joinDevice('pad:'+p.index)>=0){joinedNow.add(p.index);padMenuState.set(p.index,[false,false,false,false,padButton(p,0),false,padButton(p,9)])}}
 return joinedNow
}
function visibleMenuItems(seat=null){
 const panel=screen==='setup'&&seat!==null?document.querySelector('.j-slot[data-seat="'+seat+'"]'):null;
 const popup=screen==='setup'?(panel||document).querySelector('.j-ability-popup:not([hidden])'):null;
 return [...(popup||panel||document.getElementById(screen)).querySelectorAll('button:not([disabled]),a[href],input:not([type="file"]):not([disabled])')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length)
}
function movePadFocus(dx,dy,seat=null){
 const items=visibleMenuItems(seat),current=document.activeElement;
 if(!items.length)return;if(!items.includes(current)){items[0].focus();return}
 const r=current.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let best=null,score=Infinity;
 for(const el of items){if(el===current)continue;const q=el.getBoundingClientRect(),x=q.left+q.width/2-cx,y=q.top+q.height/2-cy,forward=x*dx+y*dy,side=Math.abs(x*dy-y*dx);if(forward<=2)continue;const cost=forward+side*2.5;if(cost<score){best=el;score=cost}}
 best?.focus()
}
function padBack(){
 const popup=screen==='setup'?document.querySelector('.j-ability-popup:not([hidden])'):null;
 if(popup){popup.querySelector('.j-popup-close')?.click();return}
 if(screen!=='home')back()
}
function menuPad(p){
 if(!p)return;
 const seat=screen==='setup'?deviceSeats.indexOf('pad:'+p.index):null;if(seat===-1)return;
 const v=padInput(p),state=[!!v.up,!!v.down,!!v.left,!!v.right,!!v.jump,padButton(p,1),padButton(p,9)];
 const prev=padMenuState.get(p.index)||[];
 padMenuState.set(p.index,state);
 for(let i=0;i<4;i++)if(state[i]&&!prev[i]){const dir=[[0,-1],[0,1],[-1,0],[1,0]][i];movePadFocus(...dir,seat);break}
 if(state[4]&&!prev[4]){const items=visibleMenuItems(seat);if(items.includes(document.activeElement))document.activeElement.click();else items[0]?.focus()}
 if(state[6]&&!prev[6]&&screen==='setup'){const start=$('start');if(start&&!start.hidden&&!start.disabled)start.click();return}
 if(state[5]&&!prev[5]&&screen==='setup'){const panel=document.querySelector('.j-slot[data-seat="'+seat+'"]'),popup=panel?.querySelector('.j-ability-popup:not([hidden])');if(popup)popup.querySelector('.j-popup-close')?.click();else if(panel?.querySelector('.j-ready')?.getAttribute('aria-pressed')==='true')panel.querySelector('.j-ready').click();else leaveDevice(seat);return}
 if((state[5]&&!prev[5])||(state[6]&&!prev[6]))padBack()
}
function arenaPadBack(gamepads){
 if(roundEnding?.shown){for(const p of gamepads){if(!p)continue;const v=[padButton(p,0),padButton(p,14),padButton(p,15),padButton(p,9)],key='result:'+p.index,old=padArenaState.get(key)||[true,true,true,true];padArenaState.set(key,v);const btns=[...roundPanel.querySelectorAll('button')];if(v[1]&&!old[1])btns[(btns.indexOf(document.activeElement)+2+3)%3].focus();if(v[2]&&!old[2])btns[(btns.indexOf(document.activeElement)+1+3)%3].focus();if(v[0]&&!old[0]){(btns.includes(document.activeElement)?document.activeElement:btns[0]).click();return true}if(v[3]&&!old[3]){back();return true}}return false}

 for(const p of gamepads){if(!p)continue;const pressed=padButton(p,9),previous=padArenaState.get(p.index)||false;padArenaState.set(p.index,pressed);if(pressed&&!previous){back();return true}}
 return false
}
function blob(x,y,r,color,squash=1){ctx.save();ctx.translate(x,y);ctx.scale(1/squash,squash);ctx.beginPath();ctx.moveTo(-r,r*.55);ctx.bezierCurveTo(-r*1.3,-r*.3,-r*.7,-r*1.04,0,-r);ctx.bezierCurveTo(r*.8,-r*1.05,r*1.18,-r*.12,r,r*.55);ctx.bezierCurveTo(r*.72,r*1.05,-r*.72,r*1.05,-r,r*.55);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.lineWidth=Math.max(2,r*.045);ctx.strokeStyle='#241b36';ctx.stroke();ctx.fillStyle='#292037';for(const e of [-.3,.3]){ctx.beginPath();ctx.ellipse(e*r,-.15*r,.075*r,.12*r,0,0,Math.PI*2);ctx.fill()}ctx.beginPath();ctx.arc(0,r*.19,r*.13,0,Math.PI);ctx.strokeStyle='#292037';ctx.lineWidth=Math.max(2,r*.034);ctx.lineCap='round';ctx.stroke();ctx.restore()}
// Slime residue: independently colored surface stamps, inspired by the original
// sprite-based slimeTrail objects. Distances and lifetimes are tuned for Jelly.
const TRAIL_LIMIT=160,TRAIL_LIFE=3.4;
const trailTextures=new Map();
function trailTexture(color){
 if(trailTextures.has(color))return trailTextures.get(color);
 const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 g.fillStyle=color;g.beginPath();g.moveTo(14,51);g.bezierCurveTo(14,27,31,10,53,10);g.bezierCurveTo(75,10,85,31,85,53);g.bezierCurveTo(85,75,67,86,48,86);g.bezierCurveTo(28,86,14,73,14,51);g.fill();
 trailTextures.set(color,c);return c;
}
function updateTrail(b,dt,wasGrounded,reduce=false){
 const marks=b.trail;
 if(reduce){marks.length=0;b.trailX=null;return}
 for(const mark of marks)mark.age+=dt;
 while(marks.length&&marks[0].age>=TRAIL_LIFE)marks.shift();
 if(!b.grounded){b.trailX=null;b.trailPos=null;return}if(b.trailPlatform!==b.platformId){b.trailX=null;b.trailPlatform=b.platformId}
 const moving=Math.abs(mapGeometry?b.surfaceSpeed:b.vx)>18,spacing=Math.max(2,b.r*.28);if(mapGeometry){const px=b.x-b.nx*b.r,py=b.y-b.ny*b.r;if(!moving&&wasGrounded){b.trailPos=null;return}if(!b.trailPos||!wasGrounded||Math.hypot(px-b.trailPos.x,py-b.trailPos.y)>=spacing){marks.push({x:px,y:py,angle:Math.atan2(b.nx,-b.ny),platformId:b.platformId,age:0,landing:!wasGrounded,color:b.color,r:b.r});if(marks.length>TRAIL_LIMIT)marks.shift();b.trailPos={x:px,y:py}}return}
 if(!moving&&wasGrounded){b.trailX=null;return}
 const stamp=(x,landing=false)=>{marks.push({x,y:b.y+b.r,platformId:b.platformId,age:0,landing,color:b.color,r:b.r});if(marks.length>TRAIL_LIMIT)marks.shift()};
 if(!wasGrounded){stamp(b.x,true);b.trailX=b.x;return}
 if(b.trailX===null){stamp(b.x);b.trailX=b.x;return}
 const dx=b.x-b.trailX,n=Math.min(32,Math.floor(Math.abs(dx)/spacing));
 for(let i=0;i<n;i++){b.trailX+=Math.sign(dx)*spacing;stamp(b.trailX)}
}
function drawTrail(b,f){
 if(!b.trail.length)return;
 ctx.save();if(!mapGeometry){ctx.beginPath();ctx.rect(0,f-1,width,height-f+1);ctx.clip()}
 for(const p of b.trail){const remain=Math.max(0,1-p.age/TRAIL_LIFE),fade=Math.min(1,remain*2.4);if(!fade)continue;
 const w=p.r*(p.landing?2.6:1.65),h=p.r*(p.landing?.65:.37),tex=trailTexture(p.color);
 ctx.globalAlpha=.76*fade;if(mapGeometry){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);ctx.drawImage(tex,-w/2,-h*.19,w,h);ctx.restore();continue}const platform=mapGeometry?.platforms.find(v=>v.id===p.platformId),surface=platform?platformTop(platform,p.x):f;if(Number.isFinite(surface)&&(!mapGeometry||surface<mapGeometry.water))ctx.drawImage(tex,p.x-w/2,surface-h*.19,w,h);
 }ctx.restore();
}
const spriteContactCache=new WeakMap();
function spriteContact(atlas,clip){
 let cache=spriteContactCache.get(atlas);if(!cache){cache=new Map();spriteContactCache.set(atlas,cache)}
 const key=clip.name+':'+clip.frame;if(cache.has(key))return cache.get(key);
 let bottom=clip.anchor;
 try{const {fw,fh,cols,frame}=clip,c=document.createElement('canvas');c.width=fw;c.height=fh;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(atlas,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,0,0,fw,fh);const d=g.getImageData(0,0,fw,fh).data;
 for(let y=fh-1;y>=0;y--){let opaque=0;for(let x=0;x<fw;x++)if(d[(y*fw+x)*4+3]>128)opaque++;if(opaque>=3){bottom=y+1;break}}
 }catch{}cache.set(key,bottom);return bottom
}
// Arcade-only bow ability: original 17-frame transformation and separate
// cartoon projectile. Timings and hit behavior are Jelly's experimental rules.
// RemoteRocket AnimationData (sharedassets0.assets object 2089).
// Frame IDs and durations were verified against the serialized asset.
// Motion remains a fictional screen-space arcade implementation.
const ROCKET_TIMING=Object.freeze({cooldown:4,enterTicks:18,settleTicks:18,steerTicks:6,spriteTicks:5});
const ROCKET_CLIPS=Object.freeze({
 enter:[0,1,2],enterToIdle:[3,4,5],idle:[6],
 idleToRight:[7,8],right:[8],rightToIdle:[7,9],
 idleToLeft:[11,12],left:[12],leftToIdle:[11,10]
});
function rocketActive(b){return b.rocketPhase==='enter'||b.rocketPhase==='fly'||b.rocketPhase==='return'}
function setRocketClip(b,name){b.rocketClip=name;b.rocketClipClock=0}
function rocketCastFrame(b){
 const frames=ROCKET_CLIPS[b.rocketClip]||ROCKET_CLIPS.idle;
 return frames[Math.min(frames.length-1,Math.floor((b.rocketClipClock||0)*60/6+1e-7))]
}
function stepRocketAnimation(b,dt,side){
 b.rocketClipClock=(b.rocketClipClock||0)+dt;
 const clip=b.rocketClip,done=b.rocketClipClock+1e-9>=(ROCKET_CLIPS[clip]?.length||1)*6/60;
 if(clip==='enterToIdle'){if(done)setRocketClip(b,'idle');return}
 if(clip==='idle'){if(side>0)setRocketClip(b,'idleToRight');else if(side<0)setRocketClip(b,'idleToLeft');return}
 if(clip==='idleToRight'){if(done)setRocketClip(b,'right');return}
 if(clip==='idleToLeft'){if(done)setRocketClip(b,'left');return}
 if(clip==='right'){if(side!==1)setRocketClip(b,'rightToIdle');return}
 if(clip==='left'){if(side!==-1)setRocketClip(b,'leftToIdle');return}
 if((clip==='rightToIdle'||clip==='leftToIdle')&&done)setRocketClip(b,'idle')
}
function finishRocket(b,showEffect=false){
 if(!rocketActive(b))return;
 if(showEffect&&b.rocket)spawnRocketSceneEffect(b.rocket,b.r);
 b.rocket=null;b.rocketPhase='idle';b.rocketClock=0;b.rocketClipClock=0;b.rocketClip='idle';b.rocketCooldown=ROCKET_TIMING.cooldown;
}
// Source: RemoteRocket AnimationData #2089, rocketL and rocketR.
// Both contain six frames, each five simulation ticks. Missile.SteerAnimation
// switches clips and mirrors the frame index rather than resetting the image.
const ROCKET_VISUAL_CLIPS=Object.freeze({left:[0,1,2,3,4,5],right:[5,4,3,2,1,0]});
function arcadeRocketFrame(p){return ROCKET_VISUAL_CLIPS[p.visualClip||'left'][p.visualFrame||0]}
function advanceRocketVisual(p,dt,side){
 const next=side>0?'right':side<0?'left':p.visualClip||'left';
 if(next!==(p.visualClip||'left')){
  p.visualFrame=5-(p.visualFrame||0);
  p.visualClip=next;
 }
 p.visualClock=(p.visualClock||0)+dt;
 const frameDuration=ROCKET_TIMING.spriteTicks/60;
 while(p.visualClock+1e-9>=frameDuration){
  p.visualClock=Math.max(0,p.visualClock-frameDuration);
  p.visualFrame=((p.visualFrame||0)+1)%6
 }
}

// Cartoon movement easing in screen space, not a physical propulsion model.
function easeArcadeMovement(p,dt,d){
 if(d&&Math.hypot(d.x,d.y)>.2){
  const magnitude=Math.hypot(d.x,d.y);p.goalX=d.x/magnitude;p.goalY=d.y/magnitude;
 }else if(!Number.isFinite(p.goalX)){p.goalX=p.dx;p.goalY=p.dy}
 const blend=1-Math.exp(-dt*9);
 p.dx+=(p.goalX-p.dx)*blend;p.dy+=(p.goalY-p.dy)*blend;
 if(Math.hypot(p.dx,p.dy)>.06)p.spriteAngle=Math.atan2(p.dy,p.dx)+Math.PI/2;
}
// Cosmetic scene overlap uses a portion of the displayed sprite rather
// than an invisible zero-size point. No player hit or damage logic.
function rocketSceneOverlap(p,map,ground){
 const radius=map?map.scale*.65:(p.r||10)*.65;
 return !!map?.platforms.some(v=>nearestSurface(v,radius,p.x,p.y).gap<=0)||p.y+radius>=(map?.water??ground)
}
// Cartoon sprite overlap only, in Jelly's 2D canvas coordinates.
function rocketTouchesPlayer(p){
 return bodies.some(b=>!b.eliminated&&b.seat!==p.seat&&Math.hypot(b.x-p.x,b.y-p.y)<=b.r+(p.r||b.r)*.65)
}
function stepRocketObject(p,dt,input,map,w,h,ground){
 const x=Number(!!input.right)-Number(!!input.left),y=Number(!!input.down)-Number(!!input.up);
 const d=input.rocketDirection||((x||y)?{x,y}:null);
 p.turn=d&&Math.abs(d.x)>.2?Math.sign(d.x):0;
 advanceRocketVisual(p,dt,p.turn);
 easeArcadeMovement(p,dt,d);
 const distance=Math.min(w,h)*.28*dt;
 p.x+=p.dx*distance;p.y+=p.dy*distance;p.age+=dt;
 if(rocketSceneOverlap(p,map,ground)||rocketTouchesPlayer(p))return 'scene';
 if(p.x<0||p.x>w||p.y<0||p.y>h)return 'outside';
 return 'visible'
}
// A detached arcade sprite has a separate lifecycle from the character.
// Keep the existing artistic departure easing; do not expire it mid-screen.
function detachRocketVisual(b){
 const p=b.rocket;if(!p)return;
 p.seat=b.seat;p.color=b.color;p.r=b.r;p.releaseAge=0;
 // A reversal can leave the eased sprite momentarily stationary.
 // Retain its visible orientation for the departure animation.
 if(Math.hypot(p.dx,p.dy)<.06){p.dx=Math.sin(p.spriteAngle);p.dy=-Math.cos(p.spriteAngle)}
 releasedRockets.push(p);b.rocket=null;
}
function stepReleasedRocketVisuals(dt,w,h,map,ground){
 for(let i=releasedRockets.length-1;i>=0;i--){
  const p=releasedRockets[i];p.releaseAge+=dt;p.age+=dt;
  const t=Math.min(1,p.releaseAge/.14),progress=t*(2-t);
  // Arcade presentation tuning, not a recovered Unity constant.
  const distance=Math.min(w,h)*.28*dt*(1+progress*1.4);
  p.x+=p.dx*distance;p.y+=p.dy*distance;
  advanceRocketVisual(p,dt,0);
  // Stop the detached game sprite on scenery or another avatar.
  const contact=rocketSceneOverlap(p,map,ground)||rocketTouchesPlayer(p);
  if(contact)spawnRocketSceneEffect(p,p.r);
  const margin=p.r*3;
  if(contact||p.x<-margin||p.x>w+margin||p.y<-margin||p.y>h+margin)releasedRockets.splice(i,1)
 }
}
function updateRocket(b,held,input,dt,map,w,h,ground){
 b.rocketCooldown=Math.max(0,(b.rocketCooldown||0)-dt);
 const pressed=held&&!b.rocketHeld;b.rocketHeld=held;
 if(pressed&&b.rocketPhase==='idle'&&!b.rocketCooldown&&b.loadout?.includes(24)&&b.bowPhase==='idle'&&window.jellyBoplAirClips?.rocket){
  b.rocketPhase='enter';b.rocketClock=0;setRocketClip(b,'enter');
  // SparkShot.OnEnterAbility preserves the airborne velocity channels.
  ensureMotion(b);b.rocketEnterGrounded=b.grounded;syncMotion(b)
 }
 // SparkShot.OldUpdate: request the idle clip and call Finish afterward.
 // Button release is not a collision or an explosion event.
 if(b.rocketPhase==='return'){
  b.rocketClock+=dt;b.rocketClipClock+=dt;
  if(b.rocketClock+1e-9>=6/60)finishRocket(b,false);
  return
 }
 // SparkShot.OldUpdate skips state 0 (the initial enter animation).
 if(b.rocketPhase==='fly'&&!held){
  detachRocketVisual(b);b.rocketPhase='return';b.rocketClock=0;setRocketClip(b,'idle');return
 }
 if(b.rocketPhase==='enter'){
  b.rocketClock+=dt;b.rocketClipClock+=dt;
  if(b.rocketClock+1e-9>=ROCKET_TIMING.enterTicks/60){b.rocketPhase='fly';b.rocketClock=0;setRocketClip(b,'enterToIdle');b.rocket={x:b.x,y:b.y-b.r*2.4,r:b.r,seat:b.seat,dx:0,dy:-1,goalX:0,goalY:-1,spriteAngle:0,age:0,turn:0,visualClip:'left',visualFrame:0,visualClock:0}}
 }else if(b.rocketPhase==='fly'){
  b.rocketClock+=dt;
  const result=stepRocketObject(b.rocket,dt,input,map,w,h,ground);
  if(result!=='visible'){finishRocket(b,result==='scene');return}
  stepRocketAnimation(b,dt,b.rocket.turn)
 }
}
// Original visual-only MineExplosion animation, object 2086.
// The sprite's first appearance emits one cartoon round event; subsequent
// animation frames are visual only. Scale is a web presentation choice.
function spawnRocketSceneEffect(p,r){rocketEffects.push({x:p.x,y:p.y,age:0,size:r*15,pendingRound:true})}
function resolveRocketRoundEvents(){
 for(const e of rocketEffects){if(!e.pendingRound)continue;e.pendingRound=false;
  for(const b of bodies){if(!b.eliminated&&Math.hypot(b.x-e.x,b.y-e.y)<=e.size/2+b.r)eliminateRoundPlayer(b,false,'rocket')}
 }
}
function sceneShakeOffset(effects,reduced){
 if(reduced)return {x:0,y:0};
 let x=0,y=0;for(const e of effects){const t=e.age/.23;if(t>=1||t<0)continue;const a=4*(1-t)*(1-t);x+=Math.sin(t*38)*a;y+=Math.sin(t*47+1)*a*.7}
 return {x:Math.max(-5,Math.min(5,x)),y:Math.max(-4,Math.min(4,y))}
}
const ROCKET_FX_TICKS=Object.freeze([2,2,6,6,6,6,6,6,6,6,6,6,6,6,6]);
const ROCKET_FX_DURATION=ROCKET_FX_TICKS.reduce((a,b)=>a+b,0);
function rocketFxFrame(age){
 let tick=Math.floor(age*60+1e-7);
 for(let i=0;i<ROCKET_FX_TICKS.length;i++){if(tick<ROCKET_FX_TICKS[i])return i;tick-=ROCKET_FX_TICKS[i]}
 return -1
}
function drawRocketEffects(){
 const atlas=window.jellyBoplAirClips?.rocketFx;if(!atlas)return;
 for(const p of rocketEffects){const frame=rocketFxFrame(p.age);if(frame<0)continue;
 const size=p.size;ctx.drawImage(atlas,(frame%5)*409,Math.floor(frame/5)*399,409,399,p.x-size/2,p.y-size*399/409/2,size,size*399/409)}
}
// Character lifecycle: UpdateSim exits on a new landing or loss of its
// attached platform. The detached presentation has its own lifetime.
function reconcileRocketCharacter(b,wasGrounded){
 if(!rocketActive(b))return false;
 if(wasGrounded===b.grounded)return false;
 detachRocketVisual(b);finishRocket(b,false);return true
}
function drawRocketCast(b){
 if(!rocketActive(b))return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'rocketCast');if(!atlas)return false;
 const frame=rocketCastFrame(b),scale=mapGeometry?mapGeometry.scale/60:b.r*2.35/130,fw=236,fh=226;
 ctx.save();const v=visualPosition(b);ctx.translate(v.x,v.y);if(mapGeometry&&b.grounded)ctx.rotate(Math.atan2(b.nx,-b.ny));ctx.translate(0,b.r);if(b.facing<0)ctx.scale(-1,1);ctx.drawImage(atlas,(frame%4)*fw,Math.floor(frame/4)*fh,fw,fh,-fw*scale/2,-fh*scale,fw*scale,fh*scale);ctx.restore();return true
}
function drawRocketObjects(){
 for(const b of [...bodies,...releasedRockets.map(p=>({rocket:p,seat:p.seat,color:p.color,r:p.r}))]){const p=b.rocket;if(!p)continue;const atlas=window.jellyPlayerAtlas?.(b.seat,'rocket');if(!atlas)continue;
 const frame=arcadeRocketFrame(p),scale=mapGeometry?mapGeometry.scale/60:b.r*2.35/130,fw=150,fh=123;
 ctx.save();const v=visualPosition(p);ctx.translate(v.x,v.y);ctx.rotate(visualSpriteAngle(p));const flame=window.jellyBoplAirClips?.rocketFlame;
 if(flame){const k=Math.floor(p.age*18)%11,stretch=p.releaseAge===undefined?.7:1.15+.5*Math.min(1,p.releaseAge/.14),ww=236*scale*.7,hh=230*scale*stretch;ctx.save();ctx.translate(0,fh*scale*.39);ctx.rotate(Math.PI);ctx.drawImage(flame,(k%4)*236,Math.floor(k/4)*230,236,230,-ww/2,-hh,ww,hh);ctx.restore()}
 ctx.drawImage(atlas,(frame%3)*fw,Math.floor(frame/3)*fh,fw,fh,-fw*scale/2,-fh*scale/2,fw*scale,fh*scale);
 ctx.restore()}
}
function updateBow(b,input,held,dt,pointer=null){
 b.bowCooldown=Math.max(0,(b.bowCooldown||0)-dt);
 if(!b.bowEquipped||!window.jellyBoplAirClips?.bow){b.bowHeld=held;return}
 const pressed=held&&!b.bowHeld,released=!held&&b.bowHeld;b.bowHeld=held;
 if(pressed&&b.bowPhase==='idle'&&!b.bowCooldown&&!rocketActive(b)){b.bowPhase='draw';b.bowClock=0;b.bowPendingRelease=false;b.bowLockedCharge=0;b.bowAim=b.facing<0?Math.PI:0;beginBowMotion(b)}
 if(b.bowPhase==='draw'){
  const x=Number(!!input.right)-Number(!!input.left),y=Number(!!input.down)-Number(!!input.up);
  if(pointer){const dx=pointer.x-b.x,dy=pointer.y-b.y;if(Math.hypot(dx,dy)>1)b.bowAim=Math.atan2(dy,dx)}else if(x||y)b.bowAim=Math.atan2(y,x);
  b.bowClock+=dt;
  if(released&&!b.bowPendingRelease){b.bowPendingRelease=true;b.bowLockedCharge=b.bowClock}
  if(b.bowPendingRelease&&b.bowClock>=BOW_TIMING.minDraw){b.bowPendingRelease=false;const a=b.bowAim,u=mapGeometry?.scale||b.r/.76,gameSpeed=bowGameSpeed(b.bowLockedCharge);bowShots.push({seat:b.seat,x:b.x+Math.cos(a)*b.r*2.6,y:b.y+Math.sin(a)*b.r*2.6,a,age:0,u,vx:Math.cos(a)*gameSpeed*u+(b.vx||0),vy:Math.sin(a)*gameSpeed*u+(b.vy||0),stuck:null});const own=bowShots.filter(p=>p.seat===b.seat);if(own.length>20)bowShots.splice(bowShots.indexOf(own[0]),1);b.bowReleaseGround=b.grounded;b.bowPhase='release';b.bowClock=0;b.bowCooldown=BOW_TIMING.cooldown}
 }else if(b.bowPhase==='release'){b.bowClock+=dt;if(b.bowClock>=(b.bowReleaseGround?BOW_TIMING.groundRelease:BOW_TIMING.release)){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false}}
}
// Virtual arrow behavior adapted from Arrow.UpdateSim, Arrow.OnCollide and
// Arrow.RepositionOnParent in the supplied Unity assembly. The projectile
// follows the arena's arcade gravity; exact fixed-point integration is not ported.
function advanceArrow(p,dt,map,worldWidth,ground){
 if(p.stuck){
  const platform=map?.platforms.find(v=>v.id===p.stuck.id);
  if(platform){const c=Math.cos(platform.angle),s=Math.sin(platform.angle);p.x=platform.x+p.stuck.x*c-p.stuck.y*s;p.y=platform.y+p.stuck.x*s+p.stuck.y*c;p.a=platform.angle+p.stuck.angle}
  return 'stuck'
 }
 p.age+=dt;
 // Game-world units only; gravity uses Jelly's existing simulation convention.
 p.vy+=BOPL_PHYSICS.gravityPerTick*BOPL_PHYSICS.ticks*p.u*dt;
 if(Math.hypot(p.vx,p.vy)>.001)p.a=Math.atan2(p.vy,p.vx);
 const ox=p.x,oy=p.y,dx=p.vx*dt,dy=p.vy*dt;
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,p.u*.2)));
 for(let j=1;j<=steps;j++){
  p.x=ox+dx*j/steps;p.y=oy+dy*j/steps;
  const platform=map?.platforms.find(v=>nearestSurface(v,0,p.x,p.y).gap<=0);
  if(platform){
   const contact=nearestSurface(platform,0,p.x,p.y);
   p.x=contact.x;p.y=contact.y;
   const c=Math.cos(platform.angle),s=Math.sin(platform.angle),x=p.x-platform.x,y=p.y-platform.y;
   p.stuck={id:platform.id,x:x*c+y*s,y:-x*s+y*c,angle:p.a-platform.angle};
   p.vx=p.vy=0;return 'stuck'
  }
  if(!map&&p.y>=ground){p.y=ground;p.stuck={id:null};p.vx=p.vy=0;return 'stuck'}
  if(p.x<-p.u*5||p.x>worldWidth+p.u*5||p.y<-p.u*5||p.y>(map?.water??ground)+p.u*2)return 'outside';
  const hit=bodies.find(b=>!b.eliminated&&b.seat!==p.seat&&Math.hypot(b.x-p.x,b.y-p.y)<b.r*1.25);
  if(hit)return hit
 }
 return 'flying'
}
function updateBowShots(dt){
 for(let i=bowShots.length-1;i>=0;i--){
  const p=bowShots[i],result=advanceArrow(p,dt,mapGeometry,width,floor());
  if(result==='flying'||result==='stuck')continue;
  if(result!=='outside'){
   const hit=result;bowBursts.push({x:hit.x,y:hit.y,color:hit.color,age:0,r:hit.r});
   eliminateRoundPlayer(hit,false,'arrow');
   hit.bowPhase='idle';if(rocketActive(hit))finishRocket(hit)
  }
  bowShots.splice(i,1)
 }
 for(const p of bowBursts)p.age+=dt;bowBursts=bowBursts.filter(p=>p.age<.28)
}
function drawBow(b){
 if(b.bowPhase==='idle')return false;const atlas=window.jellyPlayerAtlas?.(b.seat,'bow');if(!atlas)return false;
 const frame=b.bowPhase==='draw'?bowSpriteFrame(b.bowClock):bowReleaseFrame(b.bowClock,b.bowReleaseGround);
 const scale=mapGeometry?mapGeometry.scale/60:b.r*2.35/130,fw=470,fh=507;
 ctx.save();const v=visualPosition(b);ctx.translate(v.x,v.y);ctx.rotate(b.bowAim+Math.PI/2);ctx.drawImage(atlas,frame%6*fw,Math.floor(frame/6)*fh,fw,fh,-fw*scale/2,-fh*scale/2,fw*scale,fh*scale);ctx.restore();return true
}
function drawBowShots(){
 for(const p of bowShots){const atlas=window.jellyPlayerAtlas?.(p.seat,'bow');if(!atlas)continue;const scale=p.u/60;ctx.save();const v=visualPosition(p);ctx.translate(v.x,v.y);ctx.rotate(p.a+Math.PI/2);ctx.drawImage(atlas,5*470,2*507,470,507,-235*scale,-253.5*scale,470*scale,507*scale);ctx.restore()}
 for(const p of bowBursts){const t=p.age/.28;ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle=p.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(1+t*2),0,Math.PI*2);ctx.stroke();ctx.restore()}
}
// Screen-space loadout indicators stay upright on every surface.
// Empty slots are visible as muted rings; an equipped icon greys out while busy.
const abilityHudImages=new Map();
function getHudImage(id){
 if(id===null)return null;
 if(!abilityHudImages.has(id)){const img=new Image();img.src='./assets/menu/ability-'+id+'.png';abilityHudImages.set(id,img)}
 return abilityHudImages.get(id)
}
function drawAbilityHud(b){
 const slots=b.loadout||[null,null,null],radius=Math.max(8,Math.min(14,b.r*.94)),gap=radius*2.35;
 const v=visualPosition(b),cx=Math.max(gap+radius+2,Math.min(width-gap-radius-2,v.x)),cy=Math.max(radius+8,v.y-b.r*2.7-radius);
 for(let i=0;i<3;i++){
  const id=slots[i],img=getHudImage(id),x=cx+(i-1)*gap,y=cy+(i===1?-radius*.62:0),busy=id===16?(b.bowCooldown>0||b.bowPhase!=='idle'):id===24?(b.rocketCooldown>0||rocketActive(b)):false;
  ctx.save();ctx.globalAlpha=id===null?.35:busy?.63:1;ctx.fillStyle=busy?'#6d7681':(b.team?.color||b.color);ctx.strokeStyle='#263846';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(img?.complete&&img.naturalWidth){if(busy)ctx.filter='grayscale(1)';ctx.drawImage(img,x-radius*1.15,y-radius*1.15,radius*2.3,radius*2.3);ctx.filter='none'}
  if(id===16&&b.bowPhase==='draw'){ctx.strokeStyle='#f5ff91';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,-Math.PI/2,-Math.PI/2+Math.PI*2*bowCharge(b.bowPendingRelease?b.bowLockedCharge:b.bowClock));ctx.stroke()}
  const recharge=id===24?b.rocketCooldown:b.bowCooldown,total=id===24?ROCKET_TIMING.cooldown:BOW_TIMING.cooldown;
  if(busy&&recharge>0){ctx.strokeStyle='#effaff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-Math.min(1,recharge/total)));ctx.stroke()}
  ctx.restore()
 }
}
function draw(time){ctx.clearRect(0,0,width,height);ctx.fillStyle='#25213a';ctx.fillRect(0,0,width,height);const mobile=width<650,play=screen==='arena',t=prefs.reduce?0:time*.001;ctx.save();ctx.globalAlpha=.28;for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(width*.8,height*.48,Math.max(width,height)*(.13+i*.09),0,Math.PI*2);ctx.strokeStyle=i%2?'#8d74bc':'#6e5b9c';ctx.lineWidth=1;ctx.stroke()}ctx.restore();if(play){const f=floor(),shake=sceneShakeOffset(rocketEffects,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches);ctx.save();ctx.translate(shake.x,shake.y);if(mapGeometry)drawIsland(mapGeometry,time);else{ctx.fillStyle='#3e2e58';ctx.fillRect(0,f,width,height-f);ctx.fillStyle='#c7afea';ctx.fillRect(0,f,width,5)}for(const b of bodies)if(!b.eliminated)drawTrail(b,f);for(const b of bodies){if(b.eliminated)continue;const visual=visualPosition(b);if(drawRocketCast(b)||drawBow(b))continue;const source=window.jellyLocalBoplAtlas||null;if(source!==b.spriteSource||(!b.spriteAtlas&&source)){b.spriteSource=source;b.spriteAtlas=window.jellyPlayerAtlas?.(b.seat)||null}const reduced=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;let clip=animationFrame(b,reduced),atlas=clip.name==='idle'?b.spriteAtlas:window.jellyPlayerAtlas?.(b.seat,clip.name);if(!atlas&&clip.name==='fall'){clip={name:'air',fw:230,fh:320,cols:5,frame:16,anchor:234};atlas=window.jellyPlayerAtlas?.(b.seat,'air')}if(!atlas){clip=animationFrame({...b,animState:'idle'},reduced);atlas=b.spriteAtlas}if(atlas){const {fw,fh,cols,frame,anchor}=clip,scale=mapGeometry?mapGeometry.scale/(clip.name==='run'?55:60):b.r*2.35/130,dw=fw*scale,dh=fh*scale,contact=b.grounded?spriteContact(atlas,clip):anchor;ctx.save();ctx.translate(visual.x,visual.y);if(mapGeometry&&b.grounded)ctx.rotate(Math.atan2(b.nx,-b.ny));ctx.translate(0,b.r+(b.grounded?Math.min(1.5,scale*5):0));if(b.facing<0)ctx.scale(-1,1);ctx.drawImage(atlas,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,-dw/2,-contact*scale,dw,dh);ctx.restore()}else blob(visual.x,visual.y,b.r,b.color,1+Math.min(.1,Math.abs(b.vy)/4000))}drawBowShots();drawRocketObjects();drawRocketEffects();if(mapGeometry)drawReflectiveWater(mapGeometry,time);drawRoundEffects();ctx.restore();for(const b of bodies)if(!b.eliminated)drawAbilityHud(b);drawRoundResult(time);return}const x=mobile?width*.86:width*.76,y=mobile?height*.79:height*.62,r=mobile?width*.14:Math.min(width*.115,height*.22);ctx.globalAlpha=mobile?.45:1;ctx.fillStyle='#1d172a';ctx.beginPath();ctx.ellipse(x-r*.45,y+r*.8,r*2,r*.23,0,0,Math.PI*2);ctx.fill();blob(x-r*.9,y+Math.sin(t*1.4)*r*.05,r,'#bd9bfa',1+Math.sin(t*1.6)*.04);blob(x+r*.45,y+r*.2+Math.sin(t*1.8+2)*r*.06,r*.86,'#f8cd89',1+Math.sin(t*1.2+1)*.05);ctx.globalAlpha=1}
function animationFrame(body,reduced=false){
 const t=reduced?0:Math.max(0,body.animClock);
 switch(body.animState){
 case 'run':return {name:'run',fw:292,fh:128,cols:3,frame:Math.floor(t*14)%7,anchor:126};
 case 'jump':return {name:'air',fw:230,fh:320,cols:5,frame:Math.min(8,Math.floor(t*20)),anchor:234};
 case 'fall':{const i=Math.floor(t*20);return i<8?{name:'air',fw:230,fh:320,cols:5,frame:9+i,anchor:234}:{name:'fall',fw:230,fh:320,cols:4,frame:Math.floor((t-.4)*16)%11,anchor:234}}
 case 'land':return {name:'land',fw:377,fh:132,cols:3,frame:Math.min(5,Math.floor(t*24)),anchor:127};
 default:return {name:'idle',fw:189,fh:130,cols:4,frame:Math.floor(t*12)%12,anchor:128};
 }
}
function advanceAnimation(body,dt,wasGrounded){
 const surfaceMotion=body.grounded&&body.platformId!==null?body.surfaceSpeed:body.vx;if(Math.abs(surfaceMotion)>8)body.facing=surfaceMotion<0?-1:1;
 let next;
 if(!body.grounded)next=body.vy<0?'jump':'fall';
 else if(!wasGrounded)next='land';
 else if(body.animState==='land'&&body.animClock+dt<6/24)next='land';
 else next=Math.abs(surfaceMotion)>18?'run':'idle';
 if(next!==body.animState){body.animState=next;body.animClock=0}else body.animClock+=dt;
}
function simulateArena(dt,gamepads){if(roundEnding?.shown)return;for(const p of rocketEffects)p.age+=dt;rocketEffects=rocketEffects.filter(p=>rocketFxFrame(p.age)>=0);captureVisuals();const f=floor();stepReleasedRocketVisuals(dt,width,height,mapGeometry,f);bodies.forEach((b,i)=>{if(b.eliminated)return;const id=deviceSeats[i],keyboard=id==='keyboard',touch=id?.startsWith('touch:'),secondary=touch&&id==='touch:1',local=keyboard||touch,pressed=code=>local&&keys.has(code),p=padInput(gamepads[i]),jump=pressed(secondary?'Enter':'Space')||p.jump||(!mapGeometry&&pressed(secondary?'ArrowUp':'KeyW'));const wasGrounded=b.grounded;const input={left:pressed(secondary?'ArrowLeft':'KeyA')||p.left,right:pressed(secondary?'ArrowRight':'KeyD')||p.right,up:pressed(secondary?'ArrowUp':'KeyW')||p.up,down:pressed(secondary?'ArrowDown':'KeyS')||p.down,jump:jump&&!jumpPrev[i]};const first=keyboard&&(mouseAbilityHeld||mouseAbilityTap);
 const localSlots=[pressed(secondary?'KeyP':'KeyQ')||first,pressed(secondary?'KeyO':'KeyE'),pressed(secondary?'KeyL':'KeyR')];
 const slotButtons=localSlots.map((v,j)=>v||!!p.slots?.[j]);
 const pointer=gamepads[i]?(p.direction?{x:b.x+p.direction.x*100,y:b.y+p.direction.y*100}:null):keyboard?mouseAim:null;
 // Input reference for the virtual ability is independent of the character's movement.
 const rocketDirection=p.direction||null;
 updateRocket(b,hasActiveSlot(b.loadout,slotButtons,24),{...input,rocketDirection},dt,mapGeometry,width,height,f);
 const locked=rocketActive(b);
 // Block local locomotion and competing ability input while the cast owns controls.
 // External forces and ordinary gravity remain separate from player input.
 if(locked){ensureMotion(b);b.selfVx=0;b.selfVy=0;b.surfaceInputKey='';b.surfaceDirection=0;syncMotion(b)}
 updateBow(b,locked?{}:input,!locked&&hasActiveSlot(b.loadout,slotButtons,16),dt,locked?null:pointer);
 const movement=locked?{}:input;
 const respawned=mapGeometry?stepIsland(b,movement,dt,mapGeometry,width):(stepTraining(b,movement,dt,width,f),false);if(!respawned){reconcileRocketCharacter(b,wasGrounded);finishBowMovementOnLanding(b,wasGrounded);advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)}else{b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false;if(rocketActive(b))finishRocket(b)}jumpPrev[i]=!!jump});mouseAbilityTap=false;updateBowShots(dt);resolveRocketRoundEvents();updateRoundPresentation(dt);}
function loop(now){const elapsed=(now-last)/1000;last=now;const gamepads=pads(),joinedNow=pollJoinInputs();if(screen==='arena'){if(!arenaPadBack(gamepads))simAccumulator=consumeSimulationTime(simAccumulator,elapsed,dt=>simulateArena(dt,gamepads))}else{simAccumulator=0;for(const p of connectedPads){if(!joinedNow.has(p.index))menuPad(p);if(screen==='arena')break}}visualAlpha=screen==='arena'&&!prefs.reduce&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,simAccumulator/SIM_DT):1;draw(now);requestAnimationFrame(loop)}apply();avatars();requestAnimationFrame(loop);