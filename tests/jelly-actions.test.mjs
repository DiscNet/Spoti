import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ABILITIES,ACTIONS} from '../jelly/roster.js';
import {createActions,playerAction,worldStep,deflectDeath,connectedCoils,frozen,readActionState,ignite,resolveBeams,magneticReaction} from '../jelly/actions.js';
import {cleanLobby} from '../jelly/online.js';
import {buildArena,spawnContact} from '../jelly/arenas.js';
import {roundedSurface} from '../jelly/rounded-rect.js';
import {advancePlatforms,applyPlatformSnapshot,platformSnapshot} from '../jelly/platform-physics.js';
import {beginAbilityTick} from '../jelly/ability-slots.js';
import {frameAt} from '../jelly/action-art.js';
import {CLIPS,CELLS} from '../jelly/clips.js';
import {BURSTS,TIMELINES} from '../jelly/bursts.js';
import {sceneRay,resizeHit,phaseHit,phasePlayer,duplicateHole,launchStone,previewThrow,throwPose,timeFactor} from '../jelly/interactions.js';
import {makeHole,mergeHoles} from '../jelly/black-hole.js';
import {HOLE} from '../jelly/black-hole.js';

const dt=1/60;
function match(loadout){
 const map=buildArena('level6',960,540);advancePlatforms(map,3);
 const players=[0,1].map(seat=>{
  const r=map.scale*.76,spot=spawnContact(map,seat,r),p=map.platforms[spot.id];
  return {seat,r,team:{id:seat},color:'#33ff00',vx:0,vy:0,loadout,grounded:true,platformId:p.id,
   facing:1,surfaceU:spot.u,...roundedSurface(p,r,spot.u)}
 });
 const w={players,map,state:createActions(),holes:[],rockets:[],arrows:[],random:()=>0,slow(){},sound(){},reset(){},shrink(o){o.shrunk=true},retire(){},sheltered:()=>false,eliminate(b){b.eliminated=true}};
 const b=players[0];
 function step(slot,n,direction={x:0,y:1}){
  const slots=[0,1,2].map(i=>i===slot);
  for(let i=0;i<n;i++){
   worldStep(w,dt);beginAbilityTick(b,slots,dt);playerAction(w,b,{slots,direction},{},dt)
  }
 }
 return {w,b,step}
}

