import {playCue,prepareCues} from './sounds.js';
import {ABILITIES,allowedAbility} from './roster.js';
import {sceneRay,resizeHit,tangible,timeFactor,emit,segmentDistance} from './interactions.js';
import {createActions,worldStep,resolveBeams,magneticReaction,playerAction,aiming,frozen,readActionState,deflectDeath,ignite,holdTimeCaster} from './actions.js?v=time-stop-3';
import {loadCastArt,drawActions,specialSprite,drawEntry,celebrate,drawFootwork,drawStone,drawTemporal,drawTemporalAura,drawTemporalClock,temporalProtected,drawJet} from './action-art.js?v=time-stop-4';
import {nextArena,findArena,buildArena,spawnContact,bindArenas,terrain,sceneSky} from './arenas.js';
import {roundedSurface,roundedNearest,rectPerimeter} from './rounded-rect.js?v=1';
import {PLATFORM_FORM,PLATFORM_CURVES,curveValue,platformFrame,resizeDimensions,aimDirection,slerpAngle,platformActive,platformHurtboxOff,nextPlatformState,resizeWithCursor,ejectionPosition,beginRemoval,tickRemoval} from './platform-transform.js?v=1';
import {sweepSurfaceTravel,gapPush} from './gap-motion.js?v=2';
import {capsuleLineInterval,crushPair,snapshotCrushPlatforms,advanceCrush} from './crush.js?v=3';
import {alignInput,airVelocity,launchSpeed,groundSpeed,travelStep,attenuate} from './fixed-motion.js';
import {slimeContacts,resizeSlime} from './slime-contact.js';
import {releaseLine,lineSnapshot,resetLineAfterDash} from './rope-motion.js';
import {surfaceData} from './surface-data.js';
import {practiceSeat,practiceRespawnReady,practiceInput} from './practice.js?v=1';
import {SPIKE,SPIKE_ART,spikeFrame,spikeAnchor,spikePose,replaceSpike,spikeSweptTouches,resolveSpikeContacts,validSpike} from './spike.js?v=4';
import {COLORS,DEFAULTS,settings,nextColor} from './logic.js';
import {OnlineRoom,cleanLobby,cleanInput,normalizeCode,validCode} from './online.js?v=14';
import {ATOM,makeAtomMarker,atomMarkerFor,atomSwapPlan,validAtomMarker} from './atom.js?v=1';
import {resolveRoundLoadout} from './random-ability.js?v=2';
import {MAGNET,magnetActive,magnetChanneling,magnetPulling,magnetTip,magnetBand,magnetPickup,magnetFollow,magnetCurve,magnetFrame,MAGNET_SPRITES} from './magnet.js?v=3';
import {beginAbilityTick,abilityHeld,chargeAbilitySlot,slotAbilityBusy} from './ability-slots.js?v=7';
import {rayCapsule,GROWTH,GROWTH_KEYS,growthMultiplier,reserveGrowth,growTick,growthFrame,advanceGrowthCast,growthAimMotion,GROWTH_FLARE_FRAMES,growthFlareFrame} from './growth-ray.js?v=7';
import {createTouchControls} from './touch-controls.js?v=2';
import {ACTIONS,BINDING_STORAGE,SECONDARY_BINDINGS,defaultBindings,normalizeBindings,changeBinding,bindingLabel,KeyboardMouseState,readKeyboardActions,usesBinding} from './keyboard-mouse.js?v=1';
import {preparePlatform,advancePlatforms,platformVelocityAt,platformContactImpulse,nudgeIslandForEffect,transportPoint,platformSnapshot,applyPlatformSnapshot,mapEntering,PLATFORM_RULES,PLATFORM_CARRY,carryPlatform,setPlatformSize} from './platform-physics.js?v=9';
import {HOLE,holePlacementBlocked,makeHole,growHole,advanceHole,holePull,mergeHoles,activePlatforms,castFrame,playerHoleDelta,platformHoleAcceleration,arenaPlatformPull,arenaPlayerDelta,arenaHoleField} from './black-hole.js?v=9';
import {renderHoleLens} from './black-hole-visual.js?v=5';
let onlineActive=false,onlinePending=false,onlineAttempt=0,remoteInput={},remoteInputAt=0,remoteJump=false,remoteSlots=[false,false,false],lastNetworkAt=0,lastLobbyAt=0,guestSnapshotAt=0,guestRound=0,guestLobbyKey='',onlineMap='level6',onlineStarting=false,onlinePhase=0,guestPhase=-1,networkInputKey='',lastInputSend=0,networkPing=null,predictionInput={};
const onlineRoom=new OnlineRoom({connected:onlineConnected,message:onlineMessage,lost:onlineLost,status:onlineStatus,interrupted:onlineInterrupted,ping:onlinePing});
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d'),keyboardInput=new KeyboardMouseState(),choices=[0,1];let keyboardBindings=defaultBindings();try{keyboardBindings=normalizeBindings(JSON.parse(localStorage.getItem(BINDING_STORAGE)))}catch{}let screen='home',prefs;try{prefs=settings(JSON.parse(localStorage.getItem('vimo:jelly:settings')))}catch{prefs={...DEFAULTS}}let width=innerWidth,height=innerHeight,bodies=[],last=performance.now(),audio=null,jumpPrev=[false,false];let spikes=[];let bowShots=[],bowBursts=[],rocketEffects=[],releasedRockets=[],blackHoles=[],growthJobs=[],growthBeams=[],atomMarkers=[],atomEffects=[];let mouseAim=null;const SIM_DT=1/60;let simAccumulator=0;
// Visual interpolation only. Physics and inputs retain the fixed 60 Hz step.
// This is a web rendering technique, not a port of Unity SyncTransform.
let previousVisuals=new WeakMap(),visualAlpha=1;
function visualSnapshot(entity){previousVisuals.set(entity,{x:entity.x,y:entity.y,epoch:entity.visualEpoch||0,spriteAngle:entity.spriteAngle,platformId:entity.platformId,surfaceU:entity.surfaceU,grounded:entity.grounded})}
function resetVisual(entity){entity.visualEpoch=(entity.visualEpoch||0)+1;previousVisuals.delete(entity)}
function captureVisuals(){
 for(const b of bodies){visualSnapshot(b);if(b.rocket)visualSnapshot(b.rocket)}
 for(const p of bowShots)visualSnapshot(p);for(const p of releasedRockets)visualSnapshot(p)
}
function visualPosition(entity,alpha=visualAlpha){
 const p=previousVisuals.get(entity);
 if(onlineActive&&onlineRoom.role==='guest'&&onlineRoom.connected&&screen==='arena'&&bodies.includes(entity)&&!entity.eliminated&&!entity.dash){
  const h=Math.min(.075,Math.max(0,performance.now()-guestSnapshotAt)/1000),vx=entity.vx||0,vy=entity.vy||0;
  let x=entity.x+vx*h,y=entity.y+vy*h;
  if(entity.seat===1&&entity.bowPhase==='idle'&&!rocketActive(entity)&&!mapGeometry){const axis=predictionInput.move?.x??(Number(!!predictionInput.right)-Number(!!predictionInput.left)),lead=Math.min(.065,Math.max(.025,(networkPing||60)/2000));x=entity.x+axis*245*lead+vx*h*.4}
  x=Math.max(entity.r,Math.min(width-entity.r,x));
  if(entity.action||entity.blink||actionState.stop)return {x:entity.x,y:entity.y};if(!mapGeometry)y=Math.min(floor()-entity.r,y);
  else if(entity.grounded){const platform=activePlatforms(mapGeometry).find(v=>v.id===entity.platformId);if(platform){const q=surfaceAt(platform,entity.r,entity.surfaceU+(entity.surfaceSpeed||0)*h);x=q.x;y=q.y}}
  else if(activePlatforms(mapGeometry).some(v=>nearestSurface(v,entity.r,x,y).gap<0)){x=entity.x;y=entity.y}
  return {x,y}
 }
 if(!p||p.epoch!==(entity.visualEpoch||0)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return {x:entity.x,y:entity.y};
 const t=Math.max(0,Math.min(1,alpha));
 if(mapGeometry&&entity.grounded&&!entity.dash){const island=activePlatforms(mapGeometry).find(v=>v.id===entity.platformId);if(island){let u=entity.surfaceU;if(p.grounded&&p.platformId===entity.platformId&&Number.isFinite(p.surfaceU)){const total=rectPerimeter(island,entity.r),delta=((u-p.surfaceU+total*1.5)%total)-total*.5;u=p.surfaceU+delta*t}const q=surfaceAt(island,entity.r,u);return {x:q.x,y:q.y}}}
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
 keyboardInput.clear();mouseAim=null;
 for(const b of bodies){if(b.bowPhase==='draw'){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false;b.bowLockedCharge=0}if(rocketActive(b))finishRocket(b);finishCarry(b);finishSpike(b);if(platformActive(b))b.formReleased=true;b.holeClock=-1;b.growthPhase='idle'}
}
// MouseEvent, rather than pointerdown/up: Pointer Events only signal the first
// pressed and last released mouse button, so chords need individual mouse events.
const arenaMouseTarget=e=>screen==='arena'&&!roundEnding?.shown&&(!onlineActive||onlineRoom.connected)&&deviceSeats.includes('keyboard')&&!e.target.closest?.('button,a,input,select,textarea,dialog,[role="button"]');
addEventListener('mousedown',e=>{
 const code='Mouse'+e.button;
 if(!arenaMouseTarget(e)||!usesBinding(keyboardBindings,code))return;
 mouseAim=canvasPointer(e.clientX,e.clientY,canvas.getBoundingClientRect(),width,height);
 keyboardInput.press(code);e.preventDefault()
});
addEventListener('mouseup',e=>{
 const code='Mouse'+e.button,held=keyboardInput.held.has(code);keyboardInput.release(code);
 if(held&&screen==='arena'){mouseAim=canvasPointer(e.clientX,e.clientY,canvas.getBoundingClientRect(),width,height);e.preventDefault()}
});
for(const event of ['contextmenu','auxclick'])addEventListener(event,e=>{if(arenaMouseTarget(e)&&usesBinding(keyboardBindings,'Mouse'+(event==='contextmenu'?2:e.button)))e.preventDefault()});
addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')cancelMouseAbility()});
addEventListener('blur',cancelMouseAbility);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMouseAbility()});
// PlayerPhysics on GameObject Player, sharedassets0.assets object 2185.
// Fixed-point values decoded as signed Q32.32. Time conversion assumes 60 simulation ticks/sec.
const BOPL_PHYSICS=Object.freeze({maxSpeed:19,accel:180,radius:.76,gravityModifier:1,ticks:60});
let selectedMap='level6',mapGeometry=null;
const refreshMap=bindArenas(id=>{setOnlineMap(id);sendOnlineLobby(true)},()=>!onlineActive||onlineRoom.role==='host');
function makeMap(w,h){return buildArena(selectedMap,w,h)}
// Upper boundary of a capsule: end caps plus the upper parallel edge.
function platformTop(p,x){
 if(p.halfY>0){const q=capsuleLineInterval(p,{x,y:0},0,1);return q?q[0]:Infinity}
 let top=Infinity;
 for(const [cx,cy] of [[p.ax,p.ay],[p.bx,p.by]]){const dx=x-cx;if(Math.abs(dx)<=p.rad)top=Math.min(top,cy-Math.sqrt(Math.max(0,p.rad*p.rad-dx*dx)))}
 const dx=p.bx-p.ax,dy=p.by-p.ay,len=Math.hypot(dx,dy);
 if(len>1e-6){for(const sign of [-1,1]){const nx=-dy/len*p.rad*sign,ny=dx/len*p.rad*sign;if(Math.abs(dx)>1e-6){const t=(x-p.ax-nx)/dx;if(t>=0&&t<=1)top=Math.min(top,p.ay+ny+t*dy)}}}
 return top;
}
// Travel around the full expanded capsule perimeter. Surface normal supplies
// character orientation and jump direction; gravity is applied only in the air.
function surfaceAt(p,r,u){
 if(p.halfY>0)return roundedSurface(p,r,u);
 const R=p.rad+r,L=p.half*2,A=Math.PI*R,total=2*L+2*A;
 u=((u%total)+total)%total;let x,y,nx,ny;
 if(u<L){x=-p.half+u;y=-R;nx=0;ny=-1}
 else if(u<L+A){const a=-Math.PI/2+(u-L)/R;nx=Math.cos(a);ny=Math.sin(a);x=p.half+R*nx;y=R*ny}
 else if(u<2*L+A){x=p.half-(u-L-A);y=R;nx=0;ny=1}
 else{const a=Math.PI/2+(u-2*L-A)/R;nx=Math.cos(a);ny=Math.sin(a);x=-p.half+R*nx;y=R*ny}
 const c=Math.cos(p.angle),d=Math.sin(p.angle);return {x:p.x+x*c-y*d,y:p.y+x*d+y*c,nx:nx*c-ny*d,ny:nx*d+ny*c,u}
}
function nearestSurface(p,r,x,y){
 if(p.halfY>0)return roundedNearest(p,r,x,y);
 const c=Math.cos(p.angle),d=Math.sin(p.angle),dx=x-p.x,dy=y-p.y,lx=dx*c+dy*d,ly=-dx*d+dy*c,R=p.rad+r,L=p.half*2,A=Math.PI*R;
 const cx=Math.max(-p.half,Math.min(p.half,lx)),vx=lx-cx,vy=ly,dist=Math.hypot(vx,vy);let u;
 if(lx>=p.half){const a=Math.atan2(vy,vx);u=L+(a+Math.PI/2)*R}
 else if(lx<=-p.half){let a=Math.atan2(vy,vx);if(a<Math.PI/2)a+=2*Math.PI;u=2*L+A+(a-Math.PI/2)*R}
 else u=ly<0?lx+p.half:L+A+p.half-lx;
 return {...surfaceAt(p,r,u),gap:dist-R}
}
function attachSurface(b,p,q){b.x=q.x;b.y=q.y;b.nx=q.nx;b.ny=q.ny;b.surfaceU=q.u;b.platformId=p.id;b.grounded=true}
function resetOnIsland(b,map){resetVisual(b);const loc=spawnContact(map,b.seat,b.r);
 const p=map.platforms[loc?.id??0];attachSurface(b,p,surfaceAt(p,b.r,loc?.u??p.half));clearMotion(b);b.surfaceSpeed=0;b.detachId=null;b.detachTime=0;b.surfaceInputKey='';b.surfaceDirection=0;b.animState='idle';b.animClock=0;b.trailX=null;b.trailPlatform=null;b.trailPos=null}
// Resolve screen direction onto the tangent on press/change, then keep the
// same perimeter direction through a corner, including a perpendicular tangent.
function surfaceInput(b,input,nx,ny){
 const x=input.move?.x??(Number(!!input.right)-Number(!!input.left));
 const y=input.move?.y??(Number(!!input.down)-Number(!!input.up));
 if(Math.hypot(x,y)<.01){b.surfaceInputKey='';b.surfaceDirection=0;return 0}
 const key=Math.round(Math.atan2(y,x)*8/Math.PI);
 if(b.surfaceInputKey!==key||!b.surfaceDirection){
  b.surfaceDirection=alignInput(x,y,nx,ny);b.surfaceInputKey=key
 }
 return b.surfaceDirection
}
function approach(v,target,amount){return v+Math.max(-amount,Math.min(amount,target-v))}
// Separate actor input from physical impulses. Only the former gets
// AddGravityFactor. External velocity decays after the displacement.
const BOW_MOTION=Object.freeze({entryMomentum:.1,gravityModifier:.03,maxSlowMoSpeed:9,airControlBlend:.5});
function ensureMotion(b){if(!Number.isFinite(b.selfVx)){b.selfVx=b.vx||0;b.selfVy=0;b.externalVx=0;b.externalVy=b.vy||0}}
function syncMotion(b){b.vx=b.selfVx+b.externalVx;b.vy=b.selfVy+b.externalVy}
function clearMotion(b){b.selfVx=b.selfVy=b.externalVx=b.externalVy=0;syncMotion(b)}
function setSurfaceMotion(b,q,own,external=0){b.selfVx=-q.ny*own;b.selfVy=q.nx*own;b.externalVx=-q.ny*external;b.externalVy=q.nx*external;b.surfaceSpeed=own+external;syncMotion(b)}
function aimMotionPhase(b){if(aiming(b))return 'draw';if(magnetChanneling(b))return 'magnet';return growthAimMotion(b)!=='idle'?growthAimMotion(b):b.bowPhase||'idle'}
function beginBowMotion(b){
 ensureMotion(b);
 if(!b.grounded){b.selfVx*=BOW_MOTION.entryMomentum;b.selfVy*=BOW_MOTION.entryMomentum;b.externalVx*=BOW_MOTION.entryMomentum;b.externalVy*=BOW_MOTION.entryMomentum;syncMotion(b)}
 b.surfaceDirection=0;b.surfaceInputKey='';
}
function bowAirMovement(b,axis,dt,scale,takeoff=false){
 ensureMotion(b);
 const k=BOPL_PHYSICS,m=BOW_MOTION,phase=aimMotionPhase(b),active=phase!=='idle',drawing=phase==='draw',ticks=k.ticks*dt;
 const gravity=(active?m.gravityModifier:k.gravityModifier)*(mapGeometry?.playerGravity??1);
 const own=airVelocity(b.selfVx,b.selfVy,axis,scale,gravity*ticks,drawing?0:active?m.airControlBlend*ticks:ticks,takeoff);
 b.selfVx=own.x;b.selfVy=own.y;
 if(active){const max=(drawing||phase==='magnet'?m.maxSlowMoSpeed:k.maxSpeed)*scale,mag=Math.hypot(b.selfVx,b.selfVy);if(mag>max){b.selfVx*=max/mag;b.selfVy*=max/mag}}
 syncMotion(b)
}
function finishBowMovementOnLanding(b,wasGrounded){
 if(!wasGrounded&&b.grounded&&b.bowPhase==='release'){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false}
}
function stepTraining(b,input,dt,w,ground){
 ensureMotion(b);
 const scale=b.r/BOPL_PHYSICS.radius,axis=input.move?.x??(Number(!!input.right)-Number(!!input.left)),active=aimMotionPhase(b)!=='idle';
 if(b.grounded&&b.externalVy< -1e-6)b.grounded=false;
 if(b.grounded)b.externalVx=approach(b.externalVx,0,(1-(b.holeWeight||0))*BOPL_PHYSICS.accel*scale*dt);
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
function checkArenaCrush(b,map,previous,previousRadius,dt){
 if(!map||mapEntering(map)||b.eliminated||spawning(b)||platformHurtboxOff(b)){delete b.crushState;return false}
 if(!advanceCrush(b,activePlatforms(map),previous,previousRadius,dt))return false;
 eliminateRoundPlayer(b,false,'crush');return true
}
function stepIsland(b,input,dt,map,w){
 const ended=moveOnIsland(b,input,dt,map,w);
 if(!ended)attenuate(b,map.scale);
 return ended
}
function moveOnIsland(b,input,dt,map,w){
 let takeoff=null;
 ensureMotion(b);const axis=input.move?.x??(Number(!!input.right)-Number(!!input.left)),k=BOPL_PHYSICS,speed=k.maxSpeed*map.scale,active=aimMotionPhase(b)!=='idle';b.detachTime=Math.max(0,(b.detachTime||0)-dt);
 let p=b.grounded?activePlatforms(map).find(v=>v.id===b.platformId):null;
 if(p){const contact=surfaceAt(p,b.r,b.surfaceU);const outward=b.externalVx*contact.nx+b.externalVy*contact.ny;
 // Tangential transport and rounding noise must not break a sticky contact.
 if(outward>Math.max(1,map.scale*1.5)){b.detachId=p.id;b.detachTime=.10;b.grounded=false;b.platformId=null;b.x+=contact.nx*.02*map.scale;b.y+=contact.ny*.02*map.scale;b.surfaceDirection=0;b.surfaceInputKey='';p=null}}
 if(p){
 const q=surfaceAt(p,b.r,b.surfaceU),direction=surfaceInput(b,active?{}:input,q.nx,q.ny);
 const prior=-q.ny*b.selfVx+q.nx*b.selfVy;
 const own=groundSpeed(prior,direction,map.scale,dt,surfaceData(p)?.material===2);
 const external=-q.ny*b.externalVx+q.nx*b.externalVy;
 b.surfaceSpeed=own+external;
 if(active||!input.jump){
 const travel=travelStep(b.surfaceSpeed,0,dt,map.scale).x,obstacles=activePlatforms(map).filter(v=>v.id!==p.id);
 const result=sweepSurfaceTravel({u:b.surfaceU,travel,r:b.r,surface:u=>surfaceAt(p,b.r,u),obstacles});
 const next=result.q;attachSurface(b,p,next);
 if(result.blocker){
  const hit=nearestSurface(result.blocker,b.r,next.x,next.y);
  gapPush(result.blocker,{x:-hit.nx,y:-hit.ny},Math.abs(own),dt,map.scale);
  setSurfaceMotion(b,next,0,0);
 }else setSurfaceMotion(b,next,own,external);
if(direction)b.facing=direction;if(b.y+b.r>=map.water+Math.max(b.r,10)){eliminateRoundPlayer(b,true);return true}return false}
 b.detachId=p.id;b.detachTime=.10;b.grounded=false;b.platformId=null;
 // Original Jump writes the entire jump vector to selfImposedVelocity.
 // Preserve genuine platform/external motion separately; never store the edge jump impulse there.
 tone('jump');takeoff=launchSpeed(q,prior,map.scale);b.selfVx=takeoff.x;b.selfVy=takeoff.y;
 const carry=platformVelocityAt(p,q.x,q.y);platformContactImpulse(p,b,q.nx,q.ny,8*map.scale,map.scale);
 b.externalVx=-q.ny*external+carry.x;b.externalVy=q.nx*external+carry.y;syncMotion(b);
 b.surfaceInputKey='';b.surfaceDirection=0;b.surfaceSpeed=0;p=null;
 }
 // Sweep the immediate jump displacement too, so a nearby ceiling
 // cannot be skipped. The first gravity tick occurs after takeoff.
 bowAirMovement(b,axis,dt,map.scale,!!takeoff);
 const delta=travelStep(b.vx,b.vy,dt,map.scale);
 const ox=b.x,oy=b.y,dx=delta.x+(takeoff?.offsetX||0),dy=delta.y+(takeoff?.offsetY||0);
 const islands=activePlatforms(map);
 const islandTravel=Math.max(0,...islands.map(p=>p.previousPose?Math.hypot(p.x-p.previousPose.x,p.y-p.previousPose.y)+Math.abs(p.angle-p.previousPose.angle)*(p.half+(p.halfY||0)+p.rad):0));
 const steps=Math.min(96,Math.max(1,Math.ceil((Math.hypot(dx,dy)+islandTravel)/Math.max(.5,b.r*.22))));
 b.grounded=false;b.platformId=null;
 for(let i=0;i<=steps;i++){const t=i/steps;b.x=ox+dx*t;b.y=oy+dy*t;let best=null,hit=null;
 for(const candidate of islands){const prev=candidate.previousPose,pose=prev?{...candidate,x:prev.x+(candidate.x-prev.x)*t,y:prev.y+(candidate.y-prev.y)*t,angle:prev.angle+(candidate.angle-prev.angle)*t}:candidate;const q=nearestSurface(pose,b.r,b.x,b.y),carry=platformVelocityAt(candidate,q.x,q.y),normalSpeed=(b.vx-carry.x)*q.nx+(b.vy-carry.y)*q.ny,slop=Math.max(.25,b.r*.075);
  if(candidate.id===b.detachId&&b.detachTime>0&&normalSpeed>=0)continue;
  // Test every side of the moving capsule. A small contact tolerance accepts
  // grazing underside contacts, but never captures a separated outward jump.
  if(q.gap>slop||(q.gap>=-slop&&normalSpeed>0))continue;
  if(!best||q.gap<best.gap){best=q;hit=candidate}}
 if(hit)best=surfaceAt(hit,b.r,best.u);
 if(hit){const carry=platformVelocityAt(hit,best.x,best.y);const approachSpeed=Math.max(0,-((b.vx-carry.x)*best.nx+(b.vy-carry.y)*best.ny));platformContactImpulse(hit,b,best.nx,best.ny,approachSpeed*.12,map.scale);const own=Math.max(-speed,Math.min(speed,-best.ny*b.selfVx+best.nx*b.selfVy)),external=-best.ny*(b.externalVx-carry.x)+best.nx*(b.externalVy-carry.y);b.surfaceInputKey='';b.surfaceDirection=0;b.detachId=null;b.detachTime=0;attachSurface(b,hit,best);setSurfaceMotion(b,best,own,external);
  if(approachSpeed>23*map.scale&&!b.type)tone('land');resetVisual(b);break}}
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
 sceneSky(ctx,map,prefs.reduce?0:time*.0004,window.jellyMapTextures?.sky);
 drawSpikes(map);
 for(const p of activePlatforms(map)){
   if(p.phaseDelay){
    ctx.save();
    if(!prefs.reduce)ctx.translate(Math.sin(p.phaseDelay*90)*map.scale*.28,0);
    ctx.globalAlpha=.53+.34*Math.cos(p.phaseDelay*23)
   }
   if(p.stone)drawStone(ctx,p,map);
   else if(p.created&&!p.texture)drawCreatedPlatform(p);else terrain(ctx,p);
   if(p.phaseDelay)ctx.restore();
 }
}
function size(resetWorld=false){const network=onlineActive&&screen==='arena';if(network){width=1280;height=720}else if(screen!=='arena'||resetWorld===true){width=innerWidth;height=innerHeight}const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);document.body.classList.toggle('j-online-arena',network);const fit=Math.min(innerWidth/1280,innerHeight/720);canvas.style.width=network?1280*fit+'px':'';canvas.style.height=network?720*fit+'px':'';}addEventListener('resize',size);size();
function apply(){document.body.classList.toggle('reduced',prefs.reduce);$('volume').value=prefs.volume;$('volume-value').textContent=prefs.volume+'%';$('sound').checked=prefs.sound;$('reduce').checked=prefs.reduce;try{localStorage.setItem('vimo:jelly:settings',JSON.stringify(prefs))}catch{}}
const soundNames={220:'pop',260:'throw',270:'pop',360:'start',430:'accept',440:'select',490:'meter',520:'select',620:'accept',650:'spike',660:'place',740:'magnet',760:'scale',880:'teleport'};
let cueSerial=0,lastGuestCue=0;
const cueLog=[];
function startSound(){
 if(!prefs.sound||!prefs.volume)return;
 try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});prepareCues(audio)}catch{}
}
for(const event of ['pointerdown','keydown'])document.addEventListener(event,startSound,{once:true,capture:true});
function tone(value=440){
 const name=soundNames[value]||value;
 if(onlineActive&&onlineRoom.role==='host'&&screen==='arena'){
  cueLog.push([++cueSerial,name]);if(cueLog.length>6)cueLog.shift()
 }
 if(!prefs.sound||!prefs.volume)return;
 startSound();if(!audio)return;
 try{
  if(playCue(audio,name,prefs.volume)||typeof value!=='number')return;
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
  o.frequency.setValueAtTime(value,t);o.frequency.exponentialRampToValueAtTime(value*.8,t+.09);
  g.gain.setValueAtTime(.045*prefs.volume/100,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);
  o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.14)
 }catch{}
}
function remoteCues(list){
 if(!Array.isArray(list))return;
 for(const item of list.slice(-6)){
  if(!Array.isArray(item))continue;
  const [seq,name]=item;
  if(!Number.isSafeInteger(seq)||seq<=lastGuestCue||typeof name!=='string'||name.length>16)continue;
  lastGuestCue=seq;tone(name)
 }
}
function avatars(){choices.forEach((n,i)=>{const c=COLORS[n];$('p'+(i+1)+'-name').textContent=c.name;$('avatar'+(i+1)).innerHTML='<svg viewBox="0 0 110 85" aria-hidden="true"><path d="M8 64Q0 45 19 19Q39 -1 65 5Q99 12 103 49Q109 72 85 78Q45 90 8 64Z" fill="'+c.color+'" stroke="#231a34" stroke-width="4"/><ellipse cx="38" cy="39" rx="5" ry="8" fill="#2b2140"/><ellipse cx="73" cy="39" rx="5" ry="8" fill="#2b2140"/><path d="M49 55q7 8 14 0" stroke="#2b2140" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'})}

