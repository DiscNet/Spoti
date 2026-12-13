import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {airVelocity,launchSpeed,travelStep,groundSpeed,attenuate,alignInput} from '../jelly/fixed-motion.js';
import {ARENAS,buildArena} from '../jelly/arenas.js';
import {surfaceData} from '../jelly/surface-data.js';
import {advancePlatforms,resolveImpact,platformSnapshot,applyPlatformSnapshot} from '../jelly/platform-physics.js';
import {slimeContacts,tickBite,resizeSlime} from '../jelly/slime-contact.js';
import {simulateLine,lineSnapshot,releaseLine,resetLineAfterDash} from '../jelly/rope-motion.js';
import {rayCapsule} from '../jelly/growth-ray.js';
import {roundedGap} from '../jelly/rounded-rect.js';

const dt=1/60;
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y);
test('Q32.32 launch and flight match all 1,440 reference samples at desktop and mobile scales',()=>{
 // Reference digest from the supplied PlayerPhysics.Jump, AddGravityFactor
 // and AirealMovement arithmetic, evaluated independently of this JS engine.
 const cases=[[0,1,0],[0,1,19],[1,0,0],[0,-1,-6],[-.6,.8,-12],[.8,-.6,13]];
 for(const u of [1,9,6,6.5]){
  const digest=createHash('sha256');
  for(const [nx,up,speed] of cases)for(const factor of [1,.5]){
   let v=launchSpeed({nx,ny:-up},speed*u,u);
   let x=v.offsetX,y=v.offsetY;
   for(let i=0;i<120;i++){
    const axis=i<20?0:i<55?1:i<88?-.5:0;
    v=airVelocity(v.x,v.y,axis,u,factor,1,i===0);
    const step=travelStep(v.x,v.y,dt,u);
    x+=step.x;y+=step.y;
    const raw=[v.x,-v.y,x,-y].map(n=>Math.round(n/u*4294967296));
    digest.update(JSON.stringify(raw))
   }
  }
  assert.equal(digest.digest('hex'),'b630f6dbf827909129b00fe2eab8341f9229a0b3842f7da06ec73d3ee68ad062')
 }
});
test('ice preserves momentum, reversal restarts acceleration, external drag spares self motion',()=>{
 close(groundSpeed(19,0,1,dt,true),16.53);
 close(groundSpeed(19,0,1,dt,false),9.5);
 close(groundSpeed(19,-1,1,dt,true),-3);
 close(groundSpeed(-18,-1,1,dt,false),-19);
 assert.equal(alignInput(.05,-.9,0,-1),0);
 assert.equal(alignInput(-.05,.9,0,-1),-1);
 const b={selfVx:7,selfVy:6,externalVx:-10,externalVy:10};
 attenuate(b,1);close(b.vx,-2.5);close(b.vy,15.5);assert.equal(b.selfVy,6)
});
test('all scene bodies have source materials and free angular motion survives network replication',()=>{
 let count=0,ice=0,spin=0,worlds=0;
 for(const scene of ARENAS){
  const m=buildArena(scene.id,960,540);
  assert.equal(m.playerGravity,m.biome===2?.5:1);
  assert.equal(m.gravity,1);
  advancePlatforms(m,3);
  for(const p of m.platforms){
   const profile=surfaceData(p);assert.ok(profile);count++;
   if(profile.material===2){ice++;close(profile.friction,.1)}
   if(profile.spin){spin++;close(p.omega,-profile.spin)}
  }
  const rock=m.platforms.find(p=>surfaceData(p).spin);
  if(!rock)continue;
  worlds++;
  const initial=rock.angle;
  advancePlatforms({...m,platforms:[rock]},dt);
  close(rock.omega,-.25*.995);
  close(rock.angle,initial+rock.omega*dt);
  const guest=buildArena(m.id,960,540);
  assert.ok(applyPlatformSnapshot(guest,platformSnapshot(m)));
  close(guest.platforms[rock.id].omega,rock.omega);
  assert.equal(guest.platforms[rock.id].profile,rock.profile)
 }
 assert.deepEqual([ARENAS.length,count,ice,spin,worlds],[124,1036,81,43,11])
});
test('islands transfer momentum and angular impulse once on approach',()=>{
 const a={x:0,y:0,half:5,halfY:5,rad:2,angle:0,profile:0,mass:3,inertia:60,omega:0,vx:7,vy:0};
 const b={...a,x:14,y:5,vx:-3};
 close(resolveImpact(a,b,1,0,1),10);
 close(a.vx+b.vx,4);close(a.vy+b.vy,0);
 assert.ok(Math.abs(a.omega)+Math.abs(b.omega)>0);
 assert.equal(resolveImpact(a,b,1,0,1),0)
});
test('dash ray includes vertical walls and the bevels of rotated tall platforms',()=>{
 const p={x:100,y:90,half:7,halfY:30,rad:3,angle:0};
 close(rayCapsule(0,116,1,0,p),90);
 close(rayCapsule(0,122,1,0,p),93-Math.sqrt(5));
 assert.equal(rayCapsule(0,124,1,0,p),Infinity);
 p.angle=Math.PI/2;
 close(rayCapsule(126,0,0,1,p),80)
});
function encounter(){
 const a={seat:0,x:0,y:0,r:13.68,grounded:true,sizeFactor:1.8,team:{id:0}};
 const b={seat:1,x:14,y:0,r:7.6,grounded:true,sizeFactor:1,team:{id:1}};
 const sounds=[],deaths=[];
 const w={players:[a,b],state:{items:[]},map:{scale:10,platforms:[]},sheltered:()=>false,
  sound:s=>sounds.push(s),eliminate(p,water,cause){p.eliminated=true;deaths.push([p.seat,water,cause])}};
 return {w,a,b,sounds,deaths}
}
test('bite, chew and swallow are timed to animation boundaries and fire only once',()=>{
 const {w,a,b,sounds,deaths}=encounter();
 slimeContacts(w,()=>false);
 const advance=n=>{for(let i=0;i<n;i++)tickBite(w,a,dt)};
 advance(8);assert.equal(a.bite.stage,'bite');assert.ok(!b.eliminated);
 advance(1);assert.equal(a.bite.stage,'chew');assert.deepEqual(deaths,[[1,false,'bite']]);
 advance(11);assert.equal(a.bite.stage,'swallow');close(a.sizeFactor,1.8);
 advance(12);assert.equal(a.bite,null);close(a.sizeFactor,1.92);close(a.r,7.6*1.92);
 assert.deepEqual(sounds,['bite','swallow']);
 resizeSlime(w,a,4);close(a.sizeFactor,3);resizeSlime(w,a,.01);close(a.sizeFactor,.3)
});
test('airborne, protected, allied and similarly sized slimes pass each other',()=>{
 for(const change of [({a})=>a.grounded=false,({b})=>b.blink=1,({b})=>b.reviving=1,
  ({a,b})=>b.team=a.team,({a})=>a.sizeFactor=1.67,({b})=>b.action={id:2}]){
  const e=encounter();change(e);slimeContacts(e.w,()=>false);assert.ok(!e.a.bite)
 }
 const {w,a}=encounter();slimeContacts(w,()=>true);assert.ok(!a.bite);
 slimeContacts(w,()=>false);a.grounded=false;tickBite(w,a,dt);assert.equal(a.bite,null)
});
test('a clone can be eaten without eliminating its owner',()=>{
 const {w,a,b,deaths}=encounter();
 const clone={...b,type:'clone',id:99};w.state.items.push(clone);b.x=300;
 slimeContacts(w,()=>false);tickBite(w,a,9*dt);
 assert.equal(clone.gone,true);assert.deepEqual(deaths,[])
});
test('rope sags, bends around a surface, replicates points and only cools the released slot',()=>{
 const w={map:{scale:10,platforms:[]}},b={x:10,y:20,vx:0,vy:0,r:7,grounded:false,
  loadout:[33,33,14],slotCooldowns:[0,0,0],hook:{slot:1,x:150,y:20}};
 const h=b.hook;
 simulateLine(w,b,h,null,false,dt);
 assert.ok(h.nodes.some(p=>p.y>20));
 const p={x:80,y:26,angle:0,half:18,halfY:5,rad:6};w.map.platforms.push(p);
 simulateLine(w,b,h,null,false,dt);
 for(const n of h.nodes)assert.ok(roundedGap(p,1,n.x,n.y)>-1e-6);
 const snap=lineSnapshot(h);
 assert.equal(snap.nodes,undefined);assert.equal(snap.path.length,h.nodes.length-2);
 assert.equal(b.slotCooldowns[1],0);
 b.x+=30;resetLineAfterDash(b);
 assert.equal(h.nodes[0].x,b.x);assert.equal(h.nodes.at(-1).x,h.x);
 for(const n of h.nodes){assert.equal(n.x,n.px);assert.equal(n.y,n.py)}
 for(let i=0;i<80&&b.hook;i++)simulateLine(w,b,h,null,true,dt);
 assert.equal(b.hook,null);assert.equal(b.slotCooldowns[0],0);assert.ok(b.slotCooldowns[1]>0);
 releaseLine(b);assert.equal(b.slotCooldowns[2],0)
});