test('each seat and online validation expose the same complete ability list',()=>{
 const html=readFileSync(new URL('../jelly/index.html',import.meta.url),'utf8');
 const ids=Object.keys(ABILITIES).map(Number);
 assert.equal(ids.length,30);assert.equal(ACTIONS.length,19);
 for(const id of ids){
  assert.equal(html.split('data-ability="'+id+'"').length-1,4,ABILITIES[id][0]);
  assert.ok(cleanLobby({loadout:[id,id,14],team:0,color:2}))
 }
 assert.equal(cleanLobby({loadout:[17,null,14],team:1,color:1}),null);
 assert.equal(HOLE.cooldown,ABILITIES[25][1])
});
test('sprite keys resolve to valid atlas cells including the last frame',()=>{
 assert.equal(Object.keys(CELLS).length,431);
 for(const [name,frames] of Object.entries(CLIPS)){
  for(const [id] of frames)assert.ok(CELLS[id],name);
  assert.equal(frameAt(name,500,false),frames.at(-1)[0]);
  assert.ok(CELLS[frameAt(name,0)],name)
 }
});
for(const id of ACTIONS)test(ABILITIES[id][0]+' responds to its own slot and survives a JSON round trip',()=>{
 const {w,b,step}=match([id,id,id]);
 step(1,1);
 if(id===33){assert.equal(b.hook.slot,1);assert.equal(b.slotCooldowns[1],0)}
 else assert.ok(b.action?.id===id||b.slotCooldowns[1]>0);
 step(1,id===8?545:id===34?80:45);
 const clone=readActionState(JSON.parse(JSON.stringify(w.state)));
 assert.equal(clone.items.length,w.state.items.length);
 assert.equal(clone.effects.length,w.state.effects.length);
 step(null,1);
 assert.equal(b.slotCooldowns[0],0);assert.equal(b.slotCooldowns[2],0);
 assert.ok(Number.isFinite(b.x+b.y+b.r))
});
test('repeated slots can be used in sequence without sharing a cooldown',()=>{
 const {b,step}=match([22,22,22]);step(0,1);step(null,2);step(1,1);
 assert.ok(b.slotCooldowns[0]>0&&b.slotCooldowns[1]>0);
 assert.equal(b.slotCooldowns[2],0);assert.ok(b.hiddenTime>0)
});
test('a revive marker deflects one elimination and restores the marked pose',()=>{
 const {w,b,step}=match([13]);const x=b.x;
 step(0,1);step(null,25);b.x+=90;
 assert.equal(deflectDeath(w,b,'water'),true);assert.equal(b.x,x);assert.equal(deflectDeath(w,b,'water'),false)
});
test('time stop holds entities and other teams, then resumes',()=>{
 const {w,b,step}=match([8]);step(0,544);
 assert.equal(frozen(w,b),false);assert.equal(frozen(w,w.players[1]),true);
 const t=w.state.elapsed;step(null,100);const stopped=w.state.elapsed;
 assert.ok(stopped>t&&stopped<t+.6);step(null,100);assert.equal(w.state.elapsed,stopped);
 step(null,415);assert.equal(w.state.stop,null);assert.ok(w.state.elapsed>stopped)
});
test('a duplicate platform retains its texture, collision and ownership online',()=>{
 const {w,step}=match([36]);step(0,48);step(null,3);
 const p=w.map.platforms.at(-1);assert.ok(p.copy&&p.texture);assert.equal(p.ownerSlot,0);
 const m=buildArena(w.map.id,960,540);
 assert.ok(applyPlatformSnapshot(m,JSON.parse(JSON.stringify(platformSnapshot(w.map)))));
 assert.equal(m.platforms.at(-1).texture,p.texture)
});
test('blink removes supporting terrain from contact and brings it back',()=>{
 const {w,b,step}=match([10]),p=w.map.platforms[b.platformId];
 step(0,43);step(null,2);assert.ok(p.phaseDelay>0&&b.grounded&&!p.phased);
 step(null,60);assert.ok(p.phased>3.9);assert.ok(!b.grounded);
 step(null,230);assert.ok(p.phased>0);step(null,11);assert.equal(p.phased,0)
});
test('shrink reaches the contacted platform',()=>{
 const {w,b,step}=match([27]);step(0,42);step(null,3);
 assert.equal(w.map.platforms[b.platformId].shrunk,true)
});
test('coils only pair within a seat and slot',()=>{
 const a={type:'coil',age:1,tip:{x:1,y:2},slot:0,seat:1},b={...a,tip:{x:2,y:5}};
 assert.equal(connectedCoils([a,b]).length,1);
 for(const props of [{seat:0},{slot:1},{blink:1},{gone:true}])assert.equal(connectedCoils([a,{...b,...props}]).length,0)
});
test('a smoke throw creates ignitable clouds, with a bounded chain reaction',()=>{
 const {w,b,step}=match([19]);step(0,30);step(null,10);
 const clouds=w.state.items.filter(o=>o.type==='cloud');assert.equal(clouds.length,4);
 ignite(w,b,40*w.map.scale);step(null,25);
 assert.equal(w.state.items.length,0);
 assert.equal(w.state.effects.filter(e=>e.type==='cloudBlast').length,4)
});
test('sudden death only moves islands in a competitive round',()=>{
 const {w}=match([14]),p=w.map.platforms[0],home=p.homeY;
 w.state.elapsed=121;worldStep(w,dt);assert.equal(p.homeY,home);
 w.competitive=true;worldStep(w,dt);assert.notEqual(p.homeY,home)
});