// Round presentation based on the original DeathEffect (2081), WaterSplash
// (2097), Celebration sprite sheet and WinnerTriangle scene concept.
// Scoring, layout and interface transitions are web adaptations for two seats.
let practiceActive=false;
let roundScores=[0,0,0,0],roundFx=[],roundEnding=null,roundPanel=null,roundSerial=1;
const roundAtlases={};
const roundArt=[['winner','winner',1664,1162,'webp'],['results','results',768,576,'webp'],['death','death',1800,1870],['waterDeath','water-death',3736,1635],['celebration','celebration',1020,420],['triangle','victory-triangle',2048,1024]];
for(const [key,file,w,h,ext='png'] of roundArt){
 const im=new Image();im.onload=()=>{if(im.naturalWidth===w&&im.naturalHeight===h){roundAtlases[key]=im;window.jellyBoplAirClips=window.jellyBoplAirClips||{};window.jellyBoplAirClips[key]=im}};im.src=ext==='png'?'./assets/'+file+'.png':'./'+file+'.webp'
}
const ROUND_DEATH_TICKS=[1,...Array(18).fill(4)],ROUND_WATER_TICKS=Array(23).fill(6);
function roundFrame(age,ticks){let t=Math.floor(age*60+1e-7);for(let i=0;i<ticks.length;i++){if(t<ticks[i])return i;t-=ticks[i]}return -1}
// WinningScreen1, DrawWinners and MidSelectCharacters from sharedassets4.
const faceIndex={sad:0,worried:1,happy:2,draw0:3,draw1:4,draw2:5};
function roundFace(kind,seat){
 return '<canvas class="j-round-portrait" aria-hidden="true" data-face="'+kind+'" data-player="'+seat+'"></canvas>'
}
function paintFaces(parent){
 for(const el of parent.querySelectorAll('[data-face]')){
  const seat=Number(el.dataset.player),kind=el.dataset.face;
  const key=kind==='winner'?'winner':'results',img=roundAtlases[key];
  if(!img){
   const fallback=window.jellyPlayerAtlas?.(seat);
   el.width=189;el.height=130;
   if(fallback)el.getContext('2d').drawImage(fallback,0,0,189,130,0,0,189,130);
   continue
  }
  const src=window.jellyPlayerAtlas?.(seat,key)||img;
  const tile=faceIndex[kind]||0,isBig=kind==='winner';
  el.width=isBig?img.width:256;el.height=isBig?img.height:288;
  el.getContext('2d').drawImage(src,tile%3*256,Math.floor(tile/3)*288,el.width,el.height,0,0,el.width,el.height)
 }
}
const EXTRA_CAUSES={tesla:1,rock:2,grenade:4,roll:5,boulder:6,engine:7,gust:11,mine:12,cloud:19,meteor:23,drill:30,beam:34};
const ROUND_CAUSE_LABELS={bite:'Engolido',tesla:'Bobina de Tesla',rock:'Rocha',grenade:'Granada',roll:'Rolamento',boulder:'Arremesso',engine:'Propulsor',gust:'Rajada',mine:'Mina',cloud:'Fumaça',meteor:'Meteoro',drill:'Broca',beam:'Feixe',void:'Espaço',water:'Água',arrow:'Flecha',rocket:'Explosão',hole:'Buraco negro',spike:'Spike',crush:'Esmagamento',other:'Eliminado'};
function roundCauseFace(cause){return cause==='water'?'worried':'sad'}
let eliminationCorner=null,roundCauses=new Map();
function roundCauseBadge(cause){
 if(Object.hasOwn(EXTRA_CAUSES,cause))return '<img alt="" src="./assets/menu/ability-'+EXTRA_CAUSES[cause]+'.png">';
 if(cause==='spike')return '<img alt="" src="./assets/menu/ability-15.png">';
 if(cause==='arrow'||cause==='rocket'||cause==='hole')return '<img alt="" src="./assets/menu/ability-'+(cause==='arrow'?16:cause==='hole'?25:24)+'.png">';
 if(cause==='bite')return '<span class="j-cause-water" title="Engolido" aria-hidden="true">◕</span>';
 if(cause==='crush')return '<span class="j-cause-water" title="Esmagamento" aria-hidden="true">↕</span>';
 if(cause==='water')return '<span class="j-cause-water" aria-hidden="true">≈</span>';
 return ''
}
function getEliminationCorner(){
 if(eliminationCorner)return eliminationCorner;
 const style=document.createElement('style');style.textContent=`
 .j-elimination-corner{position:fixed;right:2vw;bottom:2vh;z-index:59;display:flex;align-items:flex-end;gap:12px;pointer-events:none}
 .j-elimination-corner:empty{display:none}.j-elimination-card{position:relative;width:clamp(52px,7vw,92px);aspect-ratio:1;border-radius:50%;border:5px solid #8b4228;background:#ce7556;box-shadow:0 2px 3px #0004;display:grid;place-items:center;animation:j-corner-enter .24s ease-out both}
 .j-elimination-card canvas{width:95%;height:95%;object-fit:contain}.j-elimination-card img,.j-elimination-card .j-cause-water{position:absolute;right:-6px;bottom:-6px;width:24px;height:24px;object-fit:contain;background:#ffffffde;border-radius:50%;text-align:center;color:#176b9e;font-weight:900}
 @keyframes j-corner-enter{from{opacity:0;transform:translateY(14px) scale(.9)}to{opacity:1;transform:none}}
 @media(pointer:coarse){.j-elimination-corner{bottom:clamp(80px,20vh,155px)}}@media(prefers-reduced-motion:reduce){.j-elimination-card{animation:none!important}}
 `;document.head.append(style);
 eliminationCorner=document.createElement('aside');eliminationCorner.className='j-elimination-corner';eliminationCorner.setAttribute('aria-live','polite');$('arena').append(eliminationCorner);return eliminationCorner
}
function showEliminationPortrait(b,cause){
 const kind=ROUND_CAUSE_LABELS[cause]?cause:'other';roundCauses.set(b.seat,kind);
 const corner=getEliminationCorner(),card=document.createElement('div');card.className='j-elimination-card';card.dataset.seat=String(b.seat);
 const label='Jogador '+(b.seat+1)+' · '+ROUND_CAUSE_LABELS[kind];card.setAttribute('aria-label',label);card.title=label;
 card.innerHTML=roundFace(roundCauseFace(kind),b.seat)+roundCauseBadge(kind);paintFaces(card);
 if(prefs.reduce)card.style.animation='none';corner.append(card)
}
function resetRoundPresentation(){roundFx=[];roundEnding=null;roundCauses.clear();if(roundPanel){roundPanel.hidden=true;roundPanel.classList.remove('leaving')}if(eliminationCorner)eliminationCorner.replaceChildren()}
function eliminateRoundPlayer(b,water=false,cause=water?'water':'other'){
 if(b.type==='clone'){b.gone=true;return}
 if(b.reviving>0)return;
 if(b.eliminated||roundEnding?.shown)return;
 if(water&&mapGeometry?.biome===2){water=false;cause='void'}
 const rockRadius=b.action?.id===2?b.action.original:null;
 if(b.action?.carried!=null){
  const held=actionState.items.find(o=>o.id===b.action.carried);
  if(held)held.held=null
 }
 if(deflectDeath(arenaWorld(),b,cause)){
  if(b.reviving>0)for(const owner of bodies)if(magnetTargets.get(owner)?.object===b)magnetForget(owner);
  if(!b.action){if(rockRadius)b.r=rockRadius;finishMagnet(b);finishCarry(b);finishSpike(b);if(rocketActive(b))finishRocket(b,false);b.bowPhase='idle';b.growthPhase='idle';b.dash=null;b.holeClock=-1}
  return
 }
 if(cause!=='bite')tone(water?'water':'splat');b.bite=null;b.action=null;b.hiddenTime=0;releaseLine(b);
 if(!practiceActive)showEliminationPortrait(b,cause);
 for(const owner of bodies)if(magnetTargets.get(owner)?.object===b){magnetForget(owner);if(magnetActive(owner))owner.magnetPhase='pulling'}
 if(practiceActive){b.practiceDelay=1.2;growthJobs=growthJobs.filter(job=>job.target!==b)}
 finishMagnet(b);if(platformActive(b))finishPlatformForm(b);b.eliminated=true;if(cause!=='bite')roundFx.push({seat:b.seat,x:b.x,y:water&&mapGeometry?mapGeometry.water:b.y,r:b.r,water,age:0,color:b.color});
 clearMotion(b);finishCarry(b);finishSpike(b);b.holeClock=-1;b.growthPhase='idle';b.trail=[];b.dash=null;b.bowPhase='idle';b.bowPendingRelease=false;if(rocketActive(b))finishRocket(b,false);
}
// Respawn one avatar, keeping the other avatar, ability timers and arena objects intact.
function respawnPracticeBody(old){
 const radius=mapGeometry?mapGeometry.scale*BOPL_PHYSICS.radius:Math.max(9,Math.min(26,height*.028,width*.035));
 const next=createArenaBody(choices[old.seat],old.seat,radius,[...old.loadout]);
 next.practiceDummy=old.practiceDummy;next.spawnClock=SPAWN_DURATION;
 if(mapGeometry){
  const active=activePlatforms(mapGeometry).filter(p=>{const q=surfaceAt(p,radius,p.half);return q.y+radius<mapGeometry.water&&q.x>=radius&&q.x<=width-radius&&!crushPair({x:q.x,y:q.y,r:radius},activePlatforms(mapGeometry))&&!blackHoles.some(h=>Math.hypot(h.x-q.x,h.y-q.y)<h.r+radius*3)});
  const at=spawnContact(mapGeometry,old.seat,radius,true,q=>blackHoles.some(h=>Math.hypot(h.x-q.x,h.y-q.y)<h.r+radius*3));const preferred=at?mapGeometry.platforms[at.id]:null;
  const other=bodies.find(b=>b!==old&&!b.eliminated);
  const safe=preferred||active.sort((a,b)=>(other?Math.hypot(b.x-other.x,b.y-other.y)-Math.hypot(a.x-other.x,a.y-other.y):a.id-b.id))[0];
  if(!safe)return false;
  attachSurface(next,safe,surfaceAt(safe,radius,preferred?at.u:safe.half));clearMotion(next);
 }
 const index=bodies.indexOf(old);if(index<0)return true;
 previousVisuals.delete(old);bodies[index]=next;resetVisual(next);jumpPrev[old.seat]=false;
 roundFx=roundFx.filter(f=>f.seat!==old.seat);
 return true
}
function drawPracticeLabel(b){
 const v=visualPosition(b);ctx.save();ctx.font='800 '+Math.max(11,Math.min(17,b.r*.82))+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';
 const y=Math.max(15,v.y-b.r*2.4);ctx.lineWidth=3;ctx.strokeStyle='#254557';ctx.fillStyle='#f4fbff';ctx.strokeText('ALVO DE TESTE',v.x,y);ctx.fillText('ALVO DE TESTE',v.x,y);ctx.restore()
}
// If all seats selected one color, keep a free-for-all instead of ending at spawn.
function groupOf(b){
 return bodies.length>2&&bodies.some(p=>p.team.id!==b.team.id)?b.team.id:b.seat
}
function updateRoundPresentation(dt){
 for(const e of roundFx)e.age+=dt;
 roundFx=roundFx.filter(e=>roundFrame(e.age,e.water?ROUND_WATER_TICKS:ROUND_DEATH_TICKS)>=0);
 if(practiceActive&&!onlineActive){for(const b of [...bodies])if(practiceRespawnReady(b,dt)&&!respawnPracticeBody(b)){spawn(true);break}return}
 const remaining=bodies.filter(b=>!b.eliminated);
 if(!onlineActive&&bodies.length===1){if(!remaining.length&&!roundFx.length){spawn(true);jumpPrev=[false,false];touchControls.clear();keyboardInput.clear()}return}
 if(!roundEnding&&bodies.length>=2&&new Set(remaining.map(groupOf)).size<2)roundEnding={age:0,shown:false};
 if(roundEnding&&!roundEnding.shown){roundEnding.age+=dt;if(roundFx.length===0&&roundEnding.age>=.25&&!remaining.some(p=>p.bite)){roundEnding.shown=true;const winner=remaining[0]?.seat??null;if(winner!==null)for(const b of bodies)if(groupOf(b)===groupOf(remaining[0]))roundScores[b.seat]++;showRoundResult(winner)}}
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
 .j-round[hidden]{display:none!important}.j-round{position:fixed;inset:0;z-index:80;isolation:isolate;overflow:hidden;color:white;background:#189fe8 url('./assets/sky.webp') center top/100% 61% no-repeat;font-family:"Comic Sans MS","Trebuchet MS",system-ui,sans-serif;pointer-events:auto}
 .j-round::before{content:'';position:absolute;inset:59% 0 0;background:linear-gradient(#6ac1f6b0,#81d2f8a8),url('./assets/waves.png') center/auto 100%;z-index:-1}
 .j-round .round-kicker{position:absolute;top:1%;right:2%;font-size:clamp(10px,1.1vw,15px);font-weight:800;color:#fff;opacity:0}
 .j-round-stage{position:absolute;left:7.5%;top:7%;width:71%;height:87%;display:grid;place-items:center;transform-origin:30% 80%}
 .j-round-portrait{display:block;width:100%;height:100%;object-fit:contain;min-width:0;min-height:0}
 .j-round-stage .j-round-portrait{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 1px 1px #0005)}
 .j-round-stage .j-round-draw{display:flex;align-items:center;width:100%;height:100%}.j-round-stage .j-round-draw canvas{width:0;flex:1;height:auto}
 .j-round-diagonal{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .j-round h2{position:absolute;left:57%;top:58%;transform:translate(-50%,-50%) rotate(-27deg);font-size:clamp(28px,5.5vw,88px);font-weight:1000;line-height:1;margin:0;color:#fff;letter-spacing:.02em;white-space:nowrap;-webkit-text-stroke:clamp(1px,.22vw,3px) #171717;paint-order:stroke fill;text-shadow:0 1px 1px #000}
 .j-round-score{position:absolute;right:2%;bottom:2.1%;display:flex;align-items:flex-end;gap:2vw;z-index:2}
 .j-score-entry{position:relative;display:grid;justify-items:center;align-content:end;width:clamp(50px,6.1vw,96px);color:white}
 .j-score-entry.winner{width:clamp(68px,8.2vw,125px)}
 .j-score-icon{border:clamp(3px,.55vw,8px) solid #974a2b;border-radius:50%;width:100%;aspect-ratio:1;background:#d87e64;display:grid;place-items:center;position:relative;overflow:hidden;box-sizing:border-box}
 .j-score-entry.winner .j-score-icon{border-color:#17618d;background:#2394d2}.j-score-icon canvas,.j-elimination-card canvas{width:95%;height:95%;object-fit:contain;min-height:0}
 .j-score-entry .j-score-marker{height:clamp(12px,2.3vw,28px);width:56%;margin-bottom:4px;color:#944227;background:currentColor;clip-path:polygon(50% 5%,100% 96%,0 96%)}
 .j-score-entry.winner .j-score-marker{color:#195a85;clip-path:polygon(0 0,28% 46%,50% 0,72% 46%,100% 0,100% 100%,0 100%)}
 .j-score-entry strong{font-size:clamp(24px,3vw,46px);font-weight:1000;line-height:.85;margin-top:-.23em;z-index:1;-webkit-text-stroke:1px #527a93;paint-order:stroke fill}
 .j-score-entry .j-score-cause{position:absolute;right:-7%;bottom:22%;width:clamp(15px,1.9vw,28px);height:clamp(15px,1.9vw,28px);display:grid;place-items:center;border-radius:50%;background:#fff9;z-index:2}
 .j-score-cause img{width:100%;height:100%;object-fit:contain}.j-score-cause .j-cause-water{font-size:18px;color:#176b9e;font-weight:900}
 .j-round-actions{position:absolute;bottom:1.7%;left:1.6%;right:22%;display:flex;align-items:center;gap:1.2vw;z-index:3}
 .j-round-actions button{display:flex;align-items:center;gap:.6vw;background:transparent;border:0;color:#fff;text-transform:uppercase;font:inherit;font-weight:1000;font-size:clamp(13px,2.2vw,36px);padding:0;white-space:nowrap;cursor:pointer;-webkit-text-stroke:1px #355064;paint-order:stroke fill;text-shadow:0 1px 1px #233c4d}
 .j-round-actions button:focus-visible{outline:2px dashed #fff;outline-offset:3px}.j-round-actions button:hover{color:#fff5b1}
 .j-round-actions button[data-round=home]{position:fixed;top:12px;left:14px;opacity:.6;font-size:clamp(10px,1vw,14px)}.j-round-actions button[data-round=home]:hover,.j-round-actions button[data-round=home]:focus-visible{opacity:1}
 .j-pad-dots{width:clamp(22px,3.8vw,58px);height:auto;flex:none}.j-round:not([hidden]) .j-round-stage{animation:j-round-face-in .45s cubic-bezier(.2,.75,.25,1) both}.j-round:not([hidden]) .j-round-diagonal{animation:j-round-slide-in .4s ease-out both}.j-round:not([hidden]) h2,.j-round:not([hidden]) .j-round-score,.j-round:not([hidden]) .j-round-actions{animation:j-round-in .35s .17s both}.j-round.leaving{animation:j-round-out .22s ease both}
 @keyframes j-round-face-in{from{opacity:0;transform:scale(.8) translateY(16%)}to{opacity:1;transform:none}}@keyframes j-round-slide-in{from{transform:translate(10%,18%)}to{transform:none}}@keyframes j-round-in{from{opacity:0}to{opacity:1}}@keyframes j-round-out{to{opacity:0}}
 @media(orientation:portrait){.j-round-stage{top:13%;left:1%;width:98%;height:57%}.j-round h2{left:55%;top:55%;font-size:8vw;transform:translate(-50%,-50%) rotate(-27deg)}.j-round-score{bottom:13%;right:5%;gap:5vw}.j-round-actions{left:4%;right:4%;bottom:3%;flex-wrap:wrap;gap:12px}.j-round-actions button{font-size:4.1vw}.j-round-actions button[data-round=home]{font-size:12px}}
 @media(prefers-reduced-motion:reduce){.j-round,.j-round *{animation:none!important}}
 `;document.head.append(style);
 const dots=(selected)=>'<svg class="j-pad-dots" aria-hidden="true" viewBox="0 0 54 54">'+[[27,8],[8,27],[46,27],[27,46]].map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="7.5" stroke="#45646d" stroke-width="2" fill="'+(i===selected?'#ef9351':'#d7f0f2')+'"/>').join('')+'</svg>';
 roundPanel=document.createElement('section');roundPanel.className='j-round';roundPanel.hidden=true;roundPanel.setAttribute('role','dialog');roundPanel.setAttribute('aria-label','Resultado da rodada');
 roundPanel.innerHTML='<div class="round-kicker"></div><div class="j-round-stage"></div><svg class="j-round-diagonal" aria-hidden="true" viewBox="0 0 1366 768" preserveAspectRatio="none"><defs><linearGradient id="j-winner-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1aa3e8"/><stop offset="1" stop-color="#2172c3"/></linearGradient><clipPath id="j-winner-clip"><path d="M175 768L1366 151V768Z"/></clipPath></defs><g clip-path="url(#j-winner-clip)"><path fill="url(#j-winner-blue)" d="M0 0H1366V768H0Z"/><circle cx="1280" cy="468" r="190" fill="#137bc7"/><circle cx="928" cy="680" r="248" fill="#33a9dc"/><circle cx="1420" cy="714" r="260" fill="#297fca"/><path d="M152 768L1366 147" stroke="#65d9ed" stroke-width="22" fill="none"/><path d="M190 768L1366 185M232 768L1366 208M279 768L1366 249" stroke="#63cce6" stroke-width="7" fill="none"/></g></svg><h2></h2><div class="j-round-score"></div><div class="j-round-actions"><button data-round="next">'+dots(3)+'Próximo nível</button><button data-round="select">'+dots(2)+'Selecionar habilidade</button><button data-round="home" aria-label="Menu principal">← Menu</button></div>';
 $('arena').append(roundPanel);
 roundPanel.addEventListener('click',e=>{const btn=e.target.closest('[data-round]');if(!btn||roundPanel.classList.contains('leaving'))return;roundPanel.classList.add('leaving');const action=btn.dataset.round;if(onlineActive&&onlineRoom.role==='guest'&&action!=='home'){roundPanel.classList.remove('leaving');return}const run=()=>{roundPanel.classList.remove('leaving');roundPanel.hidden=true;if(action==='next'){roundSerial++;setOnlineMap(nextArena(selectedMap).id);spawn();keyboardInput.clear();cancelMouseAbility();jumpPrev=[false,false]}else{roundScores=[0,0,0,0];roundSerial=1;show(action==='select'?'setup':'home')}};if(prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)run();else setTimeout(run,220)});
 return roundPanel
}
function showRoundResult(winner){
 const panel=getRoundPanel();for(const btn of panel.querySelectorAll('[data-round]'))btn.disabled=onlineActive&&onlineRoom.role==='guest'&&btn.dataset.round!=='home';panel.hidden=false;panel.dataset.winner=winner===null?'draw':String(winner);panel.dataset.opened=String(performance.now());
 if(eliminationCorner)eliminationCorner.replaceChildren();
 panel.querySelector('.round-kicker').textContent='RODADA '+roundSerial;
 panel.querySelector('h2').textContent=winner===null?'EMPATE!!':'VENCEDOR!!';
 const player=i=>bodies.find(p=>p.seat===i);
 const wins=i=>winner!==null&&player(winner)&&groupOf(player(i))===groupOf(player(winner));
 if(bodies.filter(p=>wins(p.seat)).length>1)panel.querySelector('h2').textContent='EQUIPE VENCEDORA!';
 panel.querySelector('.j-round-stage').innerHTML=winner===null?'<div class="j-round-draw">'+bodies.map((b,i)=>roundFace('draw'+i%3,b.seat)).join('')+'</div>':roundFace('winner',winner);
 const order=bodies.map(b=>b.seat).sort((a,b)=>Number(wins(b))-Number(wins(a)));
 panel.querySelector('.j-round-score').replaceChildren(...order.map(i=>{
  const won=wins(i),cause=roundCauses.get(i),entry=document.createElement('div');entry.className='j-score-entry'+(won?' winner':'');entry.dataset.seat=String(i);
  entry.setAttribute('aria-label','Jogador '+(i+1)+': '+roundScores[i]+' pontos'+(cause?', '+ROUND_CAUSE_LABELS[cause]:''));entry.innerHTML='<div class="j-score-marker"></div><div class="j-score-icon">'+roundFace(won?'happy':roundCauseFace(cause),i)+'</div><strong>'+roundScores[i]+'</strong>'+(!won&&cause?'<div class="j-score-cause">'+roundCauseBadge(cause)+'</div>':'');return entry
 }));
 paintFaces(panel);keyboardInput.clear();cancelMouseAbility();panel.querySelector('button').focus({preventScroll:true})
}
function drawCelebration(b,v){
 if(!roundEnding||roundEnding.shown||b.bite||!b.grounded||b.hiddenTime||b.blink||b.action||b.rocket||b.dash)return false;
 if(b.ragdoll)return false;
 if(celebrate(ctx,b,v,prefs.reduce?0:roundEnding.age))return true;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'celebration');
 if(!atlas)return false;
 const f=prefs.reduce?0:Math.floor(roundEnding.age*11)%11,scale=b.r/.76/60;
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(Math.atan2(b.nx,-b.ny));
 if(b.facing<0)ctx.scale(-1,1);
 ctx.drawImage(atlas,204*(f%5),140*Math.floor(f/5),204,140,-102*scale,b.r-135*scale,204*scale,140*scale);
 ctx.restore();return true
}
let actionState=createActions();
loadCastArt();
function moveClone(twin,owner,dt){
 const input=owner.cloneInput||{};
 const grounded=twin.grounded;
 if(grounded){
  const p=mapGeometry.platforms[twin.platformId];
  if(!p||p.phased||p.swallowed){twin.grounded=false;twin.platformId=null}
  else attachSurface(twin,p,surfaceAt(p,twin.r,twin.surfaceU))
 }
 stepIsland(twin,input,dt,mapGeometry,width);
 if(!twin.gone)advanceAnimation(twin,dt,grounded)
}
function arenaWorld(){
 return {state:actionState,players:bodies,map:mapGeometry,arrows:bowShots,rockets:releasedRockets,holes:blackHoles,markers:atomMarkers,moveClone,reduce:prefs.reduce,spawning,group:groupOf,
   reset:resetVisual,slow:beginBowMotion,sound:tone,random:Math.random,retire:retireFormAttachments,competitive:bodies.length>1&&!practiceActive,
   eliminate:eliminateRoundPlayer,sheltered:platformHurtboxOff,
   grow(target,kind){
    if(!reserveGrowth(target,kind))return;
    if(kind==='platform'){target.originalSize??=target.sizeFactor||1;target.restore=9}
    growthJobs.push({target,kind,time:0,multiplier:growthMultiplier(target,kind==='player')})
   },
   shrink(target,kind){
    if(kind==='player')target.growthCount=Math.max(0,(target.growthCount||0)-1);
    else{target.originalSize??=target.sizeFactor||1;target.restore=9}
    growthJobs.push({target,kind,time:0,multiplier:-growthMultiplier(target,kind==='player')})
   }
 }
}
function show(id){if(!['home','online','setup','settings','controls','arena','credits','language'].includes(id))return;if(id==='home'&&(onlineActive||onlinePending))endOnline();if(onlineActive&&onlineRoom.role==='guest'&&id==='arena'&&!onlineStarting)return;if(id==='home'&&screen==='setup'){deviceSeats.fill(null);notifyRoster()}if(id!=='arena'){resetRoundPresentation();roundScores=[0,0,0,0];roundSerial=1}touchControls.clear();screen=id;if(id==='arena'||onlineActive||document.body.classList.contains('j-online-arena'))size(true);if(onlineActive&&onlineRoom.role==='host'&&id==='setup'){onlinePhase++;onlineRoom.send('setup',{phase:onlinePhase})}if(onlineActive&&onlineRoom.role==='host'&&id==='arena')onlinePhase++;simAccumulator=0;last=performance.now();keyboardInput.clear();cancelMouseAbility();jumpPrev=[false,false];for(const s of document.querySelectorAll('.screen')){s.hidden=s.id!==id;s.classList.toggle('active',s.id===id)}$('footer-hint').textContent=id==='arena'?keyboardFooter():'↑ ↓ SELECIONAR · ENTER CONFIRMAR';if(id==='arena'){spawn();if(onlineActive&&onlineRoom.role==='host')sendOnlineSnapshot(true)}else requestAnimationFrame(()=>document.querySelector('#'+id+' button:not([disabled])')?.focus({preventScroll:true}));tone(520)}
function createArenaBody(n,i,r,loadout){return {x:width*(i?.67:.33),y:floor()-r,vx:0,vy:0,selfVx:0,selfVy:0,externalVx:0,externalVy:0,r,sizeFactor:1,growthCount:0,growthPhase:'idle',growthClock:0,growthAim:0,growthPending:false,growthGlow:0,grounded:true,seat:i,color:window.jellyPlayerColor?.(i)||document.querySelector('.j-slot[data-seat="'+i+'"]')?.dataset.jSelectedColor||COLORS[n].color,spriteAtlas:window.jellyPlayerAtlas?.(i)||null,spriteSource:window.jellyLocalBoplAtlas||null,facing:1,animState:'idle',animClock:0,trail:[],trailX:null,trailGrounded:true,platformId:null,trailPlatform:null,loadout:loadout,slotCooldowns:[0,0,0],slotHeld:[false,false,false],activeAbilitySlot:null,abilityPressed:false,team:window.jellyPlayerTeam?.(i)||{id:i,color:COLORS[n].color},bowEquipped:loadout.includes(16),bowPhase:'idle',bowClock:0,bowPendingRelease:false,bowLockedCharge:0,bowAim:0,dash:null,rocketPhase:'idle',rocketClock:0,rocketClip:'idle',rocketClipClock:0,rocketEnterGrounded:false,rocket:null,carryPhase:'idle',carryClock:0,carryMoving:false,holeClock:-1,holeGrounded:false,spawnClock:spawnStartClock(mapGeometry)}}
function spawn(skipEntry=false){cueLog.length=0;actionState=createActions();if(onlineRoom.role!=='guest')tone('start');resetRoundPresentation();simAccumulator=0;previousVisuals=new WeakMap();visualAlpha=1;spikes=[];bowShots=[];bowBursts=[];rocketEffects=[];releasedRockets=[];blackHoles=[];growthJobs=[];growthBeams=[];atomMarkers=[];atomEffects=[];mapGeometry=makeMap(width,height);if(skipEntry&&mapGeometry)advancePlatforms(mapGeometry,PLATFORM_RULES.entrySeconds+PLATFORM_RULES.maxDelay,[]);const r=mapGeometry?mapGeometry.scale*BOPL_PHYSICS.radius:Math.max(9,Math.min(26,height*.028,width*.035));const participants=onlineActive?choices:[...choices,2,3];const roundLoadouts=participants.map((_,i)=>onlineActive&&onlineRoom.role==='guest'?[null,null,null]:resolveRoundLoadout(window.jellyEnabledAbilities?.(i)||[],window.jellyPlayerLoadout?.(i)));const dummySeat=practiceSeat(deviceSeats,$('j-practice-toggle')?.checked,onlineActive);practiceActive=dummySeat>=0;bodies=participants.map((n,i)=>({...createArenaBody(n,i,r,i===dummySeat?[null,null,null]:roundLoadouts[i]),practiceDummy:i===dummySeat})).filter(b=>onlineActive||deviceSeats[b.seat]||b.practiceDummy);if(!onlineActive&&bodies.length===1&&!mapGeometry)bodies[0].x=width*.5;if(mapGeometry)for(const b of bodies)resetOnIsland(b,mapGeometry);for(const b of bodies){window.jellyPlayerAtlas?.(b.seat,'spawn');window.jellyPlayerAtlas?.(b.seat,'carry');window.jellyPlayerAtlas?.(b.seat,'holeClap');window.jellyPlayerAtlas?.(b.seat,'growth')}const label=$('arena-map-name');if(label)label.textContent=(practiceActive?'TREINO COM ALVO · ':!onlineActive&&bodies.length===1?'TREINO SOLO · ':'')+findArena(selectedMap).title.toUpperCase()}function floor(){return height*(onlineActive?.79:matchMedia('(pointer:coarse)').matches?.72:.79)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-go],[data-color]');if(!el)return;if(el.dataset.go)show(el.dataset.go);else{const i=Number(el.dataset.color);choices[i]=nextColor(choices[i],Number(el.dataset.dir),choices[1-i]);avatars();tone(620)}});
$('start').addEventListener('click',()=>{if(screen!=='setup'||$('start').disabled||$('start').hidden||!window.jellyMapTextures?.long||!window.jellyMapTextures?.small)return;if(!onlineActive){const joined=deviceSeats.map((id,i)=>id?i:null).filter(i=>i!==null);if(!joined.length||!joined.every(i=>window.jellyReadLobby?.(i)?.ready))return}if(onlineActive){if(onlineRoom.role!=='host'||!onlineRoom.connected||![0,1].every(i=>window.jellyReadLobby?.(i)?.ready))return;sendOnlineLobby(true)}show('arena')});$('volume').addEventListener('input',e=>{prefs.volume=Number(e.target.value);apply()});$('volume').addEventListener('change',()=>tone());$('sound').addEventListener('change',e=>{prefs.sound=e.target.checked;apply();tone()});$('reduce').addEventListener('change',e=>{prefs.reduce=e.target.checked;apply()});$('defaults').addEventListener('click',()=>{prefs={...DEFAULTS};apply();tone()});$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('footer-hint').textContent='TELA CHEIA INDISPONÍVEL'}});document.addEventListener('fullscreenchange',()=>{$('full').setAttribute('aria-label',document.fullscreenElement?'Sair da tela cheia':'Alternar tela cheia')});
function nav(delta){const list=[...document.querySelectorAll('#'+screen+' button:not([disabled]),#'+screen+' a[href],#'+screen+' input')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length);if(!list.length)return;const i=list.indexOf(document.activeElement);list[(i+delta+list.length)%list.length]?.focus()}
function back(){if(onlineActive&&screen==='arena'){if(onlineRoom.role==='guest'){onlineStatus('Use Sair da sala para desconectar.');return}show('setup');return}show(screen==='arena'?'setup':'home')}
addEventListener('keydown',e=>{if(screen==='setup'&&!onlineActive&&deviceSeats.includes('keyboard')&&e.code==='KeyP'&&!e.repeat&&joinDevice('keyboard2')>=0){e.preventDefault();return}if(screen==='setup'&&!deviceSeats.includes('keyboard')&&e.code!=='Escape'&&!e.repeat&&!['Tab','ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight'].includes(e.code)&&!(e.target instanceof HTMLInputElement)&&joinDevice('keyboard')>=0){e.preventDefault();return}if(e.code==='Escape'&&screen!=='home'){e.preventDefault();back();return}if(screen==='arena'){if(roundEnding?.shown){if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();const buttons=[...roundPanel.querySelectorAll('button')];buttons[(buttons.indexOf(document.activeElement)+(e.code==='ArrowRight'?1:2)+3)%3].focus()}return}if((deviceSeats.includes('keyboard')&&usesBinding(keyboardBindings,e.code)||deviceSeats.includes('keyboard2')&&Object.values(SECONDARY_BINDINGS).includes(e.code))&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();if(!e.repeat)keyboardInput.press(e.code)}return}if(e.target instanceof HTMLInputElement)return;if(e.code==='ArrowDown'||e.code==='ArrowUp'||(screen==='home'&&(e.code==='KeyS'||e.code==='KeyW'))){e.preventDefault();nav(e.code==='ArrowDown'||e.code==='KeyS'?1:-1)}});addEventListener('keyup',e=>keyboardInput.release(e.code));addEventListener('blur',()=>keyboardInput.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keyboardInput.clear()});for(const btn of document.querySelectorAll('[data-key]')){btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);keyboardInput.press(btn.dataset.key)});for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,()=>keyboardInput.release(btn.dataset.key))}
// Gamepad API standard layout: PlayStation Cross/Square/Triangle/Circle
// correspond to A/X/Y/B. Assignment is stable even after another pad disconnects.
const deviceSeats=[null,null,null,null],padMenuState=new Map(),padArenaState=new Map(),padJoinEdges=new Map();let connectedPads=[];
const touchControls=createTouchControls($('j-touch-controls'));
function claimDevice(slots,id){if(slots.includes(id))return -1;const seat=slots.indexOf(null);if(seat>=0)slots[seat]=id;return seat}
function releaseDevice(slots,seat){if(seat<0||seat>=slots.length||slots[seat]===null)return false;slots[seat]=null;return true}
function notifyRoster(){window.jellyLobbyUpdate?.([...deviceSeats]);padStatusKey='';if(onlineActive)updateOnlineUI()}
function joinDevice(id){if(screen!=='setup')return -1;if(id?.startsWith('touch:')){id='touch:0';if(!onlineActive&&deviceSeats.includes(id))return -1;}if(onlineActive){const seat=onlineSeat();if(!id.startsWith('pad:')&&deviceSeats[seat]?.startsWith('pad:'))return -1;deviceSeats[seat]=id;notifyRoster();updateOnlineUI();return seat}const seat=claimDevice(deviceSeats,id);if(seat>=0){notifyRoster();document.querySelector('.j-slot[data-seat="'+seat+'"] .j-card button:not([disabled])')?.focus();tone(620)}return seat}
function leaveDevice(seat){if(screen!=='setup')return false;if(onlineActive){if(seat!==onlineSeat())return false;deviceSeats[seat]=defaultOnlineDevice();notifyRoster();updateOnlineUI();return true}if(releaseDevice(deviceSeats,seat)){notifyRoster();return true}return false}
window.jellyJoinDevice=joinDevice;window.jellyLeaveDevice=leaveDevice;window.jellyDeviceRoster=()=>[...deviceSeats];
function assignPads(connected,slots){return slots.map(id=>typeof id==='string'&&id.startsWith('pad:')?connected.find(p=>p?.connected&&p.mapping==='standard'&&'pad:'+p.index===id)||null:null)}
function padName(p){const id=p?.id||'';return /054c|dualshock|wireless controller|playstation/i.test(id)?'DualShock / PlayStation':/xbox|xinput|045e/i.test(id)?'Xbox':'Controle padrão'}
function padButton(p,i){return !!p?.buttons?.[i]?.pressed}
function stick(p,start,dead=.24){const x=Number(p?.axes?.[start])||0,y=Number(p?.axes?.[start+1])||0;return Math.hypot(x,y)>=dead?{x,y}:null}
function padInput(p){
 if(!p)return {};
 const leftStick=stick(p,0),rightStick=stick(p,2);
 const x=leftStick?.x||0,y=leftStick?.y||0;
 return {left:x<-.28||padButton(p,14),right:x>.28||padButton(p,15),up:y<-.28||padButton(p,12),down:y>.28||padButton(p,13),jump:padButton(p,0),slots:[padButton(p,2),padButton(p,3),padButton(p,1)],direction:rightStick||leftStick,move:padButton(p,12)||padButton(p,13)||padButton(p,14)||padButton(p,15)?null:leftStick}
}
function hasActiveSlot(slots,buttons,id){return Array.isArray(slots)&&Array.isArray(buttons)&&slots.some((v,i)=>v===id&&buttons[i])}
let padStatusKey='';
function pads(){
 let all=[];try{all=[...(navigator.getGamepads?.()||[])].filter(p=>p?.connected)}catch{}
 connectedPads=all.filter(p=>p.mapping==='standard');
 if(screen==='setup'){let changed=false;for(let i=0;i<deviceSeats.length;i++){const id=deviceSeats[i];if(id?.startsWith('pad:')&&!connectedPads.some(p=>'pad:'+p.index===id)){if(onlineActive&&i===onlineSeat())deviceSeats[i]=defaultOnlineDevice();else releaseDevice(deviceSeats,i);changed=true}}if(changed)notifyRoster()}
 const assigned=assignPads(connectedPads,deviceSeats);
 const message=deviceSeats.some(Boolean)?deviceSeats.map((id,i)=>id?'J'+(i+1)+': '+(id==='keyboard2'?'Setas · Enter · P O L':id==='keyboard'?'Teclado e mouse':id.startsWith('touch:')?'Toque':assigned[i]?padName(assigned[i]):'Controle desconectado'):null).filter(Boolean).join(' · '):'Clique para entrar ou pressione X / OPTIONS no controle.';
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
 if(!p||$('j-bind-dialog').open)return;
 const seat=screen==='setup'?deviceSeats.indexOf('pad:'+p.index):null;if(seat===-1)return;
 const v=padInput(p),state=[!!v.up,!!v.down,!!v.left,!!v.right,!!v.jump,padButton(p,1),padButton(p,9),padButton(p,8)];
 const prev=padMenuState.get(p.index)||[];
 padMenuState.set(p.index,state);
 const picker=$('scene-dialog');
 if(picker.open){
  if(state[5]&&!prev[5])picker.close();
  else if(state[4]&&!prev[4])document.activeElement?.click();
  else for(let k=0;k<4;k++)if(state[k]&&!prev[k])document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'][k],bubbles:true}));
  return;
 }
 if(screen==='setup'&&state[7]&&!prev[7]&&!$('arena-picker').disabled){$('arena-picker').click();return}
 for(let i=0;i<4;i++)if(state[i]&&!prev[i]){const dir=[[0,-1],[0,1],[-1,0],[1,0]][i];movePadFocus(...dir,seat);break}
 if(state[4]&&!prev[4]){const items=visibleMenuItems(seat);if(items.includes(document.activeElement))document.activeElement.click();else items[0]?.focus()}
 if(state[6]&&!prev[6]&&screen==='setup'){const start=$('start');if(start&&!start.hidden&&!start.disabled)start.click();return}
 if(state[5]&&!prev[5]&&screen==='setup'){const panel=document.querySelector('.j-slot[data-seat="'+seat+'"]'),popup=panel?.querySelector('.j-ability-popup:not([hidden])');if(popup)popup.querySelector('.j-popup-close')?.click();else if(panel?.querySelector('.j-ready')?.getAttribute('aria-pressed')==='true')panel.querySelector('.j-ready').click();else leaveDevice(seat);return}
 if((state[5]&&!prev[5])||(state[6]&&!prev[6]))padBack()
}
function arenaPadBack(gamepads){
 if(roundEnding?.shown){for(const p of gamepads){if(!p)continue;const v=[padButton(p,0),padButton(p,14),padButton(p,15),padButton(p,9)],key='result:'+p.index,old=padArenaState.get(key)||[true,true,true,true];padArenaState.set(key,v);const btns=[...roundPanel.querySelectorAll('button')];if(v[1]&&!old[1])btns[(btns.indexOf(document.activeElement)+2+3)%3].focus();if(v[2]&&!old[2])btns[(btns.indexOf(document.activeElement)+1+3)%3].focus();if(v[0]&&!old[0]){(btns.includes(document.activeElement)?document.activeElement:btns[0]).click();return true}if(v[3]&&!old[3]&&!onlineActive){back();return true}}return false}

 for(const p of gamepads){if(!p)continue;const pressed=padButton(p,9),previous=padArenaState.get(p.index)||false;padArenaState.set(p.index,pressed);if(pressed&&!previous&&!onlineActive){back();return true}}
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
 ctx.globalAlpha=.76*fade;if(mapGeometry){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);ctx.drawImage(tex,-w/2,-h*.19,w,h);ctx.restore();continue}const platform=activePlatforms(mapGeometry).find(v=>v.id===p.platformId),surface=platform?platformTop(platform,p.x):f;if(Number.isFinite(surface)&&(!mapGeometry||surface<mapGeometry.water))ctx.drawImage(tex,p.x-w/2,surface-h*.19,w,h);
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
// Visual manifest: Bopl_Foguete_Controlavel(1).zip, dados/animacoes.json and sprites.json.
// Game-only animation timings; existing web arcade motion remains independent.
const ROCKET_TIMING=Object.freeze({cooldown:4,enterTicks:18,settleTicks:18,returnTicks:5,steerTicks:6,spriteTicks:5});
const ROCKET_ART=Object.freeze({cast:{x:.5399098992347717,y:.2846935987472534,ppu:60},body:{x:.5,y:.5,ppu:60},flame:{x:.5,y:0,ppu:55},fx:{x:.48893895745277405,y:.3970000147819519,ppu:20}});
function rocketFlameFrame(age,releaseAge){
 const tick=Math.max(0,Math.floor((releaseAge===undefined?age:releaseAge)*60+1e-7));
 return tick<10?Math.floor(tick/5):2+Math.floor((tick-10)/5)%5
}
function rocketCastOrigin(b){
 const nx=b.grounded&&Number.isFinite(b.nx)?b.nx:0,ny=b.grounded&&Number.isFinite(b.ny)?b.ny:-1;
 const offset=b.r*2.4;
 return {x:b.x+nx*offset,y:b.y+ny*offset,dx:nx,dy:ny,goalX:nx,goalY:ny,spriteAngle:Math.atan2(ny,nx)+Math.PI/2}
}
const ROCKET_CLIPS=Object.freeze({
 enter:[0,1,2],enterToIdle:[3,4,5],idle:[6],
 idleToRight:[7,8],right:[8],rightToIdle:[7,9],
 idleToLeft:[11,12],left:[12],leftToIdle:[11,10]
});
function rocketActive(b){return b.rocketPhase==='enter'||b.rocketPhase==='fly'||b.rocketPhase==='return'}
function setRocketClip(b,name){b.rocketClip=name;b.rocketClipClock=0}
function rocketCastFrame(b){
 const frames=ROCKET_CLIPS[b.rocketClip]||ROCKET_CLIPS.idle;
 return frames[Math.min(frames.length-1,Math.floor((b.rocketClipClock||0)*60/(b.rocketClip==='idle'?5:6)+1e-7))]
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
 if(showEffect&&b.rocket)spawnRocketSceneEffect(b.rocket,b.rocket.r||b.r);
 b.rocket=null;b.rocketPhase='idle';b.rocketClock=0;b.rocketClipClock=0;b.rocketClip='idle';chargeAbilitySlot(b,24,ROCKET_TIMING.cooldown);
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
  p.visualFrame=Math.min(5,(p.visualFrame||0)+1)
 }
}

// Cartoon movement easing in screen space, not a physical propulsion model.
function easeArcadeMovement(p,dt,d){
 // Canvas arcade animation: blend the display heading over a wide arc
 // without shrinking the sprite's movement during a reversal.
 if(d&&Math.hypot(d.x,d.y)>.2){
  const magnitude=Math.hypot(d.x,d.y);p.goalX=d.x/magnitude;p.goalY=d.y/magnitude;
 }else if(!Number.isFinite(p.goalX)){p.goalX=p.dx;p.goalY=p.dy}
 const current=Math.atan2(p.dy,p.dx),target=Math.atan2(p.goalY,p.goalX);
 let delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 if(Math.abs(Math.abs(delta)-Math.PI)<.00001)delta=(p.arcSide||1)*Math.PI;
 else if(Math.abs(delta)>.001)p.arcSide=Math.sign(delta);
 const angle=current+Math.max(-dt*2.5,Math.min(dt*2.5,delta));
 p.dx=Math.cos(angle);p.dy=Math.sin(angle);p.spriteAngle=angle+Math.PI/2;
}
// Guided and released versions share a swept contact path. Interactions
// change the travelling body's velocity, not just its rendered direction.
function stepRocketFlight(p,dt,map,w,h,ground,free){
 if(p.burst)return 'scene';
 const u=map?.scale||p.r/.76,rad=.65*p.r/.76,v=18*u;
 if(!Number.isFinite(p.vx+p.vy)){p.vx=p.dx*v;p.vy=p.dy*v}
 if(!free){
  const speed=Math.max(12*u,Math.hypot(p.vx,p.vy));
  p.vx=p.dx*speed;p.vy=p.dy*speed
 }else{
  const thrust=Math.min(200*u*dt,Math.max(0,120*u-p.vx*p.dx-p.vy*p.dy));
  p.vx+=p.dx*thrust;p.vy+=p.dy*thrust
 }
 for(const hole of blackHoles)if(!hole.blink){
  const g=arenaHoleField(hole,p.x,p.y,u,{mass:5});p.vx+=g.x*dt;p.vy+=g.y*dt
 }
 const n=Math.min(64,Math.max(1,Math.ceil(Math.hypot(p.vx,p.vy)*dt/Math.max(.5,rad*.42))));
 const islands=activePlatforms(map);
 p.age+=dt;
 for(let i=0;i<n;i++){
  p.x+=p.vx*dt/n;p.y+=p.vy*dt/n;
  if(p.y+rad>=(map?.water??ground)){
   if(map&&map.biome!==2)emit(arenaWorld(),'splash',{x:p.x,y:map.water},4*u,.47);
   return 'scene'
  }
  if(islands.some(v=>nearestSurface(v,rad,p.x,p.y).gap<=0))return 'scene';
  if(bodies.some(b=>tangible(b)&&!platformHurtboxOff(b)&&b.seat!==p.seat&&Math.hypot(b.x-p.x,b.y-p.y)<=b.r+rad))return 'scene';
  for(const o of actionState.items)if(tangible(o)&&Math.hypot(o.x-p.x,o.y-p.y)<=o.r+rad){
   if(o.type==='cloud'){ignite(arenaWorld(),p,rad);continue}
   if(o.type==='clone'){o.gone=true;return 'scene'}
   if(['mine','grenade','smoke','boulder'].includes(o.type))return 'scene'
  }
 }
 const margin=free?3*p.r:0;
 return p.x< -margin||p.x>w+margin||p.y< -margin||p.y>h+margin?'outside':'visible'
}
function stepRocketObject(p,dt,input,map,w,h,ground){
 const x=Number(!!input.right)-Number(!!input.left),y=Number(!!input.down)-Number(!!input.up);
 const cursor=input.rocketPointer,d=input.rocketDirection||((x||y)?{x,y}:cursor?{x:cursor.x-p.x,y:cursor.y-p.y}:null);
 p.turn=d&&Math.abs(d.x)>.2?Math.sign(d.x):0;
 advanceRocketVisual(p,dt,p.turn);easeArcadeMovement(p,dt,d);
 return stepRocketFlight(p,dt,map,w,h,ground,false)
}
function detachRocketVisual(b){
 const p=b.rocket;if(!p)return;
 p.seat=b.seat;p.color=b.color;p.r??=b.r;p.releaseAge=0;
 releasedRockets.push(p);b.rocket=null
}
function stepReleasedRocketVisuals(dt,w,h,map,ground){
 for(let i=releasedRockets.length-1;i>=0;i--){
  const p=releasedRockets[i];
  if(p.blink){p.blink=Math.max(0,p.blink-dt);continue}
  if(p.magnetOwner!=null)continue;
  p.releaseAge+=dt;advanceRocketVisual(p,dt,0);
  const result=stepRocketFlight(p,dt,map,w,h,ground,true);
  if(result==='scene')spawnRocketSceneEffect(p,p.r);
  if(result!=='visible')releasedRockets.splice(i,1)
 }
}
function updateRocket(b,held,input,dt,map,w,h,ground){
 
 const pressed=held&&b.abilityPressed;
 if(pressed&&b.rocketPhase==='idle'&&b.loadout?.includes(24)&&b.bowPhase==='idle'&&window.jellyBoplAirClips?.rocket){
  b.rocketPhase='enter';b.rocketClock=0;setRocketClip(b,'enter');
  // SparkShot.OnEnterAbility preserves the airborne velocity channels.
  ensureMotion(b);b.rocketEnterGrounded=b.grounded;syncMotion(b)
 }
 // SparkShot.OldUpdate: request the idle clip and call Finish afterward.
 // Button release is not a collision or an explosion event.
 if(b.rocketPhase==='return'){
  b.rocketClock+=dt;b.rocketClipClock+=dt;
  if(b.rocketClock+1e-9>=ROCKET_TIMING.returnTicks/60)finishRocket(b,false);
  return
 }
 // SparkShot.OldUpdate skips state 0 (the initial enter animation).
 if(b.rocketPhase==='fly'&&b.rocket?.blink){
  b.rocket.blink=Math.max(0,b.rocket.blink-dt);
  if(held)return
 }
 if(b.rocketPhase==='fly'&&!held){
  detachRocketVisual(b);b.rocketPhase='return';b.rocketClock=0;setRocketClip(b,'idle');return
 }
 if(b.rocketPhase==='enter'){
  b.rocketClock+=dt;b.rocketClipClock+=dt;
  if(b.rocketClock+1e-9>=ROCKET_TIMING.enterTicks/60){b.rocketPhase='fly';b.rocketClock=0;setRocketClip(b,'enterToIdle');b.rocket={...rocketCastOrigin(b),r:b.r,seat:b.seat,color:b.color,age:0,turn:0,visualClip:'left',visualFrame:0,visualClock:0};tone('propel')}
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
function spawnRocketSceneEffect(p,r){tone('blast');ignite(arenaWorld(),p,r*6);rocketEffects.push({x:p.x,y:p.y,age:0,size:r*15,pendingRound:true})}
function resolveRocketRoundEvents(){
 for(const e of rocketEffects){if(!e.pendingRound)continue;e.pendingRound=false;
  if(mapGeometry)for(const p of activePlatforms(mapGeometry)){if(nearestSurface(p,e.size*.5,e.x,e.y).gap<=0)nudgeIslandForEffect(p,e,mapGeometry.scale)}
  for(const b of bodies){if(tangible(b)&&!platformHurtboxOff(b)&&Math.hypot(b.x-e.x,b.y-e.y)<=e.size/2+b.r)eliminateRoundPlayer(b,false,'rocket')}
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
 const size=p.size,h=size*399/409;ctx.drawImage(atlas,(frame%5)*409,Math.floor(frame/5)*399,409,399,p.x-size*ROCKET_ART.fx.x,p.y-h*(1-ROCKET_ART.fx.y),size,h)}
}
// Jelly gameplay: landing or leaving a platform must not cancel an active
// cast. Only updateRocket handles its normal release/return/end lifecycle.

function drawRocketCast(b){
 if(!rocketActive(b))return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'rocketCast');if(!atlas)return false;
 const frame=rocketCastFrame(b),scale=mapGeometry?mapGeometry.scale*(b.sizeFactor||1)/60:b.r*2.35/130,fw=236,fh=226;
 ctx.save();const v=visualPosition(b);ctx.translate(v.x,v.y);if(mapGeometry&&b.grounded)ctx.rotate(Math.atan2(b.nx,-b.ny));if(b.facing<0)ctx.scale(-1,1);ctx.drawImage(atlas,(frame%4)*fw,Math.floor(frame/4)*fh,fw,fh,-fw*scale*ROCKET_ART.cast.x,-fh*scale*(1-ROCKET_ART.cast.y),fw*scale,fh*scale);ctx.restore();return true
}
function drawRocketObjects(){
 for(const b of [...bodies,...releasedRockets.map(p=>({rocket:p,seat:p.seat,color:p.color,r:p.r}))]){const p=b.rocket;if(!p||p.blink)continue;const atlas=window.jellyPlayerAtlas?.(b.seat,'rocket');if(!atlas)continue;
 const frame=arcadeRocketFrame(p),scale=mapGeometry?p.r/.76/60:b.r*2.35/130,fw=150,fh=123;
 ctx.save();const v=visualPosition(p);if(!prefs.reduce)drawJet(ctx,p,v);ctx.translate(v.x,v.y);ctx.rotate(visualSpriteAngle(p));const flame=window.jellyBoplAirClips?.rocketFlame;
 if(flame){const k=rocketFlameFrame(p.age,p.releaseAge),stretch=p.releaseAge===undefined?1:1.4,flameScale=scale*ROCKET_ART.body.ppu/ROCKET_ART.flame.ppu,ww=236*flameScale*.65,hh=230*flameScale*stretch;ctx.save();ctx.translate(0,fh*scale*.39);ctx.rotate(Math.PI);ctx.drawImage(flame,(k%4)*236,Math.floor(k/4)*230,236,230,-ww*ROCKET_ART.flame.x,-hh,ww,hh);ctx.restore()}
 ctx.drawImage(atlas,(frame%3)*fw,Math.floor(frame/3)*fh,fw,fh,-fw*scale/2,-fh*scale/2,fw*scale,fh*scale);
 ctx.restore()}
}

 // Dash: parameters recovered from sharedassets0.assets #2171 and Ability #2204,
 // Dash.performDash uses a center ray against the full rounded island.
 const DASH=Object.freeze({id:3,pause:.01,length:13,updates:2,cooldown:4,leaveSpeed:60,smearBase:4.1,smearScaling:.2});
 function dashCircleHit(x,y,dx,dy,cx,cy,r,max){
 const ox=x-cx,oy=y-cy,proj=ox*dx+oy*dy,c=ox*ox+oy*oy-r*r;
 if(c<=0)return proj<0||c<-.001?0:Infinity;
 const disc=proj*proj-c;if(disc<0)return Infinity;
 const t=-proj-Math.sqrt(disc);return t>=0&&t<=max?t:Infinity
}
function dashAim(raw){
 const x=raw?.x||0,y=raw?.y||0,m=Math.hypot(x,y);
 return m>=.4?{x:x/m,y:y/m}:{x:0,y:-1}
}
function dashWaitComplete(counter){return counter>2}
function dashWaterDistance(y,dy,water,max){return dy>0&&y+dy*max>water?Math.max(0,(water-y)/dy):max}
 function dashActive(b){return !!b.dash}
 function dashInput(input,pointer,b,pad){
  if(pad?.direction)return pad.direction;
  if(pointer){const x=pointer.x-b.x,y=pointer.y-b.y,m=Math.hypot(x,y);if(m>1)return {x:x/m,y:y/m}}
  return {x:Number(!!input.right)-Number(!!input.left),y:Number(!!input.down)-Number(!!input.up)}
 }
 function performDash(b,map,w,ground){
  const d=b.dash,u=map?.scale||b.r/BOPL_PHYSICS.radius,range=DASH.length*u;
  d.phase='smear';d.counter=0;d.distance=range;d.surface=null;d.trainingFloor=false;
  clearMotion(b);
  for(const p of activePlatforms(map)){
   const t=rayCapsule(d.x,d.y,d.dir.x,d.dir.y,p);
   if(t<d.distance){d.distance=t;d.surface={id:p.id,u:nearestSurface(p,b.r,d.x+d.dir.x*t,d.y+d.dir.y*t).u}}
  }
  if(!map&&d.dir.y>0){const t=(ground-b.r-d.y)/d.dir.y;if(t>=0&&t<d.distance){d.distance=t;d.trainingFloor=true}}
  if(!d.surface&&map)d.distance=dashWaterDistance(d.y,d.dir.y,map.water,d.distance);
  if(!map){const t=d.dir.x>0?(w-b.r-d.x)/d.dir.x:d.dir.x<0?(b.r-d.x)/d.dir.x:Infinity;if(t>=0&&t<d.distance){d.distance=t;d.trainingFloor=false}}
  // The web engine has no generic collision callback table. Apply existing
  // projectile/explosion rules on the swept path before its first wall.
  const hits=[];
  for(const p of bowShots)if(p.seat!==b.seat&&!p.stuck){
   const t=dashCircleHit(d.x,d.y,d.dir.x,d.dir.y,p.x,p.y,b.r*1.25,d.distance);if(Number.isFinite(t))hits.push({t,kind:'arrow',p})
  }
  for(const e of rocketEffects)if(e.pendingRound){
   const t=dashCircleHit(d.x,d.y,d.dir.x,d.dir.y,e.x,e.y,e.size/2+b.r,d.distance);if(Number.isFinite(t))hits.push({t,kind:'rocket',p:e})
  }
  hits.sort((a,b)=>a.t-b.t);
  if(hits.length){
   const h=hits[0];b.x=d.x+d.dir.x*h.t;b.y=d.y+d.dir.y*h.t;resetVisual(b);
   if(h.kind==='arrow'){const i=bowShots.indexOf(h.p);if(i>=0)bowShots.splice(i,1);bowBursts.push({x:b.x,y:b.y,color:b.color,age:0,r:b.r})}
   b.dash=null;eliminateRoundPlayer(b,false,h.kind)
  }
 }
 function finishDash(b,map,w,ground){
  const d=b.dash,u=map?.scale||b.r/BOPL_PHYSICS.radius;
  const p=d.surface&&activePlatforms(map).find(v=>v.id===d.surface.id);
  if(p){attachSurface(b,p,surfaceAt(p,b.r,d.surface.u));b.detachId=null;b.detachTime=0}
  else {b.x=Math.max(b.r,Math.min(w-b.r,d.x+d.dir.x*d.distance));b.y=d.y+d.dir.y*d.distance;if(d.trainingFloor)b.y=ground-b.r}
  b.grounded=false;b.platformId=null;b.surfaceSpeed=0;b.surfaceDirection=0;b.surfaceInputKey='';
  // Dash.ExitAbility halves exit speed in space. The cast itself keeps its range.
  const exit=DASH.leaveSpeed*u*(map?.biome===2?.5:1);
  b.selfVx=d.dir.x*exit;b.selfVy=d.dir.y*exit;b.externalVx=b.externalVy=0;syncMotion(b);
  b.facing=d.dir.x<0?-1:1;b.animState=b.vy<0?'jump':'fall';b.animClock=0;b.trailX=null;b.trailPos=null;
  b.dash=null;resetLineAfterDash(b);resetVisual(b);
 }
 function updateDash(b,held,raw,dt,map,w,ground){
  
  const pressed=held&&b.abilityPressed;
  if(pressed&&!b.dash&&b.loadout?.includes(DASH.id)&&b.bowPhase==='idle'&&!rocketActive(b)){
   b.dash={phase:'anticipation',elapsed:0,dir:dashAim(raw),x:b.x,y:b.y,counter:0,distance:0};
   chargeAbilitySlot(b,3,DASH.cooldown+SIM_DT);b.grounded=false;b.platformId=null;b.detachId=null;b.detachTime=0;
   b.surfaceSpeed=0;b.surfaceInputKey='';b.surfaceDirection=0;b.nx=0;b.ny=-1;clearMotion(b);resetVisual(b);dashWhoosh();return true
  }
  const d=b.dash;if(!d)return false;
  if(d.phase==='anticipation'){
   if(Math.hypot(raw?.x||0,raw?.y||0)>.4)d.dir=dashAim(raw);
   d.elapsed+=dt;if(d.elapsed>=DASH.pause)performDash(b,map,w,ground)
  }else if(dashWaitComplete(d.counter)){finishDash(b,map,w,ground)}else d.counter++;
  return true
 }
 // Canvas recreation of anticipation and stretched smear from the supplied
 // sprite geometry. Material is derived from each player's chosen color.

 // Browser-sized RGBA derivatives of the supplied Dash anticipation (1150)
 // and smear (532), keeping the Unity sprite pivots and original aspect ratio.
 const dashSprites=Object.fromEntries(Object.entries({"anticipation":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABoCAMAAAA5FQVnAAAAYFBMVEUAaAAAKwAAGwAAqgAAzAAAAAAA/gAAAwAA5wAAAAAAFwAA1wAASAAAKAAApwAAtwAAZgAAAQAAyAAAAAAAAAAAAwAAAAAANwAAdwAAiQAAlgAAVwAA/wAAFwAAlwAAWAAZ5XnDAAAAIHRSTlMMFV8GBQD++P2u+v7+/v7+/s/9jU8tcv3+/v7+ARMGCGqQbhgAAALMSURBVHja7ZjbcqMwDIbJ7hbZxmeMbSBJ3/8tF0i3DSQkwqGzvfA/k5sw6MOSLFku3r5Zxc8CNM7Xk7xrdgc0noLgOrajYi+A+mY/wMlR1suqvFLV9Yy6Yh+AN1yS8kakFca/Djh46G25IsmNP78GcIavmh+lgmleABS1kOUTdcwnAxrDSflUFafvaYAGYomSpucUwAG6ssQSjtsBJ9OWaPF6M+BI9Szpb1N0tvG43wqo+cxcVMv8FDMmCb+2Afz8/TIyMluJgoUDpXnfAnCw+GILlxX1F8d0IJbu690GwMHomzDC+BdhE7gFZj+rHtcTwdINgHpyELHkeglT1rJ2+n642K9aATDZH36hwQM+HKS40J91NAIb3COHJxKEKisr9WBdtNNzOVSUtkYD/L8MqjQA8M6SalCA8BFfEIEND0BEe5VkFtAA87WFqziaYuzy0xf7o9jA/XJgq4dXRIMENHC9h8jkig+psUBzzvWiA9mxZ3CHBPhwUzBljLrn4ZIvSt2vF7FGAmr9oOoQJfVKFeywALpe5brBWyxwcbdNSCSgMCtdrFICejmGtrrfoSlyBbDiY8HiwwaHB1QrbUU/bgpYQLMGKJ80aGyQ1wFPFL8boD0WoNIAHAko8KeJuQKyVPwxMck+YdhiR3kSQMEBCXAsLcb0DV2ubQpAeCzgmBQEC/ie7NlOHloDnIxMyKEt5yLP91nAKuC0ea/ZOzn68OjINtaj+2ffB4ffWpAt9nu6dT440rDJ/nnzAFLQQPD2i4QZ7TcVuDgkT5nHmmEaQ8vqc+qc7OHpHChfm/QbKjry2Lx78TLEma8z+tL37WD+/PJty9FRxlu7WAexMZja7XQhVfyihoW+75StSKWUjJwZ6lCvYm/UTo1zng4cBsbQ4dPf97yzKw7JF4k/7FozAzIgAzIgAzIgAzIgAzIgAzIgAzIgAzIgA/4z4C8UsOHAK0qN3AAAAABJRU5ErkJggg==","smear":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABoCAMAAAA5FQVnAAAAYFBMVEUAmAAAIAAApQAAXwAAzQAAnAAADAAAsQAAyQAAXAAAXwAAbQAABQAAAAAA/wAAAAAA/QAA5gAA2QAA2QAA5QAA4gAAyAAAuAAAyQAA0wAA2gAAxQAAuQAAqAAA2AAAiQAfNmiEAAAAIHRSTlMzHVglmfRdms1doOafxgEA/vj7js+x+kxrdKtY/f7N/RUsGQ8AAASzSURBVHja7Znrdps6EIVBCIOdnh4kO4pLQX7/t+xcJAyEy8hp1uoPZjWuvRLvjxkJJO3J/v/myP4xQP6MbwDkRVFkIeBt/ncB+VM8iZGlyX8MwYz9SskAJA+qv0fBkN0kMtHlkzyq3n+FuDNjH5HJLh/l74M6I+53zqIovgaI8qR6HYIZgFDbQ5EJyhPkWVhjDBBCAOH1DIpMfVBxWP19CD1CqA1CJtFn+fZ9Fi0hdgjZrj5c/kj+FoMIEQGE/BVAXkT9diIeog0IIqzN1mxXP8jfPImaEPi+9rdQKCCs3Q9bgEIpFfRBznszDVtTqSiJu1IrhA1AnkV9unTronLTNKjvHCfCOawVKdsqkLrra0v6IOg622CYhv8jACEwCY2ERAAUaKTfWMcAGwHWNkTwvtYtFikNgAlo3baeBxYU4YpRmV9Rn2tlbV3XbauBkCcBsECtrr3lqiOAtOkFCoQZcKVc7X2rgZACyM+UgK+ds1x1GAQqEgJI1lmaSxbeW/+uK63OKQClKtD3lnWw9l3XoTj+WNfhJyyTRYQ1twoBuRyACaB+CJxFfd93kA0AIJmePiEAfwc/ZaUrJQYUUCFMgKQDoyvLsociOZxQMwBEWWqtTuIMcgUpe766AfB4lB0DSH8EwBEqa13JASdIAApkmhUAJDMFNK7zujrLAZXWqL8EsDAcj8ccYDvrq4VRzlYmaaXr4UYaA5wBWQSUM4CBuaovYsClqv0SAET7FQB8qMWAEwD4/poCsEZPgJsCjPWXkxhQh0fbE+DmgM5OAfAvBRAfEE9Az4BhDNwc0Ng3MeDNxafyAIjTKABY/0VA/qO0Zg5wri8R4BjQjQBNABhxBgBoPgO6HgFcrdLFZ9SwwsGLPINH+NqIAM9nuIE7fDhBLmEEzOjv0gDNMwICV4A+ADq+B8zkr14G8B6Cx7lnAKw9E/W4GRAD/iub+dcpcFEjWpxks/gCgMPyMmmsNd8EsHFXtwgwcsBjGWCsGW3vPvPl98EmoFkLlwAwa4BmPUwC4G15lpgt/cZ0FznANelhy4QFx5lkfdhYSAE5rgfpCbjyhxxQ2tQU4MQj3hflzzU5AeDlgOJ0BoBNTMBXF/HOLj9VvO+S6xvfVuc0QAoB9HHnmCfuTY0R69/gjJMEONPuXUgwWKB2cfe+un0/0wHKSAh80gT9sxzwMz/xCeq2j6CzsoeT8uIJauuMpiPBbMuTPh5jz8mnzOGUbNbV8ajftnQQT7MSyEiAb95WEYPrwlbCcgKbB3E66bdjE8dMNxksj2bIqlWx4VUU6kPp6OXczEIEedJXKtkvCm4L2iHR65qJ355+lFqxQjb9IvKjyDBqP9tp0bYLph0mkFoiSuFJmJl2I9vxF9qOq97sjmcXCDgUK64mOoIbpuOu6zjYmmjLEoNRg79MrunLxiz6jkAYEFd9vU7s68Fafi0Dsq4DYmqNX4P9/nvXfheY4wo7E/eZuc8tBEEDYdfeR/tdcfMDIXe6crx2bB5g9b/coKD2DSLmDRaV/b0WSzFtEA09IkEbStYk+tzjEsoLAdT5K6ZtOmGfTpjBzyKCSLqQdxr/uWbpATgAB+AAHIADcAAOwAF4Nf4A2Dhali/Y8nEAAAAASUVORK5CYII="}).map(([k,v])=>{const img=new Image();img.src='data:image/png;base64,'+v;return [k,img]}));
 const dashTintCache=new Map();
 function dashTintSprite(name,color){
  const key=name+':'+color;if(dashTintCache.has(key))return dashTintCache.get(key);
  const img=dashSprites[name];if(!img?.complete||!img.naturalWidth)return null;
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle=color;g.fillRect(0,0,1,1);const rgb=g.getImageData(0,0,1,1).data;g.clearRect(0,0,c.width,c.height);g.drawImage(img,0,0);
  const im=g.getImageData(0,0,c.width,c.height),a=im.data;
  for(let i=0;i<a.length;i+=4){const shade=a[i+1]/255;a[i]=rgb[0]*shade;a[i+1]=rgb[1]*shade;a[i+2]=rgb[2]*shade}
  g.putImageData(im,0,0);dashTintCache.set(key,c);return c
 }
 function dashWhoosh(){tone('dash')}
  function drawDash(b){
  const d=b.dash;if(!d)return false;
  const u=mapGeometry?.scale||b.r/BOPL_PHYSICS.radius,r=b.r;
  ctx.save();ctx.translate(d.x,d.y);
  const sprite=dashTintSprite(d.phase==='anticipation'?'anticipation':'smear',b.color),sw=239*u/60,sh=258*u/60;
  if(sprite){
   if(d.phase==='anticipation')ctx.drawImage(sprite,-sw*.5127633,-sh*(1-.7532034),sw,sh);
   else{const stretch=d.distance/(DASH.smearBase*u);ctx.rotate(Math.atan2(d.dir.y,d.dir.x)+Math.PI/2);ctx.drawImage(sprite,-sw*.5,-sh*stretch,sw,sh*stretch)}
   ctx.restore();return true
  }
  if(d.phase==='anticipation'){
   ctx.fillStyle=b.color;ctx.strokeStyle='#263846';ctx.lineWidth=Math.max(1,r*.07);
   ctx.beginPath();ctx.ellipse(0,0,r*1.55,r*1.38,0,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.beginPath();ctx.moveTo(-r*.92,-r*.35);ctx.lineTo(-r*.18,0);ctx.lineTo(-r*.58,-r*.6);ctx.moveTo(r*.92,-r*.35);ctx.lineTo(r*.18,0);ctx.lineTo(r*.58,-r*.6);ctx.moveTo(-r*.3,r*.42);ctx.quadraticCurveTo(0,r*.13,r*.3,r*.42);ctx.stroke()
  }else{
   const len=Math.max(.1,d.distance),stretch=len/(DASH.smearBase*u),materialStretch=stretch*DASH.smearScaling;
   ctx.rotate(Math.atan2(d.dir.y,d.dir.x)+Math.PI/2);
   const g=ctx.createLinearGradient(-r*1.55,0,r*1.55,0);g.addColorStop(0,b.color);g.addColorStop(.48,b.color);g.addColorStop(1,b.color);
   ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-r*.32,-len*.12,-r*1.55,-len*.42,-r*1.55,-len*.72);ctx.quadraticCurveTo(-r*1.55,-len,0,-len);ctx.quadraticCurveTo(r*1.55,-len,r*1.55,-len*.72);ctx.bezierCurveTo(r*1.55,-len*.42,r*.32,-len*.12,0,0);ctx.fill();
   ctx.globalAlpha=.16;ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,r*.3);ctx.beginPath();ctx.moveTo(-r*.65,-len*.28);ctx.quadraticCurveTo(-r*1.1,-len*.6,-r*.55,-len*(.88-Math.min(.08,materialStretch*.02)));ctx.stroke()
  }
  ctx.restore();return true
 }
 
function updateBow(b,input,held,dt,pointer=null){
 
 if(!b.bowEquipped||!window.jellyBoplAirClips?.bow)return;
 const pressed=held&&b.abilityPressed,released=!held&&b.bowPhase==='draw';
 if(pressed&&b.bowPhase==='idle'&&!rocketActive(b)){tone('bowPull');b.bowPhase='draw';b.bowClock=0;b.bowPendingRelease=false;b.bowLockedCharge=0;b.bowAim=b.facing<0?Math.PI:0;beginBowMotion(b)}
 if(b.bowPhase==='draw'){
  const x=Number(!!input.right)-Number(!!input.left),y=Number(!!input.down)-Number(!!input.up);
  if(pointer){const dx=pointer.x-b.x,dy=pointer.y-b.y;if(Math.hypot(dx,dy)>1)b.bowAim=Math.atan2(dy,dx)}else if(x||y)b.bowAim=Math.atan2(y,x);
  b.bowClock+=dt;
  if(released&&!b.bowPendingRelease){b.bowPendingRelease=true;b.bowLockedCharge=b.bowClock}
  if(b.bowPendingRelease&&b.bowClock>=BOW_TIMING.minDraw){b.bowPendingRelease=false;const a=b.bowAim,u=mapGeometry?.scale||b.r/.76,gameSpeed=bowGameSpeed(b.bowLockedCharge);tone('bowShot');bowShots.push({seat:b.seat,x:b.x+Math.cos(a)*b.r*2.6,y:b.y+Math.sin(a)*b.r*2.6,a,age:0,u,vx:Math.cos(a)*gameSpeed*u+(b.vx||0),vy:Math.sin(a)*gameSpeed*u+(b.vy||0),stuck:null});const own=bowShots.filter(p=>p.seat===b.seat);if(own.length>20)bowShots.splice(bowShots.indexOf(own[0]),1);b.bowReleaseGround=b.grounded;b.bowPhase='release';b.bowClock=0;chargeAbilitySlot(b,16,BOW_TIMING.cooldown)}
 }else if(b.bowPhase==='release'){b.bowClock+=dt;if(b.bowClock>=(b.bowReleaseGround?BOW_TIMING.groundRelease:BOW_TIMING.release)){b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false}}
}
// Virtual arrow behavior adapted from Arrow.UpdateSim, Arrow.OnCollide and
// Arrow.RepositionOnParent in the supplied Unity assembly. The projectile
// follows the arena's arcade gravity; exact fixed-point integration is not ported.
function advanceArrow(p,dt,map,worldWidth,ground){
 if(p.stuck){
  const platform=activePlatforms(map).find(v=>v.id===p.stuck.id);
  if(platform){const c=Math.cos(platform.angle),s=Math.sin(platform.angle);const k=(platform.sizeFactor||1)/(p.stuck.scale||1);p.x=platform.x+(p.stuck.x*c-p.stuck.y*s)*k;p.y=platform.y+(p.stuck.x*s+p.stuck.y*c)*k;p.a=platform.angle+p.stuck.angle}
  else if(p.stuck.id!==null)p.stuck=null;
  if(p.stuck)return 'stuck'
 }
 p.age+=dt;
 // Game-world units only; gravity uses Jelly's existing simulation convention.
 p.vy+=40*(map?.gravity??1)*(map?.scale||p.u)*dt;
 if(Math.hypot(p.vx,p.vy)>.001)p.a=Math.atan2(p.vy,p.vx);
 const ox=p.x,oy=p.y,dx=p.vx*dt,dy=p.vy*dt;
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,p.u*.2)));
 for(let j=1;j<=steps;j++){
  p.x=ox+dx*j/steps;p.y=oy+dy*j/steps;
  const platform=activePlatforms(map).find(v=>nearestSurface(v,0,p.x,p.y).gap<=0);
  if(platform){
   const contact=nearestSurface(platform,0,p.x,p.y);
   p.x=contact.x;p.y=contact.y;
   const c=Math.cos(platform.angle),s=Math.sin(platform.angle),x=p.x-platform.x,y=p.y-platform.y;
   p.stuck={id:platform.id,x:x*c+y*s,y:-x*s+y*c,angle:p.a-platform.angle};
   p.stuck.scale=platform.sizeFactor||1;
   emit(arenaWorld(),'dust',p,1.7*p.u,.24,{angle:p.a,seat:p.seat});
   p.vx=p.vy=0;return 'stuck'
  }
  if(!map&&p.y>=ground){p.y=ground;p.stuck={id:null};p.vx=p.vy=0;return 'stuck'}
  if(p.x<-p.u*5||p.x>worldWidth+p.u*5||p.y<-p.u*5||p.y>(map?.water??ground)+p.u*2)return 'outside';
  const hit=bodies.find(b=>tangible(b)&&!platformHurtboxOff(b)&&b.seat!==p.seat&&Math.hypot(b.x-p.x,b.y-p.y)<b.r*1.25);
  if(hit)return hit
 }
 return 'flying'
}
function updateBowShots(dt){
 for(let i=bowShots.length-1;i>=0;i--){
  const p=bowShots[i];if(p.spent){bowShots.splice(i,1);continue}if(p.blink){p.blink=Math.max(0,p.blink-dt);continue}if(p.magnetOwner!=null||mapGeometry?.platforms[p.stuck?.id]?.phased)continue;const result=advanceArrow(p,dt,mapGeometry,width,floor());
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
 const scale=mapGeometry?mapGeometry.scale*(b.sizeFactor||1)/60:b.r*2.35/130,fw=470,fh=507;
 ctx.save();const v=visualPosition(b);ctx.translate(v.x,v.y);ctx.rotate(b.bowAim+Math.PI/2);ctx.drawImage(atlas,frame%6*fw,Math.floor(frame/6)*fh,fw,fh,-fw*scale/2,-fh*scale/2,fw*scale,fh*scale);ctx.restore();return true
}
function drawBowShots(){
 for(const p of bowShots){if(p.blink||p.spent||mapGeometry?.platforms[p.stuck?.id]?.phased)continue;const atlas=window.jellyPlayerAtlas?.(p.seat,'bow');if(!atlas)continue;const scale=p.u/60;ctx.save();const v=visualPosition(p);ctx.translate(v.x,v.y);ctx.rotate(p.a+Math.PI/2);ctx.drawImage(atlas,5*470,2*507,470,507,-235*scale,-253.5*scale,470*scale,507*scale);ctx.restore()}
 for(const p of bowBursts){const t=p.age/.28;ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle=p.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(1+t*2),0,Math.PI*2);ctx.stroke();ctx.restore()}
}
// Screen-space loadout indicators stay upright on every surface.
// Empty slots are visible as muted rings; an equipped icon greys out while busy.
const abilityHudImages=new Map();
for(const id of Object.keys(ABILITIES))getHudImage(Number(id));
function getHudImage(id){
 if(id===null)return null;
 if(!abilityHudImages.has(id)){const img=new Image();img.src='./assets/menu/ability-'+id+'.png';abilityHudImages.set(id,img)}
 return abilityHudImages.get(id)
}
// ControlPlatform texture #206 and AnimationData #2080 from the supplied archive.
// Atlas order: sprite IDs 705,741,777,812,845,874,899; original 262x158,
// 60 pixels/unit. Compact source-derived 87x53 frames retain the silhouettes.
// grabGround = [705:5 ticks,741:5 ticks]. groundPositions contains signed
// direction markers; the direction-to-pose selection below is a web adaptation.
// Shared decoded asset promise: the lobby loader and arena use the same
// images. Do not advance a local round before the lobby has loaded them.
let arenaClipsPromise=null;
function loadArenaClips(){
 if(arenaClipsPromise)return arenaClipsPromise;
 const load=async(name,w,h)=>{const im=new Image();im.src='./'+name+'.png';await im.decode();if(im.naturalWidth!==w||im.naturalHeight!==h)throw Error('Dimensões inválidas: '+name);return im};
 arenaClipsPromise=Promise.all([load('carry-web',348,106),load('spawn-web',300,177),load('black-hole-clap',240,141),load('growth-hd',640,498),load('growth-flare',532,95)]).then(([carry,spawn,holeClap,growth,growthFlare])=>{
  window.jellyBoplAirClips={...window.jellyBoplAirClips,carry,spawn,holeClap,growth,growthFlare};return {carry,spawn,holeClap,growth,growthFlare}
 }).catch(error=>{arenaClipsPromise=null;throw error});
 return arenaClipsPromise
}
window.jellyLoadArenaClips=loadArenaClips;loadArenaClips().catch(()=>{});
function carrySpritePose(b){
 if(b.carryPhase==='enter')return {frame:Math.min(1,Math.floor((b.carryClock||0)*60/5)),flip:1};
 if(!b.carryMoving)return {frame:2,flip:1};
 const t=b.carryTangent||0,n=b.carryNormal||0;
 if(Math.abs(t)>Math.abs(n))return {frame:6,flip:t<0?-1:1};
 return {frame:n>0?3:5,flip:1}
}
// MCAnimData #2084 / spawn, texture #187 (2048 x 2048 BC7).
// Frames spawn_0..14 each hold seven ticks; spawn_15..19 have zero
// duration in the serialized clip. Source pivot .5,.5, 70 px/unit.
// This reduced 60x59 atlas is bundled with the client, not fetched at build time.
const SPAWN_FRAMES=15,SPAWN_TICKS=7,SPAWN_DURATION=SPAWN_FRAMES*SPAWN_TICKS/60;

function spawnStartClock(map){return mapEntering(map)?-Math.max(0,PLATFORM_RULES.entrySeconds+PLATFORM_RULES.maxDelay-SPAWN_DURATION-map.intro):0}
function spawning(b){return Number.isFinite(b.spawnClock)&&b.spawnClock<SPAWN_DURATION-1e-8}
function spawnFrame(clock){return Math.max(0,Math.min(SPAWN_FRAMES-1,Math.floor((clock*60+1e-7)/SPAWN_TICKS)))}
function drawSpawnSprite(b){
 if(!spawning(b))return false;
 if(b.spawnClock<0)return true;
 if(drawEntry(ctx,b,visualPosition(b),spawnFrame(b.spawnClock)))return true;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'spawn');if(!atlas)return true;
 const frame=spawnFrame(b.spawnClock),v=visualPosition(b),scale=(mapGeometry?.scale||b.r/BOPL_PHYSICS.radius)/70;
 const dw=374*scale,dh=368*scale;
 ctx.save();ctx.translate(v.x,v.y);if(b.grounded)ctx.rotate(Math.atan2(b.nx||0,-(b.ny??-1)));
 ctx.drawImage(atlas,(frame%5)*60,Math.floor(frame/5)*59,60,59,-dw/2,-dh/2,dw,dh);ctx.restore();return true
}
function drawCarrySprite(b){
 if(!b.carryPhase||b.carryPhase==='idle')return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'carry');if(!atlas)return false;
 const pose=carrySpritePose(b),clip={name:'carry',frame:pose.frame,fw:87,fh:53,cols:4,anchor:48};
 const v=visualPosition(b),scale=mapGeometry?mapGeometry.scale*(b.sizeFactor||1)/60:b.r/.76/60,contact=spriteContact(atlas,clip);
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(Math.atan2(b.nx||0,-(b.ny??-1)));ctx.translate(0,b.r);ctx.scale(pose.flip,1);
 ctx.drawImage(atlas,(pose.frame%4)*87,Math.floor(pose.frame/4)*53,87,53,-131*scale,-contact*158/53*scale,262*scale,158*scale);ctx.restore();return true
}
// Source Sprite records 1057,480,1149,1168,458,513,505,495,
// 1214,1131,1224,588. 179x140 at 60 PPU, pivot (.5,.45).
// Browser atlas has 60x47 frames in the same original order.
function drawHoleCast(b){
 if(!holeActive(b))return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'holeClap');if(!atlas)return false;
 const v=visualPosition(b),frame=castFrame(b.holeClock,b.holeGrounded),scale=b.r/BOPL_PHYSICS.radius/60,dw=179*scale,dh=140*scale;
 ctx.save();ctx.translate(v.x,v.y);if(b.holeGrounded)ctx.rotate(Math.atan2(b.nx||0,-(b.ny??-1)));ctx.scale(b.holeFacing||1,1);
 ctx.drawImage(atlas,(frame%4)*60,Math.floor(frame/4)*47,60,47,-dw*.5,-dh*.55,dw,dh);ctx.restore();return true
}
function drawBlackHoles(time){
 for(const h of blackHoles){if(!h.blink&&Number.isFinite(h.r)&&h.r>0)renderHoleLens(ctx,canvas,h)}
}
// QuantumTransform #164, shrinkGunData #2101, source 483x500 at 60 PPU.
function drawGrowthCast(b){
 if(!['enter','aim','fire'].includes(b.growthPhase))return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'growth');if(!atlas)return false;
 const f=growthFrame(b.growthPhase,b.growthClock),v=visualPosition(b),unit=b.r/BOPL_PHYSICS.radius,dw=483*unit/60,dh=500*unit/60;
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(b.growthAim||0);ctx.drawImage(atlas,(f%4)*160,Math.floor(f/4)*166,160,166,-dw*.5,-dh*.5,dw,dh);ctx.restore();return true
}
// Original flare alpha masks, tinted for the growth variant.
// Compose into the scene before the water captures its mirror.
let growthFlareTint=null,growthFlareSource=null;
function getGrowthFlare(){
 const source=window.jellyBoplAirClips?.growthFlare;if(!source)return null;
 if(growthFlareSource===source)return growthFlareTint;
 growthFlareSource=source;const c=document.createElement('canvas');c.width=source.width;c.height=source.height;
 const g=c.getContext('2d');g.drawImage(source,0,0);g.globalCompositeOperation='source-in';g.fillStyle='#a8ff40';g.fillRect(0,0,c.width,c.height);growthFlareTint=c;return c
}
function drawGrowthEffects(){
 const flare=getGrowthFlare();
 for(const e of growthBeams){
  const t=Math.min(1,Math.max(0,e.age/GROWTH.flareSeconds)),u=e.unit||mapGeometry?.scale||10;
  const frame=growthFlareFrame(e.age),[sy,sh]=GROWTH_FLARE_FRAMES[frame],h=u*.95;
  const end={x:e.ex,y:e.ey},segments=e.bounce?[[e,e.bounce],[e.bounce,end]]:[[e,end]];
  for(const [from,to] of segments){
   const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);if(len<.01)continue;
   ctx.save();ctx.translate(from.x,from.y);ctx.rotate(Math.atan2(dy,dx));ctx.globalAlpha=1-t*.65;
   if(flare){ctx.drawImage(flare,0,sy,532,sh,0,-h*.5,len,h);if(frame===0){ctx.globalAlpha=.48;ctx.globalCompositeOperation='lighter';ctx.drawImage(flare,0,sy,532,sh,0,-h*.24,len,h*.48)}}
   else{ctx.strokeStyle='#a8ff40';ctx.lineWidth=Math.max(1,u*.15*(1-t));ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len,0);ctx.stroke()}
   ctx.restore();
  }
  if(e.bounce){ctx.save();ctx.translate(e.bounce.x,e.bounce.y);ctx.globalAlpha=(1-t)*.8;ctx.fillStyle='#d9ff9e';ctx.beginPath();ctx.ellipse(0,0,u*(.2+t*.6),Math.max(.8,u*.12*(1-t)),0,0,Math.PI*2);ctx.fill();ctx.restore()}
  if(e.hit&&t<.7){const r=u*(.2+t*.75);ctx.save();ctx.globalAlpha=(1-t/.7)*.7;ctx.translate(e.ex,e.ey);ctx.fillStyle='#ceff75';for(let k=0;k<6;k++){const a=k*Math.PI/3+.3;ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r,Math.max(.6,u*.075*(1-t)),0,Math.PI*2);ctx.fill()}ctx.restore()}
 }
 // Subtle feedback instead of an opaque green silhouette.
 for(const p of [...activePlatforms(mapGeometry),...bodies])if(!p.eliminated&&p.growthGlow>0){
  const r=p.r||p.rad;ctx.save();ctx.globalAlpha=Math.min(1,p.growthGlow)*.20;ctx.strokeStyle='#c6ff65';ctx.lineWidth=Math.max(1,r*.06);ctx.translate(p.x,p.y);
  if(p.rad){ctx.rotate(p.angle);ctx.beginPath();ctx.roundRect(-p.half-r,-r,(p.half+r)*2,r*2,r);ctx.stroke()}
  else{ctx.beginPath();ctx.ellipse(0,0,r*1.38,r*1.15,0,0,Math.PI*2);ctx.stroke()}ctx.restore()
 }
}
// The original marker uses the teleportParticles material (#79) and
// ParticleSystems, not a character sprite animation. Independent Canvas
// recreation: color-matched luminous particles and orbiting highlights.
// Original Bopl Battle ChargeShotAuraSheet: six extracted frames (108x47), lossless WebP.
// Particle layout and timing are adapted to Jelly's Canvas renderer.
const atomAuraAtlas=new Image();
atomAuraAtlas.src='./assets/atom-aura.webp?v=1';
const atomTintCache=new Map();
function atomTintAtlas(color){
 if(!atomAuraAtlas.complete||atomAuraAtlas.naturalWidth!==324||atomAuraAtlas.naturalHeight!==94)return null;
 if(!color)return atomAuraAtlas;
 if(!atomTintCache.has(color)){
  const c=document.createElement('canvas');c.width=324;c.height=94;
  const g=c.getContext('2d');g.drawImage(atomAuraAtlas,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);
  if(atomTintCache.size>=24)atomTintCache.delete(atomTintCache.keys().next().value);
  atomTintCache.set(color,c);
 }
 return atomTintCache.get(color)
}
function drawAtomParticle(atlas,frame,x,y,w,angle,opacity){
 if(!atlas||w<=0||opacity<=0)return;
 const f=((Math.floor(frame)%6)+6)%6,h=w*47/108;
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=Math.min(1,opacity);
 ctx.drawImage(atlas,(f%3)*108,Math.floor(f/3)*47,108,47,-w/2,-h/2,w,h);ctx.restore()
}
// TeleportIndicator: spherical cyan field surrounding a compact luminous core.
// Reference proportions follow the field radius, not the small physical collider.
// Original MagnetGun atlas, decoded during the build; visual/game integration.
// Original 39-frame compact sprite sheet with source pivots and independent layers.
const magnetAtlas=new Image();magnetAtlas.src='./assets/magnet-frames.png?v=1';
magnetAtlas.onload=()=>{window.jellyBoplAirClips={...window.jellyBoplAirClips,magnet:magnetAtlas}};
const magnetTargets=new WeakMap();
function magnetEntities(b,map){
 return [...bodies.filter(p=>p!==b&&tangible(p)&&!p.reviving&&!spawning(p)&&!platformHurtboxOff(p)).map(object=>({object,kind:'player'})),
 ...actionState.items.filter(p=>tangible(p)&&['grenade','mine','boulder','smoke'].includes(p.type)).map(object=>({object,kind:'marker'})),
 ...atomMarkers.filter(tangible).map(object=>({object,kind:'marker'})),...bowShots.filter(tangible).map(object=>({object,kind:'arrow'})),
 ...releasedRockets.filter(tangible).map(object=>({object,kind:'rocket'})),
 ...blackHoles.filter(p=>p.mass>0&&!p.blink).map(object=>({object,kind:'hole'})),
 ...activePlatforms(map).filter(p=>p.id!==b.platformId).map(object=>({object,kind:'wall'}))]
}
function magnetReach(origin,angle,map,max){
 const nx=Math.cos(angle),ny=Math.sin(angle);let reach=max;
 for(const p of activePlatforms(map)){const span=capsuleLineInterval(p,origin,nx,ny);if(span&&span[1]>=0)reach=Math.min(reach,Math.max(0,span[0]))}
 return reach
}
function magnetWall(a,p,map){const d=Math.hypot(p.x-a.x,p.y-a.y);return d>1e-6&&magnetReach(a,Math.atan2(p.y-a.y,p.x-a.x),map,d)<d-.01}
function magnetSetVelocity(p,kind,vx,vy){
 if(kind==='player'){ensureMotion(p);p.selfVx=p.selfVy=0;p.externalVx=vx;p.externalVy=vy;syncMotion(p);p.grounded=false;p.platformId=null;p.detachTime=.1;p.surfaceSpeed=0;p.surfaceDirection=0;p.surfaceInputKey=''}
 else if(kind==='rocket'){p.vx=vx;p.vy=vy;if(Math.hypot(vx,vy)<1e-8)return;const a=Math.atan2(vy,vx);p.dx=Math.cos(a);p.dy=Math.sin(a);p.goalX=p.dx;p.goalY=p.dy;p.spriteAngle=a+Math.PI/2}
 else {p.vx=vx;p.vy=vy;if(kind==='arrow'){p.stuck=null;if(Math.hypot(vx,vy)>0)p.a=Math.atan2(vy,vx)}}
}
function magnetForget(b){const target=magnetTargets.get(b);if(target&&target.object.magnetOwner===b.seat)delete target.object.magnetOwner;magnetTargets.delete(b);b.magnetHolding=false;return target}
function magnetDrop(b,send=false){
 const target=magnetForget(b);if(!target)return;
 const {object:p,kind}=target;if(p.eliminated)return;
 // Distinct virtual entity responses. Web velocity conversion is calibrated
 // to the existing game solver; the Unity impulse/ragdoll solver is not present.
 if(send&&['arrow','rocket'].includes(kind))p.seat=b.seat;
 const unit=mapGeometry?.scale||b.r/BOPL_PHYSICS.radius,angle=b.magnetAim||0;
 if(kind==='player'){
  magneticReaction(arenaWorld(),p,send,angle);resetVisual(p);return
 }
 const speed=send?unit*({marker:20,arrow:35,rocket:25,hole:30}[kind]||0):0;
 magnetSetVelocity(p,kind,Math.cos(angle)*speed,Math.sin(angle)*speed);resetVisual(p);
}
function finishMagnet(b){magnetDrop(b,false);if(magnetActive(b)&&!b.magnetCharged)chargeAbilitySlot(b,MAGNET.id,MAGNET.cooldown);b.magnetPhase='idle';b.magnetClock=0;b.magnetPullTime=0;b.magnetHolding=false;b.magnetCharged=false}
function magnetExit(b,send,unit){
 if(b.magnetPhase==='exiting')return;
 const captured=magnetTargets.has(b);magnetDrop(b,send&&captured);b.magnetPhase='exiting';b.magnetClock=0;
 if(!b.magnetCharged){chargeAbilitySlot(b,MAGNET.id,MAGNET.cooldown);b.magnetCharged=true}
 // Small arcade recoil in the existing self-motion channel. Original
 // KnockBack=50 is not a directly interchangeable Canvas velocity.
 ensureMotion(b);if(send&&captured&&!b.grounded){b.selfVx-=Math.cos(b.magnetAim)*unit*5;b.selfVy-=Math.sin(b.magnetAim)*unit*5;syncMotion(b)}
 tone(captured?520:260)
}
function magnetPause(b){magnetDrop(b,false);b.magnetPhase='paused';b.magnetClock=0;tone(220)}
function magnetPullEntity(e,b,angle,dt,unit,mult){
 const p=e.object,dx=-Math.cos(angle),dy=-Math.sin(angle),ticks=dt*60;
 if(e.kind==='player'){ensureMotion(p);p.externalVx+=dx*MAGNET.playerPull*unit*ticks*mult;p.externalVy+=dy*MAGNET.playerPull*unit*ticks*mult;syncMotion(p)}
 else if(e.kind==='wall'){p.loadX+=(dx*MAGNET.wallPull*unit*mult)/Math.max(1,p.mass);p.loadY+=(dy*MAGNET.wallPull*unit*mult)/Math.max(1,p.mass)}
 else if(e.kind==='rocket'){const x=p.dx+dx*.12*ticks*mult,y=p.dy+dy*.12*ticks*mult;magnetSetVelocity(p,e.kind,x,y)}
 else {const gain=e.kind==='hole'?MAGNET.blackHolePull:e.kind==='arrow'?MAGNET.projectilePull/100:MAGNET.pull/100;
  if(e.kind==='arrow')p.stuck=null;p.vx=(p.vx||0)+dx*gain*unit*ticks*mult;p.vy=(p.vy||0)+dy*gain*unit*ticks*mult}
}
function updateMagnet(b,held,raw,dt,map){
 if(held&&b.abilityPressed&&!magnetActive(b)){tone('magnet');b.magnetPhase='entering';b.magnetClock=0;b.magnetPullTime=0;b.magnetVisualTime=0;b.magnetCharged=false;b.magnetAim=b.facing<0?Math.PI:0;b.magnetHolding=false;beginBowMotion(b);tone(430)}
 if(!magnetActive(b))return false;
 const unit=map?.scale||b.r/BOPL_PHYSICS.radius,scaled=b.r/BOPL_PHYSICS.radius;
 b.magnetClock+=dt;b.magnetVisualTime=(b.magnetVisualTime||0)+dt;
 if(b.magnetPhase==='exiting'){if(b.magnetClock>=MAGNET.exit-1e-8){finishMagnet(b);return false}return true}
 const d=raw.direction||(raw.pointer?{x:raw.pointer.x-b.x,y:raw.pointer.y-b.y}:raw.move||{x:Number(!!raw.right)-Number(!!raw.left),y:Number(!!raw.down)-Number(!!raw.up)});
 if(d&&Math.hypot(d.x,d.y)>(raw.pointer?2:MAGNET.deadzone))b.magnetAim=Math.atan2(d.y,d.x);
 if(!held){magnetExit(b,b.magnetPhase==='locked',unit);return true}
 if(b.magnetPhase==='entering'){if(b.magnetClock<MAGNET.enter-1e-8)return true;b.magnetPhase='prepulling';b.magnetClock=0}
 if(b.magnetPhase==='prepulling'&&b.magnetClock>=MAGNET.prepull-1e-8){b.magnetPhase='pulling';b.magnetClock=0}
 if(b.magnetPhase==='paused')return true;
 b.magnetPullTime+=dt;
 if(b.magnetPullTime>=MAGNET.hold){magnetPause(b);return true}
 const angle=b.magnetAim||0,tip=magnetTip(b,angle,scaled),entries=magnetEntities(b,map),target=magnetTargets.get(b);
 if(target){
  const p=target.object,r=p.r||scaled*.28;
  if(!entries.some(e=>e.object===p)||p.magnetOwner!==b.seat||((p.x-b.x)**2+(p.y-b.y)**2)/Math.max(1e-8,unit*unit)>MAGNET.maxLockDist){magnetForget(b);b.magnetPhase='pulling';b.magnetClock=0;return true}
  const reach=magnetReach(b,angle,map,Math.hypot(tip.x-b.x,tip.y-b.y)+r),len=Math.min(Math.hypot(tip.x-b.x,tip.y-b.y),Math.max(0,reach-r));
  const goal={x:b.x+Math.cos(angle)*len,y:b.y+Math.sin(angle)*len};
  const pos=magnetFollow(p,goal,b,dt);
  if(!magnetWall(p,pos,map)&&!activePlatforms(map).some(v=>nearestSurface(v,r,pos.x,pos.y).gap<-.01)){p.x=pos.x;p.y=pos.y}
  magnetSetVelocity(p,target.kind,0,0);resetVisual(p);return true
 }
 if(b.magnetPhase==='locked'){b.magnetPhase='pulling';b.magnetClock=0}
 if(!magnetPulling(b))return true;
 // Circle-based parry between simultaneously channeling virtual avatars.
 for(const p of bodies){if(p===b||p.eliminated||!magnetPulling(p))continue;const other=magnetTip(p,p.magnetAim||0,p.r/BOPL_PHYSICS.radius);
  if(Math.hypot(other.x-tip.x,other.y-tip.y)<=MAGNET.pickupRadius*(scaled+p.r/BOPL_PHYSICS.radius)){
   magnetPause(b);magnetPause(p);const a=Math.atan2(p.y-b.y,p.x-b.x);ensureMotion(b);ensureMotion(p);
   b.externalVx-=Math.cos(a)*unit*MAGNET.parry;b.externalVy-=Math.sin(a)*unit*MAGNET.parry;p.externalVx+=Math.cos(a)*unit*MAGNET.parry;p.externalVy+=Math.sin(a)*unit*MAGNET.parry;syncMotion(b);syncMotion(p);return true
  }
 }
 const reach=magnetReach(tip,angle,map,Math.hypot(width,height)*2),mult=magnetCurve(b.magnetPullTime/MAGNET.hold);
 const valid=entries.filter(e=>e.kind!=='player'||!magnetActive(e.object));
 for(const e of magnetBand(tip,angle,valid,unit,reach,(a,p,e)=>e.kind!=='wall'&&magnetWall(a,p,map)))magnetPullEntity(e,b,angle,dt,unit,mult);
 const pickup=magnetPickup(tip,valid,scaled,(a,p)=>magnetWall(a,p,map));if(!pickup)return true;
 const p=pickup.object;
 if(p.magnetOwner!=null){const previous=bodies.find(v=>v.seat===p.magnetOwner);if(previous){magnetForget(previous);previous.magnetPhase='pulling';previous.magnetClock=0}else delete p.magnetOwner}
 if(pickup.kind==='player'){magneticReaction(arenaWorld(),p,false);finishMagnet(p);finishCarry(p);finishSpike(p);p.bowPhase='idle';p.dash=null;p.holeClock=-1;p.growthPhase='idle';if(rocketActive(p))finishRocket(p,false)}
 p.magnetOwner=b.seat;magnetTargets.set(b,pickup);b.magnetHolding=true;b.magnetPhase='locked';b.magnetClock=0;b.magnetPullTime=0;
 magnetSetVelocity(p,pickup.kind,0,0);tone(740);return true
}
function drawMagnet(b){
 if(!magnetActive(b))return false;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'magnet')||(magnetAtlas.complete&&magnetAtlas.naturalWidth?magnetAtlas:null);
 if(!atlas)return false;
 const v=visualPosition(b),u=b.r/BOPL_PHYSICS.radius,angle=b.magnetAim||0,phase=b.magnetPhase,clock=b.magnetClock||0,visual=b.magnetVisualTime||clock;
 const frame=(id)=>{const f=MAGNET_SPRITES[id];if(!f)return;const [sx,sy,sw,sh,w,h,px,py]=f;ctx.drawImage(atlas,sx,sy,sw,sh,-w*px*u/50,-h*(1-py)*u/50,w*u/50,h*u/50)};
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(angle);if(Math.cos(angle)<0)ctx.scale(1,-1);
 if(phase==='entering')frame(magnetFrame('enter',clock,false));
 else if(phase==='prepulling')frame(magnetFrame('prepull',clock,false));
 else if(phase==='exiting')frame(magnetFrame('exit',clock,false));
 else {const slow=phase==='paused'||phase==='locked';frame(magnetFrame('magnet'+(slow?'_slow':''),visual));frame(magnetFrame('idle',visual));frame(magnetFrame('battery',Math.max(0,b.magnetPullTime||0)/MAGNET.hold*.79,false));frame(magnetFrame('magnetTOP'+(slow?'_slow':''),visual))}
 if(magnetPulling(b)){const t=prefs.reduce?0:visual;ctx.strokeStyle='#a5ffff';ctx.lineWidth=Math.max(1,u*.08);for(let i=0;i<5;i++){const k=((t*2.5+i/5)%1),x=u*(4.2+(1-k)*2.7),r=u*(.28+(1-k)*.6);ctx.globalAlpha=(1-k)*.55;ctx.beginPath();ctx.arc(x,0,r,-Math.PI*.62,Math.PI*.62);ctx.stroke()}}
 ctx.restore();return true
}

function drawAtoms(time){
 for(const p of atomMarkers){
  if(p.blink)continue;
  const r=Math.max(16,p.r*ATOM.markerRadius/ATOM.colliderRadius),t=prefs.reduce?0:p.age,fade=Math.min(1,p.age/.12);
  const cyan=atomTintAtlas('#8cfff1'),white=atomTintAtlas(null);
  ctx.save();ctx.translate(p.x,p.y);ctx.globalAlpha=fade;
  // Thin translucent spherical envelope; no solid fill or player-colored orbit.
  const shell=ctx.createRadialGradient(0,0,r*.15,0,0,r);
  shell.addColorStop(0,'rgba(70,240,255,0)');
  shell.addColorStop(.76,'rgba(70,240,255,.025)');
  shell.addColorStop(.90,'rgba(75,255,246,.045)');
  shell.addColorStop(.955,'rgba(75,255,246,.18)');
  shell.addColorStop(.985,'rgba(123,255,250,.68)');
  shell.addColorStop(1,'rgba(110,255,250,.06)');
  ctx.fillStyle=shell;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(0,0,r*.99,0,Math.PI*2);ctx.clip();
  // Project rotating points on a sphere; rear hemisphere is faint.
  for(let i=0;i<76;i++){
   const z=1-2*(i+.5)/76,lat=Math.sqrt(1-z*z),a=i*2.399963+t*.67;
   const x=lat*Math.cos(a),depth=lat*Math.sin(a);
   const yy=z*.91+depth*.28,front=depth*.91-z*.28;
   const alpha=(front>0?.65:.20)*(.72+.28*Math.sin(i*4.2+t*5));
   const rot=-.22+Math.atan2(yy,x)*.33;
   if(cyan)drawAtomParticle(cyan,t*12+i,x*r*.96,yy*r*.96,r*(.19+.15*Math.abs(front)),rot,fade*alpha);
  }
  // Broken bright streaks near the silhouette retain the original aura texture.
  for(let i=0;i<18;i++){
   const a=i*Math.PI*2/18+t*.37;
   if(cyan)drawAtomParticle(cyan,t*12+i,Math.cos(a)*r*.94,Math.sin(a)*r*.94,r*.37,a+Math.PI/2,fade*(.38+.21*Math.sin(i*3+t*4)));
  }
  ctx.restore();
  const core=ctx.createRadialGradient(0,0,0,0,0,r*.145);
  core.addColorStop(0,'#ffffdf');core.addColorStop(.30,'#efffba');core.addColorStop(.53,'rgba(141,255,230,.86)');core.addColorStop(1,'rgba(64,255,245,0)');
  ctx.fillStyle=core;ctx.beginPath();ctx.arc(0,0,r*.145,0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 for(const e of atomEffects){
  const t=e.age/ATOM.effectDuration,k=1-t;if(k<=0)continue;
  const atlas=atomTintAtlas('#8cfff1'),white=atomTintAtlas(null);
  if(!atlas)continue;
  if(Number.isFinite(e.ex)&&Number.isFinite(e.ey)){
   const dx=e.ex-e.x,dy=e.ey-e.y;
   for(let i=0;i<18;i++){
    const u=(i+.5)/18,side=Math.sin(i*2.399+t*5)*e.r*.28*k;
    drawAtomParticle(atlas,t*12+i,e.x+dx*u+side,e.y+dy*u-side,Math.max(10,e.r*1.45),Math.atan2(dy,dx),k);
   }
  }
  for(let i=0;i<14;i++){
   const a=i*2.399963+t*2,d=e.r*(.2+1.4*t)*(1+(i%3)*.12);
   drawAtomParticle(i%3===0?white:atlas,t*12+i,e.x+Math.cos(a)*d,e.y+Math.sin(a)*d,Math.max(10,e.r*(1.1+.85*k)),a,k);
  }
 }
}
function drawAbilityHud(b){
 const slots=b.loadout||[null,null,null],radius=Math.max(8,Math.min(14,b.r*.94)),gap=radius*2.35;
 const v=visualPosition(b),cx=Math.max(gap+radius+2,Math.min(width-gap-radius-2,v.x));
 const u=b.r/.76,a=b.action;
 // Keep the dial clear of a raised object and of the time-stop clock.
 const lift=a?.id===6?Math.max(0,-(b.ny??-1))*Math.min(1,a.age/.35)*(a.phase==='exit'?Math.max(0,1-a.t*6):1)*7.95*u:0;
 const clock=actionState.stop?.seat===b.seat?2.3*u:0;
 const offset=b.r*2.7+radius+Math.max(lift,clock);
 const cy=v.y-offset<radius*1.7?Math.min(height-radius-2,v.y+b.r*3+radius):v.y-offset;
 for(let i=0;i<3;i++){
  const id=slots[i],img=getHudImage(id),x=cx+(i-1)*gap,y=cy+(i===1?-radius*.62:0),busy=slotAbilityBusy(b,i)||(id===HOLE.id&&holePlacementBlocked(blackHoles,bodies));
  ctx.save();ctx.globalAlpha=id===null?.35:busy?.63:1;ctx.fillStyle=busy?'#6d7681':(b.team?.color||b.color);ctx.strokeStyle='#263846';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(img?.complete&&img.naturalWidth){if(busy)ctx.filter='grayscale(1)';ctx.drawImage(img,x-radius*1.15,y-radius*1.15,radius*2.3,radius*2.3);ctx.filter='none'}
  if(id===16&&b.activeAbilitySlot===i&&b.bowPhase==='draw'){ctx.strokeStyle='#f5ff91';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,-Math.PI/2,-Math.PI/2+Math.PI*2*bowCharge(b.bowPendingRelease?b.bowLockedCharge:b.bowClock));ctx.stroke()}
  const recharge=b.slotCooldowns?.[i]||0,total=ABILITIES[id]?.[1]||BOW_TIMING.cooldown;
  if(b.action?.slot===i&&[4,5,6,8,19,34].includes(id)){
   const progress=Math.min(1,b.action.age/(id===8?9:id===4||id===19?.82:id===34?(b.action.ground?72:78)/60:1));ctx.strokeStyle='#fff591';ctx.lineWidth=2.5;
   ctx.beginPath();ctx.arc(x,y,radius-1,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);ctx.stroke()
  }
  if(id===33&&b.hook?.slot===i){
   ctx.strokeStyle='#c6fcff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,0,Math.PI*2);ctx.stroke()
  }
  if(id===ATOM.id&&atomMarkerFor(atomMarkers,b.seat,i)){ctx.strokeStyle='#e6ffff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,0,Math.PI*2);ctx.stroke()}
  if(busy&&recharge>0){ctx.strokeStyle='#effaff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,radius-1,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-Math.min(1,recharge/total)));ctx.stroke()}
  ctx.restore()
 }
}
function drawArenaPlayer(b){if(b.eliminated)return;const visual=visualPosition(b);if(drawCelebration(b,visual)||drawSpawnSprite(b)||specialSprite(ctx,b,visual,mapGeometry,arenaWorld())||drawPlatformForm(b)||drawSpikeCast(b)||drawMagnet(b)||drawGrowthCast(b)||drawHoleCast(b)||drawDash(b)||drawRocketCast(b)||drawBow(b)||drawCarrySprite(b)||drawFootwork(ctx,b,visual,prefs.reduce))return;const source=window.jellyLocalBoplAtlas||null;if(source!==b.spriteSource||(!b.spriteAtlas&&source)){b.spriteSource=source;b.spriteAtlas=window.jellyPlayerAtlas?.(b.seat)||null}const reduced=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;let clip=animationFrame(b,reduced),atlas=clip.name==='idle'?b.spriteAtlas:window.jellyPlayerAtlas?.(b.seat,clip.name);if(!atlas&&clip.name==='fall'){clip={name:'air',fw:230,fh:320,cols:5,frame:16,anchor:234};atlas=window.jellyPlayerAtlas?.(b.seat,'air')}if(!atlas){clip=animationFrame({...b,animState:'idle'},reduced);atlas=b.spriteAtlas}if(atlas){const {fw,fh,cols,frame,anchor}=clip,scale=mapGeometry?mapGeometry.scale*(b.sizeFactor||1)/(clip.name==='run'?55:60):b.r*2.35/130,dw=fw*scale,dh=fh*scale,contact=b.grounded?spriteContact(atlas,clip):anchor;ctx.save();ctx.translate(visual.x,visual.y);if(mapGeometry&&b.grounded)ctx.rotate(Math.atan2(b.nx,-b.ny));ctx.translate(0,b.r+(b.grounded?Math.min(1.5,scale*5):0));if(b.facing<0)ctx.scale(-1,1);ctx.drawImage(atlas,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,-dw/2,-contact*scale,dw,dh);ctx.restore()}else blob(visual.x,visual.y,b.r,b.color,1+Math.min(.1,Math.abs(b.vy)/4000))}
function draw(time){ctx.clearRect(0,0,width,height);ctx.fillStyle='#25213a';ctx.fillRect(0,0,width,height);const mobile=width<650,play=screen==='arena',t=prefs.reduce?0:time*.001;ctx.save();ctx.globalAlpha=.28;for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(width*.8,height*.48,Math.max(width,height)*(.13+i*.09),0,Math.PI*2);ctx.strokeStyle=i%2?'#8d74bc':'#6e5b9c';ctx.lineWidth=1;ctx.stroke()}ctx.restore();if(play){const f=floor(),shake=sceneShakeOffset(rocketEffects,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches);ctx.save();ctx.translate(shake.x,shake.y);const sceneTime=(actionState.elapsed||0)*1000;if(mapGeometry){drawIsland(mapGeometry,sceneTime)}else{ctx.fillStyle='#3e2e58';ctx.fillRect(0,f,width,height-f);ctx.fillStyle='#c7afea';ctx.fillRect(0,f,width,5)}drawActions(ctx,arenaWorld());
 for(const b of bodies)if(!b.eliminated&&!b.hiddenTime&&!b.blink)drawTrail(b,f);for(const b of bodies)drawArenaPlayer(b);drawBowShots();drawRocketObjects();drawRocketEffects();drawGrowthEffects();drawAtoms(time);drawActions(ctx,arenaWorld(),true);if(mapGeometry&&mapGeometry.biome!==2)drawReflectiveWater(mapGeometry,sceneTime);drawRoundEffects();drawBlackHoles(time);ctx.restore();const temporalWorld=arenaWorld();temporalWorld.viewport={width,height};temporalWorld.reduce=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;if(drawTemporal(ctx,temporalWorld)){ctx.save();ctx.translate(shake.x,shake.y);for(const b of bodies)if(temporalProtected(actionState.stop,b))drawArenaPlayer(b);const owner=bodies.find(b=>b.seat===actionState.stop?.seat);drawTemporalClock(ctx,temporalWorld,owner?visualPosition(owner):null);ctx.restore()}for(const b of bodies)if(b.action?.id===8){ctx.save();ctx.translate(shake.x,shake.y);drawTemporalAura(ctx,b,visualPosition(b),temporalWorld.reduce);drawArenaPlayer(b);ctx.restore()}for(const b of bodies)if(!b.eliminated&&!b.hiddenTime&&!b.blink&&!spawning(b)&&!mapEntering(mapGeometry)){if(b.practiceDummy)drawPracticeLabel(b);else drawAbilityHud(b)}return}const x=mobile?width*.86:width*.76,y=mobile?height*.79:height*.62,r=mobile?width*.14:Math.min(width*.115,height*.22);ctx.globalAlpha=mobile?.45:1;ctx.fillStyle='#1d172a';ctx.beginPath();ctx.ellipse(x-r*.45,y+r*.8,r*2,r*.23,0,0,Math.PI*2);ctx.fill();blob(x-r*.9,y+Math.sin(t*1.4)*r*.05,r,'#bd9bfa',1+Math.sin(t*1.6)*.04);blob(x+r*.45,y+r*.2+Math.sin(t*1.8+2)*r*.06,r*.86,'#f8cd89',1+Math.sin(t*1.2+1)*.05);ctx.globalAlpha=1}
function animationFrame(body,reduced=false){
 const t=reduced?0:Math.max(0,body.animClock);
 switch(body.animState){
 case 'walk':case 'run':return {name:'run',fw:292,fh:128,cols:3,frame:Math.floor((t*60+1e-7)/(body.animState==='walk'?8:5))%7,anchor:126};
 case 'jump':return {name:'air',fw:230,fh:320,cols:5,frame:Math.min(8,Math.floor(t*20)),anchor:234};
 case 'fall':{const i=Math.floor(t*20);return i<8?{name:'air',fw:230,fh:320,cols:5,frame:9+i,anchor:234}:{name:'fall',fw:230,fh:320,cols:4,frame:Math.floor((t-.4)*20)%11,anchor:234}}
 case 'land':return {name:'land',fw:377,fh:132,cols:3,frame:Math.min(5,Math.floor(t*10)),anchor:127};
 default:return {name:'idle',fw:189,fh:130,cols:4,frame:Math.floor(t*7.5)%12,anchor:128};
 }
}
function advanceAnimation(body,dt,wasGrounded){
 if(!body.type&&body.grounded&&!wasGrounded&&!prefs.reduce&&mapGeometry)
  emit(arenaWorld(),'land',body,2*body.r,.28,{seat:body.seat,angle:Math.atan2(body.ny,body.nx)});
 const surfaceMotion=body.grounded&&body.platformId!==null?body.surfaceSpeed:body.vx;const speed=Math.abs(surfaceMotion)/(mapGeometry?.scale||10);
 body.turnTime=Math.max(0,(body.turnTime||0)-dt);
 if(speed>.8){
  const sign=surfaceMotion<0?-1:1;
  if(body.grounded&&wasGrounded&&body.lastDirection&&body.lastDirection!==sign)body.turnTime=.2;
  body.facing=sign;body.lastDirection=sign;
 }
 let next;
 if(!body.grounded)next=body.vy<0?'jump':'fall';
 else if(!wasGrounded)next='land';
 else if(body.animState==='land'&&speed<1.5&&body.animClock+dt<6/10)next='land';
 else next=speed<.7?'idle':speed<9?'walk':'run';
 body.brakeTime=next==='idle'&&['walk','run'].includes(body.animState)?.1:Math.max(0,(body.brakeTime||0)-dt);
 if(next!==body.animState){body.animState=next;body.animClock=0}else body.animClock+=dt;
}
function readNetworkInput(i,gamepads){
 if(practiceActive&&!onlineActive&&bodies.find(b=>b.seat===i)?.practiceDummy)return practiceInput();
 const id=deviceSeats[i];if(id?.startsWith('touch:')){const touch=touchControls.read(id);if(touch)return {...touch,pointer:null}}
 const keyboard=id==='keyboard',secondary=id==='keyboard2',local=keyboard||secondary,p=padInput(gamepads[i]);
 const k=local?readKeyboardActions(keyboardInput,keyboardBindings,secondary):{};
 const slots=[0,1,2].map(j=>!!(k.slots?.[j]||p.slots?.[j]));
 return {left:!!(k.left||p.left),right:!!(k.right||p.right),up:!!(k.up||p.up),down:!!(k.down||p.down),jump:!!(k.jump||p.jump||(!mapGeometry&&k.up)),slots,move:p.move||null,direction:p.direction||null,pointer:keyboard?mouseAim:null}
}
// ControlPlatform: only the currently attached island is driven; input is
// consumed by the ability, not by ordinary locomotion.
function finishCarry(b){
 if(!b.carryPhase||b.carryPhase==='idle')return;
 b.carryPhase='idle';b.carryClock=0;b.carryMoving=false;chargeAbilitySlot(b,9,PLATFORM_CARRY.cooldown);
}
function updateCarry(b,held,input,dt,map,w){
 
 const pressed=held&&b.abilityPressed;
 const p=b.grounded&&activePlatforms(map).find(p=>p.id===b.platformId);
 if(b.carryPhase==='idle'&&pressed&&p&&b.loadout?.includes(PLATFORM_CARRY.id)&&b.bowPhase==='idle'&&!rocketActive(b)&&!b.dash){
  b.carryPhase='enter';b.carryClock=0;b.carryPlatformId=p.id;clearMotion(b);b.surfaceSpeed=0;b.surfaceInputKey='';b.surfaceDirection=0
 }
 if(!b.carryPhase||b.carryPhase==='idle')return false;
 if(!held||!p||p.id!==b.carryPlatformId||b.eliminated){finishCarry(b);return false}
 // Original ControlPlatform.UpdateSim damps the external velocity by .8
 // per simulation tick, then resolves the ordinary sticky contact with zero input.
 ensureMotion(b);b.selfVx=b.selfVy=0;const damping=Math.pow(.8,dt*PLATFORM_CARRY.simulationHz);b.externalVx*=damping;b.externalVy*=damping;syncMotion(b);
 stepIsland(b,{},dt,map,w);
 if(b.eliminated||!b.grounded||b.platformId!==p.id){finishCarry(b);return true}
 b.carryClock+=dt;
 if(b.carryPhase==='enter'&&b.carryClock>=PLATFORM_CARRY.entryTicks/60-1e-9)b.carryPhase='channel';
 // The grab animation is separate from force application in UpdateSim.
 b.carryMoving=carryPlatform(p,b,input,dt,map,w);
 const x=input.move?.x??(Number(!!input.right)-Number(!!input.left)),y=input.move?.y??(Number(!!input.down)-Number(!!input.up));
 b.carryTangent=x*(-b.ny)+y*b.nx;b.carryNormal=x*b.nx+y*b.ny;
 return true
}
// BlackHoleClap: a press triggers the three-frame anticipation and
// three-frame recovery; no repeated casts while held.
function holeActive(b){return Number.isFinite(b.holeClock)&&b.holeClock>=0}
// Source-derived SpikeSpriteLongRounded (#120/609) and Spike_C (#174).
const spikeAtlas=new Image();
spikeAtlas.onload=()=>{window.jellyBoplAirClips={...window.jellyBoplAirClips,spike:spikeAtlas}};
spikeAtlas.src='./assets/spike-web.png?v=1';
// Spike uses the existing virtual arena lifecycle and slot state.
function finishSpike(b){b.spikePhase='idle';b.spikeClock=0;b.spikeAnchor=null}
// PlatformTransform (#2353): owns its ability slot until ejection completes.
const formAtlas=new Image();
formAtlas.src='./assets/platform-web.png?v=1';
const formImageReady=()=>formAtlas.complete&&formAtlas.naturalWidth===325;
function platformFormColor(b){return /^#[0-9a-f]{6}$/i.test(b.color||'')?b.color:'#f2e540'}
function retireFormAttachments(id){
 for(const o of actionState.items)if(o.wall===id)o.gone=true;
 for(const b of bodies)if(b.hook?.wall===id)releaseLine(b);
 spikes=spikes.filter(s=>s.platformId!==id);
 for(const a of bowShots)if(a.stuck?.id===id)a.stuck=null;
 for(const b of bodies){if(b.platformId===id){b.grounded=false;b.platformId=null;b.surfaceSpeed=0;resetVisual(b)}b.trail=(b.trail||[]).filter(t=>t.platformId!==id);if(b.trailPos?.platformId===id)b.trailPos=null}
}
function makeCreatedPlatform(b,map){
 const k=PLATFORM_FORM,unit=map.scale,scale=b.sizeFactor||1;
 const id=map.platforms.findIndex((p,i)=>i>=map.baseCount&&p.swallowed);
 const next=id>=0?id:map.platforms.length;
 if(next>=32)return null;
 for(const old of map.platforms)if(old.created&&!old.copy&&!old.stone&&!old.swallowed&&old.ownerSeat===b.seat&&old.ownerSlot===b.activeAbilitySlot)beginRemoval(old);
 if(id>=0)retireFormAttachments(id);
 const angle=b.formAngle||0,p={id:next,created:true,ownerSeat:b.seat,ownerSlot:b.activeAbilitySlot,color:platformFormColor(b),x:b.x,y:b.y,homeX:b.x,homeY:b.y,angle,homeAngle:angle,worldUnit:unit,sizeFactor:1,formScale:scale,vx:b.vx||0,vy:b.vy||0,omega:0,loadX:0,loadY:0,loadTorque:0,swallowed:false};
 const factor=curveValue(PLATFORM_CURVES.enter,0);
 resizeDimensions(p,k.initialX*scale*factor,k.initialY*scale*factor,k.radius*scale,unit);
 if(id>=0)map.platforms[id]=p;else map.platforms.push(p);
 b.formPlatformId=next;b.formCursor={x:p.x,y:p.y,sx:1,sy:-1};b.formClip='Enter';b.grounded=false;b.platformId=null;b.trail=[];b.trailPos=null;resetVisual(b);tone(360);return p
}
function finishPlatformForm(b,p=null){
 if(!platformActive(b))return;
 chargeAbilitySlot(b,PLATFORM_FORM.id,PLATFORM_FORM.cooldown);
 b.formState=-1;b.formClock=0;b.formElapsed=0;b.formReleased=false;b.formCursor=null;b.formPlatformId=null;
 if(p&&!p.swallowed){
  const n={x:Math.sin(p.angle),y:-Math.cos(p.angle)},q=nearestSurface(p,b.r,p.x+n.x*(p.halfY+p.rad+b.r),p.y+n.y*(p.halfY+p.rad+b.r));
  attachSurface(b,p,q);clearMotion(b);b.surfaceSpeed=0;b.surfaceDirection=0;b.surfaceInputKey='';b.detachId=null;b.detachTime=0;
 }else{b.grounded=false;b.platformId=null}
 resetVisual(b)
}
function updatePlatformForm(b,held,raw,dt,map){
 if(!map)return false;
 if(!platformActive(b)){
  if(!b.abilityPressed||b.loadout?.[b.activeAbilitySlot]!==PLATFORM_FORM.id)return false;
  b.formState=3;b.formClock=0;b.formElapsed=0;b.formReleased=false;b.formAngle=b.grounded?Math.atan2(b.nx,-b.ny):0;b.formClip='Anticipation';b.formPlatformId=null;
  tone(440)
 }
 const d=aimDirection(raw,b),oldState=b.formState;
 if(oldState===3&&Math.hypot(d.x,d.y)>.04)b.formAngle=Math.atan2(d.x,-d.y);
 const state=nextPlatformState({state:oldState,clock:b.formClock,elapsed:b.formElapsed,released:b.formReleased},dt,held);
 b.formState=state.state;b.formClock=state.clock;b.formElapsed=state.elapsed||0;b.formReleased=state.released;
 if(state.create&&!makeCreatedPlatform(b,map)){finishPlatformForm(b);return false}
 if(b.formState===3){stepIsland(b,{},dt,map,width);return true}
 const p=map.platforms[b.formPlatformId];
 if(!p||p.swallowed){finishPlatformForm(b);eliminateRoundPlayer(b,false,'other');return true}
 if(b.formState===0){
  if(Math.hypot(d.x,d.y)>.04){p.angle=slerpAngle(p.angle,Math.atan2(d.x,-d.y),PLATFORM_FORM.rotationSpeed*dt);p.homeAngle=p.angle}
  const factor=curveValue(PLATFORM_CURVES.enter,b.formClock),scale=p.formScale*(p.sizeFactor||1);
  resizeDimensions(p,PLATFORM_FORM.initialX*scale*factor,PLATFORM_FORM.initialY*scale*factor,PLATFORM_FORM.radius*scale,map.scale);
  b.formClip='Enter';b.formCursor={x:p.x,y:p.y,sx:1,sy:-1};
 }else if(b.formState===1){
  b.formCursor=resizeWithCursor(p,b.formCursor||{x:p.x,y:p.y,sx:1,sy:-1},d,dt,p.formScale*(p.sizeFactor||1));
  b.formClip=b.formCursor.clip;
 }else if(b.formState===2){
  if(state.exit){b.formClip='ToExit';b.formCursor=null;tone(270)}
  const e=ejectionPosition(p,b.formClock,p.formScale*(p.sizeFactor||1));b.x=e.x;b.y=e.y;b.formAngle=p.angle;
  if(e.done){finishPlatformForm(b,p);return true}
  if(b.formClock>=16/60)b.formClip='Exit';return true
 }
 b.x=p.x;b.y=p.y;b.vx=p.vx;b.vy=p.vy;b.formAngle=p.angle;
 if(b.y>map.water+Math.max(p.halfY+p.rad,b.r)){finishPlatformForm(b);eliminateRoundPlayer(b,true);return true}
 return true
}
function stepPlatformForms(dt,map){
 if(!map)return;
 for(const p of map.platforms)if(p.created&&!p.stone&&!p.swallowed){if(tickRemoval(p,dt)){retireFormAttachments(p.id);continue}
  if(p.y-(Math.hypot(p.half,p.halfY)+p.rad)>map.water){p.swallowed=true;retireFormAttachments(p.id)}
 }
}
function drawCreatedPlatform(p){
 const x=p.half+p.rad,y=p.halfY+p.rad,r=p.rad;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
 ctx.fillStyle=p.color||'#f2e540';ctx.strokeStyle='#334454';ctx.lineWidth=Math.max(.7,Math.min(2,r*.16));ctx.beginPath();ctx.roundRect(-x,-y,2*x,2*y,Math.min(r,x,y));ctx.fill();ctx.stroke();ctx.restore()
}
function drawPlatformForm(b){
 if(!platformActive(b))return false;
 const p=mapGeometry?.platforms[b.formPlatformId];if(b.formState!==3&&(!p||p.swallowed))return true;
 if(!formImageReady())return b.formState!==3;
 const clip=b.formClip||'Anticipation',frame=platformFrame(clip,b.formClock||0,b.formState===1),v=b.formState===3?visualPosition(b):{x:b.x,y:b.y},unit=b.r/BOPL_PHYSICS.radius;
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(b.formAngle||0);
 if(frame>=19){if(b.facing<0)ctx.scale(-1,1);const w=483*unit/60,h=500*unit/60;ctx.drawImage(formAtlas,(frame-19)*65,140,61,63,-w/2,-h/2,w,h)}
 else{const w=259*unit/60,h=137*unit/60;ctx.drawImage(formAtlas,(frame%5)*65,Math.floor(frame/5)*35,65,35,-w/2,-h/2,w,h)}
 ctx.restore();
 if(b.formState===1&&b.formCursor){const q=b.formCursor,z=unit*.65;ctx.save();ctx.translate(q.x,q.y);ctx.rotate(Math.PI/4);ctx.fillStyle='#fff';ctx.strokeStyle='#334454';ctx.lineWidth=Math.max(1,unit*.1);ctx.beginPath();ctx.moveTo(0,-z);ctx.lineTo(z,0);ctx.lineTo(0,z);ctx.lineTo(-z,0);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}
 return true
}

function updateSpike(b,dt,map){
 if(!b.spikePhase||b.spikePhase==='idle'){
  if(!map||!b.abilityPressed||b.loadout?.[b.activeAbilitySlot]!==SPIKE.id||!b.grounded)return false;
  const p=activePlatforms(map).find(v=>v.id===b.platformId);if(!p)return false;
  const anchor=spikeAnchor(b,p,map.scale*(b.sizeFactor||1),b.activeAbilitySlot);if(!anchor)return false;
  b.spikeAnchor=anchor;b.spikePhase='cast';b.spikeClock=0;clearMotion(b);b.surfaceSpeed=0;tone(490);
 }
 b.spikeClock+=dt;
 if(b.spikePhase==='cast'&&b.spikeClock>=SPIKE.cast-1e-8){
  const anchor=b.spikeAnchor,p=activePlatforms(map).find(v=>v.id===anchor?.platformId);
  if(!p||!b.grounded||b.platformId!==p.id){finishSpike(b);return false}
  spikes=replaceSpike(spikes,anchor);chargeAbilitySlot(b,SPIKE.id,SPIKE.cooldown);
  emit(arenaWorld(),'spike',b,4*map.scale,.46,{angle:Math.atan2(b.ny,b.nx),seat:b.seat});
  b.spikePhase='recover';b.spikeClock=0;b.spikeAnchor=null;tone(650);
 }
 if(b.spikePhase==='recover'&&b.spikeClock>=SPIKE.recover-1e-8){finishSpike(b);return false}
 return true
}
function stepSpikes(dt,map){
 const islands=activePlatforms(map);spikes=spikes.filter(s=>{const p=map.platforms[s.platformId];return p&&!p.swallowed});
 for(const s of spikes){s.age+=dt;const q=spikePose(s,islands.find(p=>p.id===s.platformId));if(!q||s.age<.06)continue;
  for(const b of bodies){if(b.eliminated||b.blink||spawning(b)||platformHurtboxOff(b))continue;if(spikeSweptTouches(q,b,previousVisuals.get(b)))eliminateRoundPlayer(b,false,'spike')}
  for(const o of actionState.items)if(o.type==='clone'&&tangible(o)&&spikeSweptTouches(q,o,null))o.gone=true
 }
}
function drawSpikes(map=mapGeometry){
 if(!spikeAtlas.complete||spikeAtlas.naturalWidth!==256)return;
 const a=SPIKE_ART.sprite;
 for(const s of spikes){const q=spikePose(s,activePlatforms(map).find(p=>p.id===s.platformId));if(!q||q.length<=0)continue;
  const full=q.fullLength/a.pivotY,wide=full*a.w/a.h;
  ctx.save();ctx.translate(q.x,q.y);ctx.rotate(Math.atan2(q.ny,q.nx));
  // The packed sprite is rotated 90 degrees: root at left, tip at right.
  // Keep the original pivot, and draw before islands to bury the root.
  ctx.drawImage(spikeAtlas,a.sx,a.sy,a.sw,a.sh,q.length-full,-wide/2,full,wide);
  ctx.restore()
 }
}
function drawSpikeCast(b){
 if(!b.spikePhase||b.spikePhase==='idle'||!spikeAtlas.complete||spikeAtlas.naturalWidth!==256)return false;
 window.jellyBoplAirClips??={};if(window.jellyBoplAirClips.spike!==spikeAtlas)window.jellyBoplAirClips.spike=spikeAtlas;
 const atlas=window.jellyPlayerAtlas?.(b.seat,'spike')||spikeAtlas,a=SPIKE_ART.cast,v=visualPosition(b),f=spikeFrame(b.spikePhase,prefs.reduce?0:b.spikeClock),unit=b.r/BOPL_PHYSICS.radius,w=a.w*unit/a.ppu,h=a.h*unit/a.ppu;
 ctx.save();ctx.translate(v.x,v.y);if(b.grounded)ctx.rotate(Math.atan2(b.nx,-b.ny));if(b.facing<0)ctx.scale(-1,1);
 ctx.drawImage(atlas,(f%4)*a.stride,Math.floor(f/4)*a.stride,a.sw,a.sh,-w*a.pivotX,-h*(1-a.pivotY),w,h);ctx.restore();return true
}
function updateHoleCast(b,held,dt,map){
 
 const pressed=held&&b.abilityPressed;
 if(pressed&&!holeActive(b)&&!holePlacementBlocked(blackHoles,bodies,b)&&b.loadout?.includes(HOLE.id)&&!b.dash&&!rocketActive(b)&&b.bowPhase==='idle'&&(!b.carryPhase||b.carryPhase==='idle')){
  b.holeClock=0;b.holeGrounded=b.grounded;b.holeFacing=b.facing||1;
  ensureMotion(b);if(!b.grounded){b.selfVx*=HOLE.airDamping;b.selfVy*=HOLE.airDamping;b.externalVx*=HOLE.airDamping;b.externalVy*=HOLE.airDamping;syncMotion(b)}
 }
 if(!holeActive(b))return false;
 if(b.grounded!==b.holeGrounded){b.holeClock=-1;return false}
 const old=b.holeClock;b.holeClock+=dt;
 if(old<HOLE.enterTicks/60-1e-9&&b.holeClock>=HOLE.enterTicks/60-1e-9){
  const scale=map?.scale||b.r/BOPL_PHYSICS.radius,nx=b.grounded&&map&&Number.isFinite(b.nx)?b.nx:0,ny=b.grounded&&map&&Number.isFinite(b.ny)?b.ny:-1,face=b.holeFacing;
  if(blackHoles.length){b.holeClock=-1;return false}
  tone('hole');blackHoles.push(makeHole(b.x+(-ny*HOLE.offsetX*face+nx*HOLE.offsetY)*scale,b.y+(nx*HOLE.offsetX*face+ny*HOLE.offsetY)*scale,scale,b.seat));
  chargeAbilitySlot(b,25,HOLE.cooldown);
 }
 if(b.holeClock>=(HOLE.enterTicks+HOLE.exitTicks)/60-1e-9){b.holeClock=-1;return false}
 return true
}
function stepBlackHoles(dt,map){
 for(const b of bodies){b.holePullX=0;b.holePullY=0;b.holeWeight=0}
 if(!blackHoles.length)return;
 const scale=map?.scale||bodies[0]?.r/BOPL_PHYSICS.radius||10;
 for(const h of blackHoles)if(h.blink)h.blink=Math.max(0,h.blink-dt);else if(h.magnetOwner==null)advanceHole(h,dt,scale);
 for(const h of blackHoles){
  if(h.blink||h.magnetOwner!=null)continue;
  for(const other of blackHoles){if(other===h||other.blink)continue;const a=arenaHoleField(other,h.x,h.y,scale,{mass:h.mass});h.vx+=a.x*dt;h.vy+=a.y*dt}
  for(const p of activePlatforms(map)){
   // The source only absorbs a platform when its capsule contains the
   // center of the hole. Keep stable IDs for attached bodies and snapshots.
   if(nearestSurface(p,0,h.x,h.y).gap<=0){
    p.swallowed=true;growHole(h,p.mass,scale);
    for(const b of bodies){if(b.platformId===p.id){b.grounded=false;b.platformId=null;b.surfaceSpeed=0;b.detachId=null;b.detachTime=0;ensureMotion(b);syncMotion(b)}}
    continue
   }
   const controlled=bodies.some(b=>!b.eliminated&&b.platformId===p.id&&b.carryPhase&&b.carryPhase!=='idle');const a=arenaPlatformPull(h,p,scale,controlled);p.loadX+=a.x;p.loadY+=a.y;if(a.x||a.y){p.holePulled=true;p.holeWeight=Math.max(p.holeWeight||0,a.weight||0)}
  }
  for(const b of bodies){if(b.eliminated||b.blink||spawning(b)||platformHurtboxOff(b))continue;const d=Math.hypot(b.x-h.x,b.y-h.y);
   if(d<=h.r+b.r*.5){growHole(h,1,scale);eliminateRoundPlayer(b,false,'hole');continue}
   const a=arenaPlayerDelta(h,b,scale,dt);ensureMotion(b);b.externalVx+=a.x;b.externalVy+=a.y;syncMotion(b);b.holePullX=(b.holePullX||0)+a.x;b.holePullY=(b.holePullY||0)+a.y;b.holeWeight=Math.max(b.holeWeight,a.weight||0)
  }
  for(let i=bowShots.length-1;i>=0;i--){const p=bowShots[i];if(p.blink)continue;if(Math.hypot(p.x-h.x,p.y-h.y)<=h.r){bowShots.splice(i,1);growHole(h,1,scale);continue}const a=arenaHoleField(h,p.x,p.y,scale,{mass:2});if(a.x||a.y){p.stuck=null;p.vx+=a.x*dt;p.vy+=a.y*dt}}
  for(let i=releasedRockets.length-1;i>=0;i--){const p=releasedRockets[i];if(p.blink)continue;if(Math.hypot(p.x-h.x,p.y-h.y)<=h.r){releasedRockets.splice(i,1);growHole(h,1,scale)}}
  for(const b of bodies){if(b.rocket&&!b.rocket.blink&&Math.hypot(b.rocket.x-h.x,b.rocket.y-h.y)<=h.r){b.rocket=null;finishRocket(b,false);growHole(h,1,scale)}}
 }
 mergeHoles(blackHoles,scale);
}
// Growth ray: hold to aim, release to apply a persistent scale change
// to the nearest entity in the virtual arena.
function updateGrowthCast(b,held,raw,dt,map){
 if(held&&b.abilityPressed&&b.growthPhase==='idle'&&window.jellyBoplAirClips?.growth){
  b.growthPhase='enter';b.growthClock=0;b.growthPending=false;b.growthAim=b.facing<0?Math.PI:0;
  beginBowMotion(b)
 }
 if(b.growthPhase==='idle')return false;
 if(b.growthPhase!=='fire'){
  const d=raw.direction||(raw.pointer?{x:raw.pointer.x-b.x,y:raw.pointer.y-b.y}:raw.move||{x:Number(!!raw.right)-Number(!!raw.left),y:Number(!!raw.down)-Number(!!raw.up)});
  if(d&&Math.hypot(d.x,d.y)>.1)b.growthAim=Math.atan2(d.y,d.x)
 }
 const state=advanceGrowthCast({phase:b.growthPhase,clock:b.growthClock,pending:b.growthPending},held,dt);
 b.growthPhase=state.phase;b.growthClock=state.clock;b.growthPending=state.pending;
 if(state.fire){
  const unit=b.r/BOPL_PHYSICS.radius,world=arenaWorld(),hit=sceneRay(world,b,b.growthAim,GROWTH.range*(map?.scale||unit));
  const {dx,dy,origin:{x:ox,y:oy}}=hit;
  growthBeams.push({x:ox,y:oy,ex:hit.x,ey:hit.y,bounce:hit.bounce,age:0,unit,hit:!!hit.target});
  if(hit.bounce)emit(world,'splash',hit.bounce,unit*3,.4);
  if(hit.kind==='hole')growHole(hit.target,Math.max(.1,hit.target.mass*GROWTH.blackHoleFactor),map?.scale||unit);
  else if(hit.target)resizeHit(world,hit.selfHit?b:hit.target,hit.kind,1);
  ensureMotion(b);b.externalVx-=dx*GROWTH.recoil*unit;b.externalVy-=dy*GROWTH.recoil*unit;syncMotion(b);tone(760)
 }
 if(state.done){chargeAbilitySlot(b,GROWTH.id,GROWTH.cooldown);return false}
 return true
}
function stepGrowth(dt,map,world,tick){
 for(const beam of growthBeams)beam.age+=dt;
 growthBeams=growthBeams.filter(e=>e.age<GROWTH.flareSeconds).slice(-24);
 for(const b of bodies)b.growthGlow=Math.max(0,(b.growthGlow||0)-(frozen(world,b)?dt:tick)*2);
 for(const p of activePlatforms(map))p.growthGlow=Math.max(0,(p.growthGlow||0)-dt*2);
 for(const j of growthJobs){
  const p=j.target;if(p.eliminated||p.swallowed){j.done=true;continue}
  if(p.blink||p.phased)continue;
  const isPlayer=j.kind==='player',elapsed=isPlayer&&!frozen(world,p)?tick:dt;
  if(elapsed<1e-6)continue;
  const time=isPlayer?j.time:j.time+elapsed,next=growTick(p.sizeFactor||1,time,j.multiplier,elapsed);
  if(isPlayer){
   resizeSlime({map},p,next);
   p.growthGlow=1;
  }else{
   const ratio=setPlatformSize(p,next);p.growthGlow=1;
   for(const b of bodies)if(!b.eliminated&&b.grounded&&b.platformId===p.id){const x=p.x+(b.x-p.x)*ratio,y=p.y+(b.y-p.y)*ratio;attachSurface(b,p,nearestSurface(p,b.r,x,y))}
  }
  j.time+=elapsed;if(j.time>GROWTH_KEYS.at(-1)[0]+1e-9)j.done=true
 }
 growthJobs=growthJobs.filter(j=>!j.done)
}
// First press places the marker without consuming cooldown. Second press
// swaps eligible entities and consumes only the owning slot's cooldown.
function updateAtom(b,dt,map){
 if(!b.abilityPressed||!abilityHeld(b,ATOM.id)||b.eliminated)return;
 const slot=b.activeAbilitySlot,unit=map?.scale||b.r/BOPL_PHYSICS.radius,marker=atomMarkerFor(atomMarkers,b.seat,slot);
 if(marker?.blink||marker?.magnetOwner!=null)return;
 if(!marker){
  const p=makeAtomMarker(b,slot,unit);atomMarkers.push(p);
  atomEffects.push({x:p.x,y:p.y,r:p.r*1.8,age:0,color:b.color,type:'place'});tone(660);return
 }
 const entities=[
  ...bodies.filter(p=>tangible(p)&&!spawning(p)&&!platformHurtboxOff(p)).map(p=>({object:p,kind:'player',r:p.r})),
  ...bowShots.filter(tangible).map(p=>({object:p,kind:'arrow',r:0})),
  ...releasedRockets.filter(tangible).map(p=>({object:p,kind:'rocket',r:p.r})),
  ...blackHoles.filter(tangible).map(p=>({object:p,kind:'hole',r:p.r})),
  ...actionState.items.filter(p=>tangible(p)&&['grenade','mine','boulder','smoke','cloud','clone'].includes(p.type)).map(p=>({object:p,kind:'marker',r:p.r})),
  ...atomMarkers.filter(tangible).map(p=>({object:p,kind:'marker',r:p.r})),
  ...bodies.filter(p=>p.rocket&&tangible(p.rocket)).map(p=>({object:p.rocket,kind:'rocket',r:p.rocket.r}))
 ];
 const swap=atomSwapPlan(b,marker,entities,unit);
 // Never move ordinary map islands (source groundLayer filter).
 for(const change of swap.changes){
  const p=change.object;
  if(change.kind==='player'){
   ensureMotion(p);p.selfVx=p.selfVy=0;syncMotion(p);
   finishCarry(p);p.grounded=false;p.platformId=null;p.detachId=null;p.detachTime=0;p.surfaceSpeed=0;p.surfaceDirection=0;p.surfaceInputKey='';
   p.trail=[];p.trailPos=null;p.trailX=null;p.trailPlatform=null;
  }
  if(change.kind==='arrow')p.stuck=null;
  if(p.type==='clone'){p.grounded=false;p.platformId=null}
  p.x=change.x;p.y=change.y;resetVisual(p);
  if(change.kind==='player'){
   // Resolve an overlap with the web capsule collider without changing
   // the normal relative-offset swap in unobstructed space.
   for(const island of activePlatforms(map)){const q=nearestSurface(island,p.r,p.x,p.y);if(q.gap<0){p.x=q.x+q.nx*.02*unit;p.y=q.y+q.ny*.02*unit}}
  }
  atomEffects.push({x:change.fromX,y:change.fromY,r:Math.max(unit*.6,p.r||unit),age:0,color:p.color||b.color,type:'depart'});
  atomEffects.push({x:p.x,y:p.y,r:Math.max(unit*.6,p.r||unit),age:0,color:p.color||b.color,type:'arrive'});
 }
 atomEffects.push({x:swap.a.x,y:swap.a.y,r:swap.a.r,age:0,color:b.color,type:'burst'});
 atomEffects.push({x:swap.b.x,y:swap.b.y,r:swap.b.r,age:0,color:b.color,type:'burst',...(swap.connect?{ex:swap.a.x,ey:swap.a.y}:{})});
 atomMarkers=atomMarkers.filter(p=>p!==marker);
 atomEffects=atomEffects.slice(-48);chargeAbilitySlot(b,ATOM.id,ATOM.cooldown);tone(880)
}
function stepAtoms(dt,map){
 const unit=map?.scale||10;
 for(const p of atomMarkers){
  if(p.blink){p.blink=Math.max(0,p.blink-dt);continue}
  p.age+=dt;if(p.magnetOwner!=null)continue;
  // TeleportIndicator #2537 floats and rebounds relative to a moving surface.
  for(const h of blackHoles){if(h.blink)continue;const a=arenaHoleField(h,p.x,p.y,unit,{mass:p.mass});p.vx+=a.x*dt;p.vy+=a.y*dt}
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(ATOM.drag,dt*60);p.vy*=Math.pow(ATOM.drag,dt*60);
  for(const island of activePlatforms(map)){
   const q=nearestSurface(island,p.r,p.x,p.y);if(q.gap>=0)continue;
   p.x=q.x;p.y=q.y;
   const surface=platformVelocityAt(island,q.x,q.y);
   const vn=(p.vx-surface.x)*q.nx+(p.vy-surface.y)*q.ny;
   if(vn>=0)continue;
   const impulse=-vn*(vn< -2*unit?1+ATOM.bounce:1)/(1/p.mass+1/island.mass);
   p.vx+=q.nx*impulse/p.mass;p.vy+=q.ny*impulse/p.mass;
   island.vx-=q.nx*impulse/island.mass;island.vy-=q.ny*impulse/island.mass
  }
 }
 atomMarkers=atomMarkers.filter(p=>p.y<(map?.water??height)+p.r&&p.x>-p.r*4&&p.x<width+p.r*4&&p.y>-p.r*4&&!bodies.find(b=>b.seat===p.seat)?.eliminated&&!blackHoles.some(h=>!h.blink&&!p.blink&&Math.hypot(h.x-p.x,h.y-p.y)<h.r));
 for(const e of atomEffects)e.age+=dt;atomEffects=atomEffects.filter(e=>e.age<ATOM.effectDuration);
}
function impactSound(a,b,speed){
 if(a.stone||b.stone)tone(speed>22?'stoneImpact':'bounce');
 else if(speed>13)tone('impact')
}
function simulateArena(tick,gamepads){
 if(roundEnding?.shown)return;
 const world=arenaWorld();
 if(!mapEntering(mapGeometry))worldStep(world,tick);
 const dt=tick*timeFactor(actionState),paused=dt<1e-6;
 const crushBefore=snapshotCrushPlatforms(mapGeometry?.platforms||[]),crushRadii=new Map(bodies.map(b=>[b,b.r]));for(const p of rocketEffects)p.age+=dt;rocketEffects=rocketEffects.filter(p=>rocketFxFrame(p.age)>=0);captureVisuals();
 if(!mapEntering(mapGeometry)){
  if(!paused)stepPlatformForms(dt,mapGeometry);
  stepGrowth(dt,mapGeometry,world,tick);
  if(!paused){stepBlackHoles(dt,mapGeometry);stepAtoms(dt,mapGeometry)}
 }
 if(!paused&&mapGeometry){const old=mapGeometry.platforms.map(p=>({x:p.x,y:p.y,angle:p.angle,half:p.half,halfY:p.halfY,rad:p.rad}));advancePlatforms(mapGeometry,dt,bodies,spikes.length?(platforms,scale)=>resolveSpikeContacts(spikes,platforms.filter(p=>!p.phased),scale):null,impactSound);for(const p of mapGeometry.platforms)p.previousPose=old[p.id];for(const b of bodies){if(b.eliminated||b.blink||platformHurtboxOff(b)||b.action?.id===8)continue;const p=b.grounded?activePlatforms(mapGeometry).find(v=>v.id===b.platformId):null;if(p){ensureMotion(b);const before=surfaceAt({...p,...old[p.id]},b.r,b.surfaceU),q=surfaceAt(p,b.r,b.surfaceU),own=-before.ny*b.selfVx+before.nx*b.selfVy,external=-before.ny*b.externalVx+before.nx*b.externalVy,outward=before.nx*b.externalVx+before.ny*b.externalVy;attachSurface(b,p,q);setSurfaceMotion(b,q,own,external);if(outward>mapGeometry.scale*1.5||((b.holePullX||b.holePullY)&&outward>0)){b.externalVx+=q.nx*outward;b.externalVy+=q.ny*outward;syncMotion(b)}}for(const mark of b.trail||[]){const platform=mapGeometry.platforms[mark.platformId];if(platform&&!platform.swallowed&&old[platform.id])transportPoint(mark,old[platform.id],platform)}if(b.trailPos&&p)transportPoint(b.trailPos,old[p.id],p)}}const entering=mapEntering(mapGeometry),f=floor();if(!paused)stepReleasedRocketVisuals(dt,width,height,mapGeometry,f);bodies.forEach(b=>{if(b.eliminated)return;const i=b.seat;const remote=onlineActive&&onlineRoom.role==='host'&&i===1,received=remote&&performance.now()-remoteInputAt<650?remoteInput:{},raw=remote?{...received,jump:!!(received.jump||remoteJump),slots:[0,1,2].map(j=>!!(received.slots?.[j]||remoteSlots[j]))}:readNetworkInput(i,gamepads);
 if(remote){remoteJump=false;remoteSlots=[false,false,false]}
 if(!remote&&!b.practiceDummy)touchControls.consume(deviceSeats[i]);
 if(frozen(world,b)&&paused){b.slotHeld=[...raw.slots];jumpPrev[i]=!!raw.jump;return}
 const dt=frozen(world,b)?tick*timeFactor(actionState):tick;
 beginAbilityTick(b,raw.slots,dt,entering||spawning(b)||b.magnetOwner!=null||!!b.bite||!!b.ragdoll||!!b.blink||b.reviving>0);
 if(b.magnetOwner!=null){
  if(b.ragdoll)b.ragdoll.age+=dt;
  jumpPrev[i]=!!raw.jump;return
 }
 // The round intro consumes input so held buttons cannot accidentally cast.
 if(entering||spawning(b)){if(spawning(b))b.spawnClock=Math.min(SPAWN_DURATION,b.spawnClock+dt);jumpPrev[i]=!!raw.jump;return}
 const jump=!!raw.jump,wasGrounded=b.grounded,input={left:raw.left,right:raw.right,up:raw.up,down:raw.down,move:raw.move||null,jump:jump&&!jumpPrev[i]},slotButtons=raw.slots||[],pointer=raw.direction?{x:b.x+raw.direction.x*100,y:b.y+raw.direction.y*100}:raw.pointer||null,p={direction:raw.direction},rocketDirection=raw.direction||null;
 b.cloneInput=input;
 const result=playerAction(world,b,raw,input,dt);
 if(result!=='pass'){
  if(result==='lock'&&!b.eliminated)stepIsland(b,{},dt,mapGeometry,width);
  if(!b.eliminated&&!b.bite){advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce)}
  jumpPrev[i]=jump;return
 }
 const formOwnsTick=updatePlatformForm(b,abilityHeld(b,PLATFORM_FORM.id),raw,dt,mapGeometry);
 if(formOwnsTick){jumpPrev[i]=!!jump;return}
 const spikeOwnsTick=updateSpike(b,dt,mapGeometry);
 if(spikeOwnsTick){if(mapGeometry)stepIsland(b,{},dt,mapGeometry,width);else stepTraining(b,{},dt,width,f);jumpPrev[i]=!!jump;return}
 const magnetOwnsTick=updateMagnet(b,abilityHeld(b,MAGNET.id),raw,dt,mapGeometry);
 if(magnetOwnsTick){const motion={...input,jump:false};if(mapGeometry)stepIsland(b,motion,dt,mapGeometry,width);else stepTraining(b,motion,dt,width,f);advanceAnimation(b,dt,wasGrounded);jumpPrev[i]=!!jump;return}
 updateAtom(b,dt,mapGeometry);
 const growthOwnsTick=updateGrowthCast(b,abilityHeld(b,GROWTH.id),raw,dt,mapGeometry);
 if(growthOwnsTick){const movement={...input,jump:false};const ended=mapGeometry?stepIsland(b,movement,dt,mapGeometry,width):(stepTraining(b,movement,dt,width,f),false);if(!ended){advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)}jumpPrev[i]=!!jump;return}
 const holeOwnsTick=updateHoleCast(b,abilityHeld(b,25),dt,mapGeometry);
 if(holeOwnsTick){if(mapGeometry)stepIsland(b,{},dt,mapGeometry,width);else stepTraining(b,{},dt,width,f);advanceAnimation(b,dt,wasGrounded);jumpPrev[i]=!!jump;return}
 const carryOwnsTick=updateCarry(b,abilityHeld(b,9),input,dt,mapGeometry,width);
 if(carryOwnsTick){advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches);jumpPrev[i]=!!jump;return}
 const dashOwnsTick=updateDash(b,abilityHeld(b,3),dashInput(input,pointer,b,raw.direction?p:null),dt,mapGeometry,width,f);
 if(dashOwnsTick){jumpPrev[i]=!!jump;return}
 updateRocket(b,abilityHeld(b,24),{...input,rocketDirection,rocketPointer:raw.pointer},dt,mapGeometry,width,height,f);
 const locked=rocketActive(b);
 // Block local locomotion and competing ability input while the cast owns controls.
 // External forces and ordinary gravity remain separate from player input.
 if(locked){ensureMotion(b);b.selfVx=0;b.selfVy=0;b.surfaceInputKey='';b.surfaceDirection=0;syncMotion(b)}
 updateBow(b,locked?{}:input,!locked&&abilityHeld(b,16),dt,locked?null:pointer);
 const movement=locked?{}:input;
 const respawned=mapGeometry?stepIsland(b,movement,dt,mapGeometry,width):(stepTraining(b,movement,dt,width,f),false);if(!respawned){finishBowMovementOnLanding(b,wasGrounded);advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)}else{b.bowPhase='idle';b.bowClock=0;b.bowPendingRelease=false;if(rocketActive(b))finishRocket(b)}jumpPrev[i]=!!jump});keyboardInput.consume();
 if(!entering){resolveBeams(world,tick);slimeContacts(world,frozen)}
 if(!entering&&!paused){stepSpikes(dt,mapGeometry);for(const b of bodies)if(!b.action&&!b.blink)checkArenaCrush(b,mapGeometry,crushBefore,crushRadii.get(b),dt);updateBowShots(dt);resolveRocketRoundEvents()}for(const b of bodies)if(!b.eliminated&&b.action?.id===8)holdTimeCaster(b,b.action);updateRoundPresentation(tick);}
function onlineSeat(){return onlineRoom.role==='guest'?1:0}
function defaultOnlineDevice(){return matchMedia('(pointer:coarse)').matches?'touch:0':'keyboard'}
function onlineStatus(message){$('online-status').textContent=message;if(onlineActive){$('j-room-state').textContent=message;updateNetworkBadge()}}
function onlinePing(ms){networkPing=ms;updateNetworkBadge()}
function updateNetworkBadge(){const el=$('j-network-status');if(!el)return;el.hidden=!onlineActive||screen!=='arena';if(el.hidden)return;const state=$('j-network-label');const text=onlineRoom.recovering?'RECONECTANDO · PARTIDA PAUSADA':onlineRoom.connected?(networkPing===null?'ONLINE':'PING '+networkPing+' ms'):'AGUARDANDO CONEXÃO';if(state.textContent!==text)state.textContent=text;el.classList.toggle('recovering',onlineRoom.recovering)}
function onlineInterrupted(){touchControls.clear();remoteInput={};remoteInputAt=0;remoteJump=false;remoteSlots=[false,false,false];predictionInput={};simAccumulator=0;keyboardInput.clear();onlineStatus('Reconectando… a partida será preservada por 45 s');updateOnlineUI()}

function updateOnlineUI(){
 refreshMap(selectedMap);
 const setup=$('setup');setup.classList.toggle('online-lobby',onlineActive);setup.dataset.guest=String(onlineActive&&onlineRoom.role==='guest');
 window.jellyOnlineActive=onlineActive;window.jellyOnlineGuest=onlineActive&&onlineRoom.role==='guest';
 $('j-room-banner').hidden=!onlineActive;$('j-lobby-heading').textContent=onlineActive?'ONLINE GAME':'LOCAL GAME';
 $('j-room-id').textContent=onlineRoom.code||'';
 $('j-room-state').textContent=onlineRoom.recovering?'RECONECTANDO…':onlineRoom.connected?'2 / 2 · CONECTADO':'1 / 2 · AGUARDANDO JOGADOR';updateNetworkBadge();
 for(const card of document.querySelectorAll('#setup .j-slot')){const remote=onlineActive&&Number(card.dataset.seat)!==onlineSeat();card.dataset.remote=String(remote);card.querySelector('.j-card').inert=remote}
 for(const btn of document.querySelectorAll('[data-j-map]')){if(onlineActive&&onlineRoom.role==='guest')btn.setAttribute('aria-disabled','true');else btn.removeAttribute('aria-disabled')}
 window.jellyRefreshLobby?.()
}
function endOnline(){
 cueLog.length=0;lastGuestCue=0;
 onlineAttempt++;onlinePending=false;onlineActive=false;onlineRoom.close();remoteInput={};remoteInputAt=0;remoteJump=false;remoteSlots=[false,false,false];guestLobbyKey='';guestRound=0;onlinePhase=0;guestPhase=-1;networkPing=null;networkInputKey='';lastInputSend=0;predictionInput={};lastNetworkAt=lastLobbyAt=0;deviceSeats.fill(null);
 updateOnlineUI();notifyRoster();$('online-host').disabled=$('online-join').disabled=false;size()
}
function onlineLost(message){if(!onlineActive&&!onlinePending)return;if(onlineActive&&onlineRoom.role==='host'){deviceSeats[1]=null;remoteInput={};remoteJump=false;remoteSlots=[false,false,false];show('setup');notifyRoster();onlineStatus('Jogador desconectado. A sala continua aberta.');return}endOnline();show('online');onlineStatus(message||'Conexão encerrada')}
function onlineConnected(resumed){
 if(!onlineActive)return;
 lastNetworkAt=0;networkInputKey='';lastInputSend=0;remoteInput={};remoteInputAt=0;
 if(onlineRoom.role==='host'){deviceSeats[1]='remote';notifyRoster();if(!resumed&&screen==='setup')window.jellyApplyLobby?.(1,{...window.jellyReadLobby(1),ready:false});if(screen==='arena')sendOnlineSnapshot(true);else sendOnlineLobby(true)}else if(screen==='setup')sendOnlineLobby(true);
 updateOnlineUI()
}
async function openOnline(role,code){
 if(onlinePending)return;onlinePending=true;const attempt=++onlineAttempt;
 $('online-host').disabled=$('online-join').disabled=true;onlineStatus(role==='host'?'Criando sala…':'Conectando à sala…');
 try{
  await onlineRoom.open(role,code);if(attempt!==onlineAttempt)return;
  onlinePending=false;onlineActive=true;guestLobbyKey='';guestRound=0;onlinePhase=0;guestPhase=-1;networkPing=null;networkInputKey='';lastInputSend=0;predictionInput={};lastNetworkAt=lastLobbyAt=0;deviceSeats.fill(null);
  deviceSeats[onlineSeat()]=defaultOnlineDevice();if(onlineRoom.connected)deviceSeats[1-onlineSeat()]='remote';
  window.jellyOnlineActive=true;window.jellyOnlineGuest=role==='guest';show('setup');notifyRoster();
  for(const i of [0,1]){const p=window.jellyReadLobby?.(i);if(p)window.jellyApplyLobby(i,{...p,ready:false})}
  updateOnlineUI();sendOnlineLobby(true);if(role==='host')onlineStatus(onlineRoom.connected?'Jogador conectado':'Aguardando outro jogador');
 }catch(e){if(attempt===onlineAttempt){endOnline();onlineStatus(e.message||'Não foi possível conectar')}}
 finally{if(!onlinePending)$('online-host').disabled=$('online-join').disabled=false}
}
function setOnlineMap(value){selectedMap=onlineMap=findArena(value).id;refreshMap(selectedMap);if(!window.jellyMapTextures?.long||!window.jellyMapTextures?.small)window.jellyLoadHostedMap?.()}
function sendOnlineLobby(force=false){
 if(!onlineActive||!onlineRoom.connected||screen!=='setup')return;
 const local=cleanLobby(window.jellyReadLobby?.(onlineSeat()));if(!local)return;
 const data=onlineRoom.role==='host'?{players:[0,1].map(i=>cleanLobby(window.jellyReadLobby(i))),map:selectedMap,phase:onlinePhase}:{player:local};const key=JSON.stringify(data);if(!force&&key===guestLobbyKey)return;if(onlineRoom.send(onlineRoom.role==='host'?'lobby':'selection',data))guestLobbyKey=key
}
function sendOnlineSnapshot(force=false){
 if(!onlineActive||onlineRoom.role!=='host'||!onlineRoom.connected||screen!=='arena')return;
 const fields=['action','bite','ragdoll','brakeTime','drillExit','drillAngle','turnTime','blink','hiddenTime','reviving','hook','seat','x','y','vx','vy','r','sizeFactor','growthCount','growthPhase','growthClock','growthAim','growthGlow','formState','formClock','formElapsed','formAngle','formPlatformId','formCursor','formClip','spikePhase','spikeClock','magnetPhase','magnetClock','magnetPullTime','magnetVisualTime','magnetAim','magnetHolding','magnetOwner','color','team','loadout','slotCooldowns','activeAbilitySlot','grounded','platformId','surfaceU','surfaceSpeed','nx','ny','facing','animState','animClock','visualEpoch','eliminated','bowPhase','bowClock','bowPendingRelease','bowLockedCharge','bowReleaseGround','bowAim','dash','rocketPhase','rocketClip','rocketClipClock','rocket','carryPhase','carryClock','carryMoving','carryTangent','carryNormal','spawnClock','holeClock','holeGrounded','holeFacing'];
 const players=bodies.map(b=>{const out={};for(const k of fields)if(b[k]!==undefined)out[k]=b[k];if(b.hook)out.hook=lineSnapshot(b.hook);out.trail=b.trail.slice(-12).map(({x,y,r,age,angle,platformId,landing,color})=>({x,y,r,age,angle,platformId,landing,color}));return out});
 const winner=roundEnding?.shown?(bodies.filter(b=>!b.eliminated).length===1?bodies.find(b=>!b.eliminated).seat:null):null;
 onlineRoom.send('snapshot',{phase:onlinePhase,map:selectedMap,serial:roundSerial,cues:cueLog,actions:actionState,platformState:platformSnapshot(mapGeometry),players,shots:bowShots,bursts:bowBursts,rockets:releasedRockets,holes:blackHoles,spikes,growthBeams,atomMarkers,atomEffects,effects:rocketEffects,roundFx,ending:roundEnding,causes:[...roundCauses],scores:roundScores,winner},!force)
}
function applyOnlineSnapshot(m){
 if(!Number.isSafeInteger(m.phase)||m.phase<guestPhase||(screen==='setup'&&m.phase===guestPhase))return;guestPhase=m.phase;
 if(!Array.isArray(m.players)||m.players.length!==2||!m.players.every((b,i)=>b.seat===i&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&Number.isFinite(b.r)&&b.r>0&&b.r<100))return;
 if(screen==='arena'&&findArena(m.map).id!==selectedMap){setOnlineMap(m.map);mapGeometry=makeMap(width,height)}
 if(screen!=='arena'){setOnlineMap(m.map);onlineStarting=true;try{show('arena')}finally{onlineStarting=false}}
 if(guestRound!==m.serial){resetRoundPresentation();guestRound=m.serial}if(mapGeometry&&m.platformState)applyPlatformSnapshot(mapGeometry,m.platformState);else if(mapGeometry&&mapEntering(mapGeometry))advancePlatforms(mapGeometry,PLATFORM_RULES.entrySeconds+PLATFORM_RULES.maxDelay,[]);
 remoteCues(m.cues);actionState=readActionState(m.actions);const prior=bodies;previousVisuals=new WeakMap();
 bodies=m.players.map((b,i)=>{const next={...b,bowEquipped:Array.isArray(b.loadout)&&b.loadout.includes(16),spriteAtlas:null,spriteSource:null,trail:Array.isArray(b.trail)?b.trail.slice(-48):[]};const old=prior[i];if(old&&old.visualEpoch===next.visualEpoch)previousVisuals.set(next,{x:old.x,y:old.y,epoch:old.visualEpoch||0,spriteAngle:old.spriteAngle});return next});
 spikes=Array.isArray(m.spikes)?m.spikes.filter(validSpike).slice(0,6):[];bowShots=Array.isArray(m.shots)?m.shots.slice(0,40):[];bowBursts=Array.isArray(m.bursts)?m.bursts.slice(0,40):[];releasedRockets=Array.isArray(m.rockets)?m.rockets.slice(0,40):[];blackHoles=Array.isArray(m.holes)?m.holes.filter(h=>h&&[h.x,h.y,h.r,h.mass,h.age].every(Number.isFinite)&&h.r>0&&h.r<10000).slice(0,2):[];growthBeams=Array.isArray(m.growthBeams)?m.growthBeams.filter(e=>e&&[e.x,e.y,e.ex,e.ey,e.age].every(Number.isFinite)&&e.age>=0&&e.age<GROWTH.flareSeconds&&(!e.bounce||[e.bounce.x,e.bounce.y].every(Number.isFinite))).slice(0,24):[];atomMarkers=Array.isArray(m.atomMarkers)?m.atomMarkers.filter(validAtomMarker).slice(0,12):[];atomEffects=Array.isArray(m.atomEffects)?m.atomEffects.filter(e=>e&&[e.x,e.y,e.r,e.age].every(Number.isFinite)&&e.r>0&&e.age>=0&&e.age<ATOM.effectDuration).slice(0,48):[];rocketEffects=Array.isArray(m.effects)?m.effects.slice(0,40):[];roundFx=Array.isArray(m.roundFx)?m.roundFx.slice(0,40):[];
 roundSerial=m.serial;roundScores=Array.isArray(m.scores)?m.scores.slice(0,2):[0,0];roundCauses=new Map(Array.isArray(m.causes)?m.causes.slice(0,2):[]);roundEnding=m.ending||null;guestSnapshotAt=performance.now();
 if(roundEnding?.shown){if(!roundPanel||roundPanel.hidden)showRoundResult(m.winner===0||m.winner===1?m.winner:null)}else if(roundPanel)roundPanel.hidden=true
}
function onlineMessage(m){
 if(!onlineActive)return;
 if(onlineRoom.role==='host'){
  if(m.t==='selection'&&screen==='setup'){const p=cleanLobby(m.player);if(p&&JSON.stringify(p)!==JSON.stringify(window.jellyReadLobby?.(1))){window.jellyApplyLobby?.(1,p);sendOnlineLobby(true)}}
  if(m.t==='input'&&screen==='arena'){const next=cleanInput(m.input);if(next.jump&&!remoteInput.jump)remoteJump=true;for(let j=0;j<3;j++)if(next.slots[j]&&!remoteInput.slots?.[j])remoteSlots[j]=true;remoteInput=next;remoteInputAt=performance.now()}
 }else{
  if(m.t==='lobby'&&screen==='setup'&&Number.isSafeInteger(m.phase)&&m.phase>=guestPhase){guestPhase=m.phase;const host=cleanLobby(m.players?.[0]);if(host){window.jellyApplyLobby?.(0,host);if(selectedMap!==m.map)setOnlineMap(m.map)}}
  if(m.t==='setup'&&Number.isSafeInteger(m.phase)&&m.phase>guestPhase){guestPhase=m.phase;if(screen==='arena'){show('setup');window.jellyApplyLobby?.(1,{...window.jellyReadLobby(1),ready:false});guestLobbyKey='';sendOnlineLobby(true)}}
  if(m.t==='snapshot')applyOnlineSnapshot(m)
 }
}
$('online-host').addEventListener('click',()=>openOnline('host'));
$('online-join-form').addEventListener('submit',e=>{e.preventDefault();const code=normalizeCode($('online-code').value);if(!validCode(code)){onlineStatus('ID inválido: use os seis números da sala');return}openOnline('guest',code)});
$('j-room-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(onlineRoom.code);$('j-room-state').textContent='ID COPIADO';setTimeout(()=>{if(onlineActive)updateOnlineUI()},1600)}catch{onlineStatus('Selecione e copie o ID exibido')}});
document.addEventListener('click',e=>{if(!onlineActive||screen!=='setup')return;const card=e.target.closest('#setup .j-slot');if(card&&Number(card.dataset.seat)!==onlineSeat()){e.preventDefault();e.stopImmediatePropagation()}},true);
window.addEventListener('pagehide',e=>{if(!e.persisted)onlineRoom.close()});
$('j-network-leave')?.addEventListener('click',()=>show('home'));


function keyboardFooter(){return ['slot1','slot2','slot3'].map(action=>keyboardBindings[action].filter(Boolean).map(bindingLabel).join(' / ')).join(' · ')+' · '+bindingLabel(keyboardBindings.jump[0])+' PULAR · ESC VOLTAR'}
function initKeyboardBindings(){
 const grid=$('j-bind-grid'),dialog=$('j-bind-dialog'),status=$('j-bind-status'),prompt=$('j-bind-prompt'),error=$('j-bind-error'),clear=$('j-bind-clear');
 let editing=null,returnFocus=null,pendingMouse=null;
 function save(){
  keyboardInput.clear();
  try{localStorage.setItem(BINDING_STORAGE,JSON.stringify(keyboardBindings));status.textContent='Controles salvos neste navegador.'}
  catch{status.textContent='Controles aplicados nesta sessão. Não foi possível salvar.'}
 }
 function render(){
  grid.replaceChildren();
  for(const [action,label] of ACTIONS){
   const row=document.createElement('div');row.className='j-bind-row';
   const title=document.createElement('strong');title.textContent=label;row.append(title);
   for(let index=0;index<2;index++){
    const b=document.createElement('button');b.type='button';b.className='j-bind-key';b.textContent=bindingLabel(keyboardBindings[action][index]);
    b.setAttribute('aria-label',label+' — '+(index?'alternativo':'principal')+': '+b.textContent);
    b.dataset.bindAction=action;b.dataset.bindIndex=String(index);row.append(b);
   }grid.append(row)
  }
 }
 function finish(code){
  if(!editing)return;
  const result=changeBinding(keyboardBindings,editing.action,editing.index,code);
  if(!result.ok){error.textContent=result.reason;return}
  keyboardBindings=result.bindings;save();render();dialog.close();
 }
 grid.addEventListener('click',e=>{
  const b=e.target.closest('[data-bind-action]');if(!b)return;
  editing={action:b.dataset.bindAction,index:Number(b.dataset.bindIndex)};returnFocus={...editing};pendingMouse=null;
  prompt.textContent=ACTIONS.find(([id])=>id===editing.action)[1]+' · '+(editing.index?'atalho alternativo':'atalho principal');
  error.textContent='';clear.hidden=editing.index===0;keyboardInput.clear();dialog.showModal();$('j-bind-capture').focus()
 });
 // Capture before the global menu listener, including Escape.
 addEventListener('keydown',e=>{
  if(!dialog.open||!editing)return;
  if(e.code==='Tab')return;
  if(e.code==='Enter'&&e.target.closest?.('#j-bind-cancel,#j-bind-clear'))return;
  e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
  if(e.code==='Escape'){dialog.close();return}
  if(e.ctrlKey||e.altKey||e.metaKey){error.textContent='Escolha uma tecla sem Ctrl, Alt ou Meta.';return}
  finish(e.code)
 },true);
 // The capture surface stays modal until mouseup. Cancel/clear are ordinary buttons.
 dialog.addEventListener('mousedown',e=>{
  if(!editing||e.target.closest('#j-bind-cancel,#j-bind-clear'))return;
  e.preventDefault();e.stopPropagation();if(pendingMouse===null)pendingMouse=e.button;
 });
 addEventListener('mouseup',e=>{
  if(!dialog.open||pendingMouse!==e.button)return;
  e.preventDefault();e.stopImmediatePropagation();pendingMouse=null;
  const code='Mouse'+e.button;
  // Defer until the click/auxclick has been delivered to the still-open dialog.
  setTimeout(()=>{if(dialog.open&&editing)finish(code)},0)
 },true);
 for(const event of ['contextmenu','auxclick'])dialog.addEventListener(event,e=>e.preventDefault());
 $('j-bind-cancel').addEventListener('click',()=>dialog.close());
 clear.addEventListener('click',()=>finish(null));
 dialog.addEventListener('close',()=>{
  editing=null;pendingMouse=null;keyboardInput.clear();
  if(returnFocus)grid.querySelector('[data-bind-action="'+returnFocus.action+'"][data-bind-index="'+returnFocus.index+'"]')?.focus();
  returnFocus=null
 });
 $('j-bind-defaults').addEventListener('click',()=>{keyboardBindings=defaultBindings();save();render();$('j-bind-defaults').focus()});
 render();
}
initKeyboardBindings();

function loop(now){
 const elapsed=(now-last)/1000;last=now;const gamepads=pads(),joinedNow=pollJoinInputs(),guest=onlineActive&&onlineRoom.role==='guest';
 touchControls.sync(deviceSeats,screen==='arena'&&!roundEnding?.shown&&(!onlineActive||onlineRoom.connected));
 if(screen==='arena'){
  if(!arenaPadBack(gamepads)){
   if(!guest&&(!onlineActive||onlineRoom.connected))simAccumulator=consumeSimulationTime(simAccumulator,elapsed,dt=>simulateArena(dt,gamepads));else simAccumulator=0;
   if(onlineActive&&onlineRoom.connected){
    if(guest){const input=readNetworkInput(1,gamepads),key=JSON.stringify(input);predictionInput=input;
     if((key!==networkInputKey&&now-lastInputSend>=8)||now-lastInputSend>=50){if(onlineRoom.send('input',{input},true)){networkInputKey=key;lastInputSend=now;keyboardInput.consume();touchControls.consume(deviceSeats[1])}}
    }else if(now-lastNetworkAt>=16){lastNetworkAt=now;sendOnlineSnapshot()}
   }
  }
 }else{simAccumulator=0;for(const p of connectedPads){if(!joinedNow.has(p.index))menuPad(p);if(screen==='arena')break}if(onlineActive&&screen==='setup'&&now-lastLobbyAt>=250){lastLobbyAt=now;sendOnlineLobby()}}
 visualAlpha=screen==='arena'&&!prefs.reduce&&!matchMedia('(prefers-reduced-motion: reduce)').matches?(guest?Math.min(1,(now-guestSnapshotAt)/16):Math.min(1,simAccumulator/SIM_DT)):1;
 updateNetworkBadge();draw(now);requestAnimationFrame(loop)
}apply();avatars();requestAnimationFrame(loop);