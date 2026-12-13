import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ABILITIES,ACTIONS} from '../jelly/roster.js';
import {createActions,playerAction,worldStep,deflectDeath,connectedCoils,frozen,readActionState,ignite} from '../jelly/actions.js';
import {cleanLobby} from '../jelly/online.js';
import {buildArena,spawnContact} from '../jelly/arenas.js';
import {roundedSurface} from '../jelly/rounded-rect.js';
import {advancePlatforms,applyPlatformSnapshot,platformSnapshot} from '../jelly/platform-physics.js';
import {beginAbilityTick} from '../jelly/ability-slots.js';
import {frameAt} from '../jelly/action-art.js';
import {CLIPS,CELLS} from '../jelly/clips.js';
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
 assert.ok(b.action?.id===id||b.slotCooldowns[1]>0);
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
 const t=w.state.elapsed;step(null,100);assert.equal(w.state.elapsed,t);
 step(null,515);assert.equal(w.state.stop,null);assert.ok(w.state.elapsed>t)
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
 step(0,43);step(null,2);assert.ok(p.phased>0);assert.ok(!b.grounded);
 step(null,250);assert.equal(p.phased,0)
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
 assert.ok(w.state.effects.some(e=>e.type==='blast'))
});
test('sudden death only moves islands in a competitive round',()=>{
 const {w}=match([14]),p=w.map.platforms[0],home=p.homeY;
 w.state.elapsed=121;worldStep(w,dt);assert.equal(p.homeY,home);
 w.competitive=true;worldStep(w,dt);assert.notEqual(p.homeY,home)
});