test('all the additional animation frames fit the atlas and keep their original delays',()=>{
 const sheet=readFileSync(new URL('../jelly/bursts.webp',import.meta.url));
 assert.equal(sheet.toString('ascii',8,12),'WEBP');
 assert.equal(Object.keys(BURSTS).length,137);
 for(const [id,[x,y,w,h,dx,dy,s,t]] of Object.entries(BURSTS)){
  assert.equal(CELLS[id],undefined);
  assert.ok(w>0&&h>0&&s>0&&t>0&&x>=0&&y>=0&&Number.isFinite(dx+dy)&&x+w<=2048&&y+h<=1109)
 }
 for(const [name,frames] of Object.entries(TIMELINES)){
  let ticks=0;
  for(const [id,delay] of frames){
   assert.ok((CELLS[id]||BURSTS[id])&&delay>0);
   assert.equal(frameAt(name,ticks/60),id);ticks+=delay
  }
  assert.equal(frameAt(name,ticks/60),frames[0][0]);
  assert.equal(frameAt(name,ticks/60,false),frames.at(-1)[0])
 }
});
test('release of a held object transfers motion once and preserves its original timer',()=>{
 const {w,b,step}=match([6]),u=w.map.scale;
 const item={type:'grenade',seat:1,slot:0,id:2,r:.93*u,x:b.x,y:b.y-3*u,vx:0,vy:0,life:15,age:1,fuse:2.5};
 w.state.items.push(item);
 const p=w.map.platforms[b.platformId],right={x:1,y:0};
 step(0,28,right);assert.equal(item.held,b.seat);assert.equal(p.sizeFactor,1);
 step(null,1,right);assert.equal(item.held,null);assert.equal(item.fuse,2.5-dt);
 const x=item.x;step(null,1,right);assert.ok(item.x>x&&item.fuse<2.5-dt);assert.equal(w.state.items.length,1)
});
test('taking terrain changes the support and creates a moving, synchronized sticky surface',()=>{
 const {w,b,step}=match([6]),p=w.map.platforms[b.platformId],u=w.map.scale;
 const n=w.map.platforms.length,dir={x:1,y:0};
 step(0,30,dir);assert.ok(p.sizeFactor<1);assert.equal(w.map.platforms.length,n);
 step(null,1,dir);
 const rock=w.map.platforms.at(-1);
 assert.ok(rock.stone&&rock.created&&rock.vx>0);
 assert.ok(Math.abs(rock.rad-2.56*u)<.001);
 const start=rock.x;advancePlatforms(w.map,dt);assert.ok(rock.vy>0&&rock.x>start);
 const guest=buildArena(w.map.id,960,540);
 assert.ok(applyPlatformSnapshot(guest,JSON.parse(JSON.stringify(platformSnapshot(w.map)))));
 assert.equal(guest.platforms.at(-1).stone,true);assert.equal(guest.platforms.at(-1).x,rock.x)
});
test('stones drop under local gravity even when nobody is casting',()=>{
 for(const gravity of [1,.34]){
  const {w}=match([6]);w.map.gravity=gravity;
  const u=w.map.scale;
  assert.ok(launchStone(w,{x:400,y:60,vx:0,vy:0,seat:0,slot:0,r:u*2.56,color:'#bada55'}));
  const p=w.map.platforms.at(-1);
  advancePlatforms(w.map,dt);assert.ok(Math.abs(p.vy-40*u*gravity*dt)<1e-6)
 }
});
test('the guide samples the same trajectory as the free object on each biome',()=>{
 for(const gravity of [1,.34])for(const id of [4,19]){
  const {w,b}=match([id]);w.map.gravity=gravity;
  Object.assign(b,{x:80,y:80,grounded:false,vx:26,vy:-10});
  const a={id,angle:.16,age:.45},pose=throwPose(w.map,b,a);
  const guide=previewThrow(w.map,b,a);
  assert.equal(guide.length,8);
  const obj={...pose,id:1,seat:0,type:id===4?'grenade':'smoke',age:0,life:5};
  w.state.items.push(obj);
  for(const point of guide){
   for(let i=0;i<3;i++)worldStep(w,dt);
   assert.ok(Math.hypot(obj.x-point.x,obj.y-point.y)<1e-6)
  }
 }
});
test('ray selects a reflected marker and stops at a nearer object on the outbound leg',()=>{
 const {w,b}=match([10]),u=w.map.scale;
 w.map.platforms=[];w.map.water=300;w.map.biome=0;w.players=[b];Object.assign(b,{x:40,y:80,grounded:false});
 const first=sceneRay(w,b,Math.PI/4,100*u);
 assert.ok(first.bounce);
 const marker={x:first.bounce.x+50,y:250,r:12,scale:1.5};w.markers=[marker];
 const hit=sceneRay(w,b,Math.PI/4,100*u);
 assert.equal(hit.kind,'marker');assert.equal(hit.target,marker);assert.ok(hit.heading.y<0);
 resizeHit(w,marker,'marker',1);assert.equal(marker.scale,1.5);
 for(let i=0;i<31;i++)worldStep(w,dt);
 assert.equal((marker.scale-.5)*4294967296,7945194701);
 assert.ok(Math.abs(marker.r-8*marker.scale)<1e-8);
 const arrow={x:(hit.origin.x+hit.bounce.x)/2,y:(hit.origin.y+hit.bounce.y)/2,u};
 w.arrows=[arrow];const close=sceneRay(w,b,Math.PI/4,100*u);
 assert.equal(close.target,arrow);assert.equal(close.bounce,null);
 arrow.blink=1;assert.equal(sceneRay(w,b,Math.PI/4,100*u).target,marker)
});
test('a phased player is hidden, protected, then returns on a moving island',()=>{
 const {w,b}=match([10]),p=w.map.platforms[b.platformId];
 const x=b.x;phaseHit(w,b,'player');assert.equal(deflectDeath(w,b,'beam'),true);
 p.x+=42;
 for(let i=0;i<71;i++)assert.equal(phasePlayer(w,b,dt),true);
 assert.ok(b.blink>0);
 for(let i=0;i<2;i++)phasePlayer(w,b,dt);
 assert.equal(b.blink,0);assert.ok(b.grounded&&Math.abs(b.x-x-42)<1e-4)
});
test('crossing beams merge at the intersection and never damage targets on the cut branches',()=>{
 const {w,b}=match([34]),other=w.players[1];
 Object.assign(b,{x:100,y:200,action:{id:34,phase:'beam',angle:0,t:.8}});
 Object.assign(other,{x:300,y:400,action:{id:34,phase:'beam',angle:-Math.PI/2,t:.8}});
 const protectedTarget={seat:2,x:480,y:200,r:6},onMerge={seat:3,x:440,y:60,r:6};
 w.players.push(protectedTarget,onMerge);
 resolveBeams(w,dt);
 assert.ok(b.action.join&&other.action.join.secondary);assert.equal(b.action.join.x,300);
 assert.equal(onMerge.eliminated,true);assert.ok(!protectedTarget.eliminated);
 other.action=null;resolveBeams(w,dt);assert.equal(b.action.join,null);assert.equal(protectedTarget.eliminated,true)
});
test('separate copies fan out, and passing a phased object leaves it untouched',()=>{
 for(const [name,count] of [['arrows',4],['rockets',3],['items',3]]){
  const {w,b,step}=match([36]);w.map.platforms=[];w.players=[b];Object.assign(b,{x:80,y:100,grounded:false});
  const dir={x:1,y:0};step(0,48,dir);
  const original={x:300,y:100-.35*w.map.scale,age:.5,r:8,seat:1,slot:0,u:w.map.scale,vx:40,vy:0,life:4,type:'grenade',id:30};
  const list=name==='items'?w.state.items:w[name];list.push({...original,id:29,blink:2,x:200},original);
  step(null,1,dir);
  const result=name==='items'?w.state.items:w[name];
  assert.equal(result.length,2+count);assert.ok(result[0].blink>0);
  assert.equal(new Set(result.slice(2).map(p=>p.vy)).size,count)
 }
});
test('a clone can take over its owner once and does not respawn a second time',()=>{
 const {w,b,step}=match([36]),other=w.players[1];
 w.map.platforms=[];Object.assign(b,{x:80,y:100,grounded:false});Object.assign(other,{x:180,y:100,grounded:false});
 step(0,48,{x:1,y:0});step(null,1,{x:1,y:0});
 const twin=w.state.items.find(p=>p.type==='clone');
 assert.equal(twin.seat,other.seat);assert.equal(deflectDeath(w,other,'water'),true);
 assert.equal(other.x,twin.x);assert.equal(other.y,twin.y);assert.ok(twin.gone);
 assert.equal(deflectDeath(w,other,'water'),false)
});
test('a duplicated hole can merge, but a phased pair stays separate',()=>{
 const {w}=match([25]),u=w.map.scale,h=makeHole(160,100,u,0);w.holes.push(h);
 duplicateHole(w,h,{x:1,y:0});duplicateHole(w,h,{x:1,y:0});assert.equal(w.holes.length,2);
 const q=w.holes[1];assert.ok(q.x>h.x&&q.vx>h.vx);
 q.x=h.x;q.blink=1;mergeHoles(w.holes,u);assert.equal(w.holes.length,2);
 q.blink=0;mergeHoles(w.holes,u);assert.equal(w.holes.length,1)
});
test('time dilation decelerates monotonically and does not block the caster’s team',()=>{
 const {w,b}=match([8]);w.state.stop={seat:0,team:b.team.id,remaining:10};
 w.players[1].team=b.team;assert.ok(!frozen(w,w.players[1]));
 let previous=1;
 for(let i=0;i<80;i++){
  w.state.stop.remaining-=dt;const factor=timeFactor(w.state);
  assert.ok(factor>=0&&factor<=previous);previous=factor
 }
 assert.equal(previous,0)
});

