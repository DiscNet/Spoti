import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENAS,findArena,nextArena,buildArena,spawnContact} from '../jelly/arenas.js';
import {advancePlatforms,mapEntering,platformSnapshot,applyPlatformSnapshot} from '../jelly/platform-physics.js';
import {roundedGap} from '../jelly/rounded-rect.js';
import {SHAPES,TEXTURES} from '../jelly/scenes.js';
import {practiceSeat} from '../jelly/practice.js';

test('complete arena rotation wraps after the last extra map',()=>{
 assert.equal(ARENAS.length,124);
 assert.deepEqual([0,1,2].map(i=>ARENAS.filter(m=>m.biome===i).length),[64,38,22]);
 const seen=new Set();
 let arena=findArena('level6');
 for(const scene of ARENAS){
  assert.equal(arena.id,scene.id);
  assert.ok(!seen.has(arena.id));seen.add(arena.id);
  assert.equal(scene.starts.length,4);
  for(const [shape] of scene.parts)assert.ok(TEXTURES[SHAPES[shape][0]]);
  arena=nextArena(arena.id)
 }
 assert.equal(arena.id,'level6');assert.equal(findArena('unknown'),arena)
});
for(const [w,h] of [[1280,720],[760,360],[360,760]])test('four separated spawn contacts on every arena at '+w+' × '+h,()=>{
 for(const scene of ARENAS){
  const m=buildArena(scene.id,w,h),r=.76*m.scale;
  const starts=[0,1,2,3].map(i=>spawnContact(m,i,r));
  assert.equal(mapEntering(m),true);
  advancePlatforms(m,3);
  assert.equal(mapEntering(m),false);
  for(const start of starts){
   assert.ok(start,scene.id);
   assert.ok(start.x>=r&&start.x<=w-r&&start.y>=r&&start.y+r<m.water,scene.id);
   assert.ok(Math.abs(roundedGap(m.platforms[start.id],r,start.x,start.y))<.001,scene.id);
   for(const other of starts)if(other!==start)assert.ok(Math.hypot(start.x-other.x,start.y-other.y)>=4*r,scene.id);
   for(const p of m.platforms){
    assert.ok(p.mass>0&&p.inertia>0);
    assert.ok(roundedGap(p,r,start.x,start.y)>=-.001,scene.id)
   }
  }
 }
});
test('online restoration respects phases, geometry and map identity',()=>{
 for(const scene of ARENAS){
  const map=buildArena(scene.id,1280,720),other=buildArena(scene.id,1280,720);
  advancePlatforms(map,3);map.platforms[0].phased=1.25;
  const data=JSON.parse(JSON.stringify(platformSnapshot(map)));
  assert.equal(applyPlatformSnapshot(other,data),true);
  assert.deepEqual(platformSnapshot(other),data);
  assert.equal(applyPlatformSnapshot(other,{...data,poses:[]}),false);
 }
});
test('practice is still available in a partly occupied four-seat lobby',()=>{
 assert.equal(practiceSeat(['keyboard',null,null,null],true,false),1);
 assert.equal(practiceSeat([null,null,'pad:2',null],true,false),0);
 assert.equal(practiceSeat(['keyboard',null,'pad:2',null],true,false),-1)
});