test('magnetic capture interrupts a cast, animates while held and releases after 18 ticks',()=>{
 const {w,b,step}=match([34,4,4]);step(0,80,{x:1,y:0});
 assert.equal(b.action.phase,'beam');
 magneticReaction(w,b,false);b.magnetOwner=1;
 assert.equal(b.action,null);assert.ok(b.slotCooldowns[0]>0);
 assert.equal(playerAction(w,b,{},{},dt),'own');assert.equal(b.ragdoll.fast,false);
 delete b.magnetOwner;magneticReaction(w,b,true,0);
 assert.equal(b.vx,40*w.map.scale);assert.equal(b.ragdoll.fast,true);
 for(let i=0;i<18;i++)assert.equal(playerAction(w,b,{},{},dt),'lock');
 assert.equal(b.ragdoll,null);assert.equal(playerAction(w,b,{},{},dt),'pass')
});

test('Time Stop channels at its entry position with zero gravity displacement or velocity',()=>{
 const {w,b,step}=match([8]);const x=b.x,y=b.y;
 Object.assign(b,{vx:250,vy:-350,selfVx:100,selfVy:-100,externalVx:150,externalVy:-250});
 step(0,1);
 assert.equal(b.action.id,8);assert.equal(b.grounded,false);assert.equal(b.platformId,null);
 assert.equal(b.x,x);assert.equal(b.y,y);
 b.x+=75;b.y+=50;b.vx=200;b.vy=400;
 step(0,120,{x:1,y:1});
 assert.equal(b.x,x);assert.equal(b.y,y);assert.equal(b.vx,0);assert.equal(b.vy,0);
 step(0,419);assert.ok(w.state.stop);assert.equal(b.action,null);
 assert.deepEqual(w.state.stop.center,{x,y});
});
test('releasing Time Stop before the cast finishes restores ordinary motion',()=>{
 const {w,b,step}=match([8]);step(0,60);step(null,1);
 assert.equal(b.action,null);assert.equal(w.state.stop,null);assert.equal(b.slotCooldowns[0],.4);
 assert.equal(playerAction(w,b,{slots:[false,false,false]},{},dt),'pass');
});
